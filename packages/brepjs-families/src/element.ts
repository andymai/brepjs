/**
 * Element model — a pure description tree. Calling a family component builds
 * an Element (no render, no kernel); `render` functions run inside `resolve()`
 * and must stay pure: they return Elements, never touch kernel handles.
 */

import { noteOrigin } from './sourceLocation.js';
import type { ZodType } from 'zod';
import { parseEngineeringSemantics, type EngineeringSemantics } from './engineeringSemantics.js';
import {
  nonEmptyTrimmedString,
  surfaceAppearanceSchema,
  typeDefinitionIntentSchema,
  type SurfaceAppearance,
  type TypeDefinitionIntent,
} from './occurrenceIntent.js';

export interface Element {
  readonly type: string | FamilyComponent<never>;
  readonly key: string | undefined;
  readonly props: Readonly<Record<string, unknown>>;
  readonly children: readonly Element[];
}

interface WithKey {
  readonly key?: string | undefined;
}

/** What a caller (JSX or direct) may pass as children: single, nested arrays,
 *  and conditional results. Normalized to a flat Element[] before render. */
export type FamilyChildren = Element | boolean | null | undefined | readonly FamilyChildren[];

interface WithChildren {
  readonly children?: FamilyChildren;
}

/** Flatten nested child arrays and drop null/undefined/boolean, so JSX idioms
 *  like `{cond && <X/>}` and `.map(...)` compose. */
export function normalizeChildren(value: unknown): Element[] {
  const out: Element[] = [];
  const visit = (v: unknown): void => {
    if (v === null || v === undefined || typeof v === 'boolean') return;
    if (Array.isArray(v)) {
      for (const item of v) visit(item);
      return;
    }
    out.push(v as Element);
  };
  visit(value);
  return out;
}

/**
 * Identity-side props accepted by every family invocation, beside the
 * family's own schema. Zod object schemas strip undeclared keys, so these are
 * re-attached after validation — a semantic component carries IFC-facing data
 * without every schema declaring it. `resolve()` captures them into
 * `ResolvedElement.attributes`.
 */
export const IDENTITY_PROPS = [
  'name',
  'psets',
  'material',
  'classification',
  'appearance',
  'definition',
  'definitionKey',
  'tag',
  'description',
  'objectType',
] as const;

export interface IdentityProps {
  /** Display name an exporter may adopt (e.g. IfcBuildingStorey.Name). */
  readonly name?: string | undefined;
  /** Property sets keyed by pset name (e.g. `Pset_WallCommon`). */
  readonly psets?: Readonly<Record<string, Readonly<Record<string, unknown>>>> | undefined;
  /** Material name an exporter may adopt when the family declares none. */
  readonly material?: string | undefined;
  /** Classification reference (system/code/...); the exporter defines the shape. */
  readonly classification?: Readonly<Record<string, unknown>> | undefined;
  /** Surface appearance (normalized RGB 0..1 and optional transparency 0..1). */
  readonly appearance?: SurfaceAppearance | undefined;
  /** Shared type definition to declare and assign to this occurrence. */
  readonly definition?: TypeDefinitionIntent | undefined;
  /** Reference to a shared type definition declared elsewhere in the tree. */
  readonly definitionKey?: string | undefined;
  /** Occurrence tag / mark identifier (e.g. IfcElement.Tag). */
  readonly tag?: string | undefined;
  /** Occurrence description (e.g. IfcRoot.Description). */
  readonly description?: string | undefined;
  /** Occurrence object type label (e.g. IfcObject.ObjectType). */
  readonly objectType?: string | undefined;
}

const IDENTITY_PROP_SET: ReadonlySet<string> = new Set(IDENTITY_PROPS);

const VALIDATED_IDENTITY_SCHEMAS: Readonly<Record<string, ZodType>> = {
  appearance: surfaceAppearanceSchema,
  definition: typeDefinitionIntentSchema,
  definitionKey: nonEmptyTrimmedString,
  tag: nonEmptyTrimmedString,
  description: nonEmptyTrimmedString,
  objectType: nonEmptyTrimmedString,
};

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIdentityKeyErrorOnly(list: readonly unknown[]): boolean {
  if (list.length === 0) return false;
  return list.every((item) => {
    if (!isPlainRecord(item) || item['code'] === 'unrecognized_keys') return false;
    return (
      Array.isArray(item['path']) &&
      typeof item['path'][0] === 'string' &&
      IDENTITY_PROP_SET.has(item['path'][0])
    );
  });
}

function collectUnrecognizedIdentityKeys(issues: readonly unknown[]): Set<string> {
  if (issues.length === 0) return new Set();
  const keys = new Set<string>();
  for (const item of issues) {
    if (!isPlainRecord(item)) return new Set();
    if (
      item['code'] === 'unrecognized_keys' &&
      Array.isArray(item['path']) &&
      item['path'].length === 0 &&
      Array.isArray(item['keys'])
    ) {
      for (const k of item['keys']) {
        if (typeof k !== 'string' || !IDENTITY_PROP_SET.has(k)) return new Set();
        keys.add(k);
      }
    } else if (item['code'] === 'invalid_union' && Array.isArray(item['errors'])) {
      const branches = item['errors'].filter(Array.isArray) as readonly (readonly unknown[])[];
      // If any union branch matched all non-identity props and rejected a
      // declared identity prop, keep the schema error instead of stripping it.
      if (branches.some(isIdentityKeyErrorOnly)) return new Set();
      let matchedBranch = false;
      for (const branch of branches) {
        const branchKeys = collectUnrecognizedIdentityKeys(branch);
        if (branchKeys.size > 0) {
          matchedBranch = true;
          for (const k of branchKeys) keys.add(k);
        }
      }
      if (!matchedBranch) return new Set();
    } else {
      return new Set();
    }
  }
  return keys;
}

/** Validate and normalize the 6 strict identity props in place on `target`. */
export function normalizeValidatedIdentityProps(
  target: Record<string, unknown>,
  contextLabel: string
): void {
  for (const [key, fieldSchema] of Object.entries(VALIDATED_IDENTITY_SCHEMAS)) {
    const value = target[key];
    if (value === undefined) continue;
    const parsed = fieldSchema.safeParse(value);
    if (!parsed.success) {
      throw new Error(
        `brepjs-families: invalid identity prop '${key}' for ${contextLabel}: ${parsed.error.message}`
      );
    }
    target[key] = parsed.data;
  }
  const definition = target['definition'] as TypeDefinitionIntent | undefined;
  const definitionKey = target['definitionKey'] as string | undefined;
  if (definition !== undefined && definitionKey !== undefined && definition.key !== definitionKey) {
    throw new Error(
      `brepjs-families: conflicting definition.key ('${definition.key}') and definitionKey ('${definitionKey}') for ${contextLabel}`
    );
  }
}

function parseIdentityDefaults(value: unknown, familyName: string): IdentityProps {
  if (!isPlainRecord(value)) {
    throw new Error(
      `brepjs-families: invalid identity for family '${familyName}': expected an object`
    );
  }
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!IDENTITY_PROP_SET.has(key)) {
      throw new Error(
        `brepjs-families: invalid identity for family '${familyName}': unrecognized key '${key}'`
      );
    }
    if (entry === undefined) continue;
    if ((key === 'name' || key === 'material') && typeof entry !== 'string') {
      throw new Error(
        `brepjs-families: invalid identity prop '${key}' for family '${familyName}': expected a string`
      );
    }
    if ((key === 'psets' || key === 'classification') && !isPlainRecord(entry)) {
      throw new Error(
        `brepjs-families: invalid identity prop '${key}' for family '${familyName}': expected an object`
      );
    }
    out[key] = entry;
  }
  normalizeValidatedIdentityProps(out, `family '${familyName}'`);
  return out;
}

/**
 * A family component: a callable that constructs Elements, carrying its
 * declared name and render function. The component REFERENCE is the identity
 * (copy-in files make name lookup collide); the declared name serves key-path
 * fallbacks and display only.
 *
 * `I` is the INVOCATION props type: with a schema carrying defaults or
 * transforms, callers pass the schema's input while render receives its
 * output `P`. Schema-less families use one type for both.
 */
export interface FamilyComponent<P, I = P> {
  (props: I & WithKey & IdentityProps & WithChildren): Element;
  readonly familyName: string;
  /** `'fill'` marks a family whose instances fill an opening when placed in a
   *  host's `voids` (doors, windows): resolution synthesizes the Opening. */
  readonly role: 'fill' | undefined;
  /** Domain-neutral kind an adapter dispatches on, decoupled from the display
   *  name so a renamed copy of a registry family keeps its mapping. */
  readonly archetype: string | undefined;
  /** Target-independent meaning owned by the Family definition. */
  readonly resolveSemanticsErased?:
    ((props: object) => EngineeringSemantics | undefined) | undefined;
  /** Identity-side defaults owned by the Family definition. */
  readonly resolveIdentityErased?: ((props: object) => IdentityProps | undefined) | undefined;
  readonly renderErased: (props: object) => Element;
  /** Optional independent opening-cutter renderer for `role: 'fill'` families. */
  readonly renderOpeningErased?: ((props: object) => Element) | undefined;
}

export interface FamilyOptions<P = unknown, I = P> {
  readonly role?: 'fill' | undefined;
  /** Optional opening-cutter renderer for `role: 'fill'` families. When set,
   *  resolution cuts the host and builds the synthesized `Opening` from this
   *  element in the host's local frame instead of reusing the fill solid,
   *  keeping the fill's own geometry intact on the child fill node. */
  readonly opening?: ((props: P) => Element) | undefined;
  /**
   * What kind of thing this family is, independent of what it is called.
   * Adapters route on this instead of `familyName`, so copy-in families
   * survive being renamed (`Storey` -> `Level` -> `Etage`). Values are the
   * adapter's vocabulary, not this layer's: brepjs-families never interprets
   * one, which is what keeps it domain-neutral. The starter registry uses its
   * own manifest names (`'wall'`, `'storey'`, ...).
   */
  readonly archetype?: string | undefined;
  /** Target-independent meaning shared by, or derived for, Family Occurrences. */
  readonly semantics?: EngineeringSemantics | ((props: P) => EngineeringSemantics) | undefined;
  /** Identity-side defaults shared by, or derived for, Family Occurrences.
   *  Outer JSX and wrapper layers override `name`, `material`, `psets`,
   *  `classification`, `appearance`, `tag`, `description`, and `objectType`;
   *  `definition` and `definitionKey` require non-conflicting agreement across
   *  all layers. */
  readonly identity?: IdentityProps | ((props: P) => IdentityProps | undefined) | undefined;
  /** Optional Zod schema validated at element construction (the earliest
   *  point with a useful stack). Schema output replaces the props, so
   *  defaults and transforms apply before render — the output type must be
   *  assignable to the render props `P`, enforced by this parameter.
   *  `key` is not validated. */
  readonly props?: ZodType<P, I> | undefined;
}

export function family<P extends object, I extends object = P>(
  name: string,
  render: (props: P) => Element,
  options?: FamilyOptions<P, I>
): FamilyComponent<P, I> {
  const schema = options?.props;
  const opening = options?.opening;
  if (opening !== undefined) {
    if (typeof opening !== 'function') {
      throw new Error(`brepjs-families: family '${name}' 'opening' must be a function`);
    }
    if (options?.role !== 'fill') {
      throw new Error(`brepjs-families: family '${name}' declares 'opening' without role: 'fill'`);
    }
  }
  const staticSemantics =
    options?.semantics !== undefined && typeof options.semantics !== 'function'
      ? parseEngineeringSemantics(options.semantics)
      : undefined;
  const staticIdentity =
    options?.identity !== undefined && typeof options.identity !== 'function'
      ? parseIdentityDefaults(options.identity, name)
      : undefined;
  const make = (props: I & WithKey & IdentityProps & WithChildren): Element => {
    const { key, children, ...rest } = props;
    let out: Record<string, unknown>;
    if (schema) {
      let parsed = schema.safeParse(rest);
      if (!parsed.success) {
        const unrecognized = collectUnrecognizedIdentityKeys(parsed.error.issues);
        if (unrecognized.size > 0) {
          const stripped: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(rest)) {
            if (!unrecognized.has(k)) stripped[k] = v;
          }
          parsed = schema.safeParse(stripped);
        }
      }
      if (!parsed.success) {
        throw new Error(
          `brepjs-families: invalid props for family '${name}': ${parsed.error.message}`
        );
      }
      out = { ...(parsed.data as Record<string, unknown>) };
      // Zod strips undeclared keys; reserved identity props ride past schema
      // validation and are then validated and trimmed below.
      const raw = rest as Record<string, unknown>;
      for (const k of IDENTITY_PROPS) {
        if (raw[k] !== undefined && out[k] === undefined) out[k] = raw[k];
      }
    } else {
      out = { ...(rest as Record<string, unknown>) };
    }
    normalizeValidatedIdentityProps(out, `family '${name}'`);
    // Children are structure, not schema surface: they bypass validation and
    // reach the render function as `props.children` during resolution.
    return noteOrigin({
      type: component,
      key,
      props: out,
      children: normalizeChildren(children),
    });
  };
  const component: FamilyComponent<P, I> = Object.assign(make, {
    familyName: name,
    role: options?.role,
    archetype: options?.archetype,
    resolveSemanticsErased: (props: object) => {
      if (options?.semantics === undefined) return undefined;
      if (typeof options.semantics === 'function') {
        return parseEngineeringSemantics(options.semantics(props as P));
      }
      return staticSemantics;
    },
    ...(options?.identity !== undefined
      ? {
          resolveIdentityErased: (props: object) => {
            if (typeof options.identity === 'function') {
              const resolved = options.identity(props as P);
              return resolved === undefined ? undefined : parseIdentityDefaults(resolved, name);
            }
            return staticIdentity;
          },
        }
      : {}),
    renderErased: (props: object) => render(props as P),
    ...(opening !== undefined
      ? { renderOpeningErased: (props: object) => opening(props as P) }
      : {}),
  });
  return component;
}

/** Construct an intrinsic element (`'Box'`, `'Group'`, ...). */
export function el(
  type: string,
  props: Readonly<Record<string, unknown>>,
  children: readonly Element[] = []
): Element {
  const key = props['key'];
  const rest = { ...props };
  delete rest['key'];
  return noteOrigin({
    type,
    key: typeof key === 'string' ? key : undefined,
    props: rest,
    children,
  });
}

export function isFamily(t: Element['type']): t is FamilyComponent<never> {
  return typeof t === 'function';
}

export function typeNameOf(e: Element): string {
  return isFamily(e.type) ? e.type.familyName : e.type;
}
