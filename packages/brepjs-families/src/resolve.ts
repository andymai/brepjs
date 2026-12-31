/**
 * Resolution: Element tree -> ResolvedElement tree. Assigns key paths, runs
 * render functions, desugars geometry props onto the content-addressed CSG IR
 * (voids in the local frame, then fuse, then transform), synthesizes Opening
 * elements for fill-role voids, and captures identity-side attributes.
 *
 * Identity rides on ResolvedElement (keyPath, attributes, relationships); the
 * IR DAG beneath carries none of it, so identical recipes share one cache
 * entry while identities stay distinct.
 */

import { csg } from 'brepjs';
import {
  IDENTITY_PROPS,
  isFamily,
  normalizeValidatedIdentityProps,
  typeNameOf,
  type Element,
  type IdentityProps,
} from './element.js';
import type { EngineeringSemantics } from './engineeringSemantics.js';
import { isIRNode } from './irNode.js';
import type { TypeDefinitionIntent } from './occurrenceIntent.js';
import { linkOrigin } from './sourceLocation.js';

export type TransformOp =
  | { readonly op: 'translate'; readonly v: readonly [number, number, number] }
  | {
      readonly op: 'rotate';
      readonly angleDeg: number;
      readonly axis?: readonly [number, number, number] | undefined;
      readonly at?: readonly [number, number, number] | undefined;
    };

export function tTranslate(v: readonly [number, number, number]): TransformOp {
  return { op: 'translate', v };
}

/** Rotation in degrees about `axis` (default Z) through `at` (default origin).
 *  A parametric BIM projection folds the composed rotation into the
 *  IfcLocalPlacement frame (origin + axisX + axisZ), so the IFC placement
 *  matches the viewport transform. */
export function tRotate(
  angleDeg: number,
  options?: {
    readonly axis?: readonly [number, number, number] | undefined;
    readonly at?: readonly [number, number, number] | undefined;
  }
): TransformOp {
  return { op: 'rotate', angleDeg, axis: options?.axis, at: options?.at };
}

export interface Relationship {
  readonly kind: 'Voids' | 'Fills' | 'Contains';
  readonly target: string;
}

export interface ResolvedElement {
  /** Geometry before authored and inherited placement operations. */
  readonly localGeometry?: csg.IRNode;
  readonly worldTransforms?: readonly TransformOp[];
  readonly type: string;
  /** The family's declared `archetype`, or undefined for intrinsics. Adapters
   *  route on this so a renamed family keeps its mapping. */
  readonly archetype: string | undefined;
  /** Target-independent meaning declared by the outermost Family. */
  readonly semantics: EngineeringSemantics | undefined;
  /** Ancestor chain joined with '/'; prop-embedded elements use
   *  `${hostPath}/${propName}:${slotKey}`. */
  readonly keyPath: string;
  /** True when the element (or, for synthesized openings/fills, its void
   *  slot) carried an explicit key. Index-fallback paths are order-dependent,
   *  so identity consumers reject unkeyed elements. */
  readonly keyed: boolean;
  readonly geometry: csg.IRNode;
  /** Transform operations authored by this rendered intrinsic, before any
   *  inherited ancestor operations. Empty Groups retain them here even though
   *  their geometry deliberately remains `Empty`. */
  readonly localTransforms: readonly TransformOp[];
  /** The element's own pre-desugared props (dimensions, placement, ...) — an
   *  adapter feeds these into parametric spec paths (e.g. IFC) that cannot
   *  recover parameters from baked geometry. */
  readonly props: Readonly<Record<string, unknown>>;
  /** Identity-side data (psets, appearance, type definition, metadata, ...) — beside the geometry, never inside it. */
  readonly attributes: Readonly<IdentityProps & Record<string, unknown>>;
  readonly relationships: readonly Relationship[];
  readonly children: readonly ResolvedElement[];
}

const PRECEDENCE_IDENTITY_FIELDS = [
  'name',
  'psets',
  'material',
  'classification',
  'appearance',
  'tag',
  'description',
  'objectType',
] as const;

function canonicalDataKey(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    );
  });
}

function sameTypeDefinitionIntent(a: TypeDefinitionIntent, b: TypeDefinitionIntent): boolean {
  const keyOf = (def: TypeDefinitionIntent): string =>
    canonicalDataKey([
      def.key,
      def.name,
      def.role,
      def.objectType,
      def.propertySets ?? {},
      [...new Set((def.classifications ?? []).map(canonicalDataKey))].sort(),
    ]);
  return keyOf(a) === keyOf(b);
}

/** Labels that a render function puts on its own body must not rename the element. */
const BODY_IDENTITY_PROPS = IDENTITY_PROPS.filter(
  (key) => !['name', 'psets', 'material', 'classification'].includes(key)
);

function extractJsxIdentity(
  elem: Element,
  path: string,
  keys: readonly string[] = IDENTITY_PROPS
): IdentityProps {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (elem.props[key] !== undefined) out[key] = elem.props[key];
  }
  normalizeValidatedIdentityProps(out, `'${path}'`);
  return out;
}

function mergeIdentityChain(
  jsxLayers: readonly IdentityProps[],
  optionLayers: readonly IdentityProps[],
  semantics: EngineeringSemantics | undefined,
  path: string
): Readonly<IdentityProps & Record<string, unknown>> {
  const ordered: readonly IdentityProps[] = [...jsxLayers, ...optionLayers];
  const out: Record<string, unknown> = {};
  for (const field of PRECEDENCE_IDENTITY_FIELDS) {
    for (const layer of ordered) {
      if (layer[field] !== undefined) {
        out[field] = layer[field];
        break;
      }
    }
  }

  let agreedKey: string | undefined;
  let agreedDefinition: TypeDefinitionIntent | undefined;
  const recordTypeSource = (
    def: TypeDefinitionIntent | undefined,
    key: string | undefined
  ): void => {
    if (def !== undefined && key !== undefined && def.key !== key) {
      throw new Error(
        `brepjs-families: conflicting definition.key ('${def.key}') and definitionKey ('${key}') at '${path}'`
      );
    }
    const sourceKey = def?.key ?? key;
    if (sourceKey !== undefined) {
      if (agreedKey !== undefined && agreedKey !== sourceKey) {
        throw new Error(
          `brepjs-families: conflicting type definition key ('${agreedKey}' vs '${sourceKey}') at '${path}'`
        );
      }
      agreedKey = sourceKey;
    }
    if (def !== undefined) {
      if (agreedDefinition !== undefined && !sameTypeDefinitionIntent(agreedDefinition, def)) {
        throw new Error(
          `brepjs-families: conflicting type definition for key '${def.key}' at '${path}'`
        );
      }
      agreedDefinition ??= def;
    }
  };

  for (const layer of ordered) {
    recordTypeSource(layer.definition, layer.definitionKey);
  }

  if (semantics?.kind === 'occurrence') {
    recordTypeSource(semantics.definition, semantics.definitionKey);
    const meta = semantics.metadata;
    if (meta?.tag !== undefined && out['tag'] !== undefined && meta.tag !== out['tag']) {
      throw new Error(
        `brepjs-families: conflicting 'tag' between OccurrenceIntent and identity props at '${path}'`
      );
    }
    if (
      meta?.description !== undefined &&
      out['description'] !== undefined &&
      meta.description !== out['description']
    ) {
      throw new Error(
        `brepjs-families: conflicting 'description' between OccurrenceIntent and identity props at '${path}'`
      );
    }
    if (
      meta?.objectType !== undefined &&
      out['objectType'] !== undefined &&
      meta.objectType !== out['objectType']
    ) {
      throw new Error(
        `brepjs-families: conflicting 'objectType' between OccurrenceIntent and identity props at '${path}'`
      );
    }
  }

  if (agreedDefinition !== undefined) {
    out['definition'] = agreedDefinition;
  } else if (agreedKey !== undefined) {
    out['definitionKey'] = agreedKey;
  }

  return out;
}

function renderPropsOf(elem: Element): Readonly<Record<string, unknown>> {
  return elem.children.length > 0 ? { ...elem.props, children: elem.children } : elem.props;
}

/** Run family render functions until an intrinsic element remains. The
 *  outermost family supplies the resolved type name. An element's children
 *  reach the render function as `props.children` (the React contract), so a
 *  container family decides where they land in its intrinsic tree. */
function renderToIntrinsic(
  elem: Element,
  path = typeNameOf(elem)
): {
  intrinsic: Element;
  owner: Element;
  typeName: string;
  archetype: string | undefined;
  semantics: EngineeringSemantics | undefined;
  openingSource: Element | undefined;
  attributes: Readonly<IdentityProps & Record<string, unknown>>;
  hasExplicitProjectedIdentity: boolean;
} {
  const typeName = typeNameOf(elem);
  let archetype: string | undefined;
  let owner: Element | undefined;
  let semantics: EngineeringSemantics | undefined;
  let openingSource: Element | undefined;
  const jsxLayers: IdentityProps[] = [];
  const optionLayers: IdentityProps[] = [];
  let cur = elem;
  while (isFamily(cur.type)) {
    const keys = owner === undefined ? IDENTITY_PROPS : BODY_IDENTITY_PROPS;
    jsxLayers.push(extractJsxIdentity(cur, path, keys));
    const optIdentity = cur.type.resolveIdentityErased?.(cur.props);
    if (optIdentity !== undefined) optionLayers.push(optIdentity);
    if (openingSource === undefined && cur.type.renderOpeningErased !== undefined) {
      openingSource = cur;
    }
    const declared = cur.type.resolveSemanticsErased?.(cur.props);
    if (declared || cur.type.archetype) {
      if (
        (owner && (declared || semantics)) ||
        (declared?.kind === 'occurrence' && cur.type.archetype)
      )
        throw new Error('Conflicting Family declarations at ' + path);
      owner ??= cur;
    }
    semantics ??= declared;
    archetype ??= cur.type.archetype;
    cur = cur.type.renderErased(renderPropsOf(cur));
  }
  jsxLayers.push(
    extractJsxIdentity(cur, path, cur === elem ? IDENTITY_PROPS : BODY_IDENTITY_PROPS)
  );
  const attributes = mergeIdentityChain(jsxLayers, optionLayers, semantics, path);
  const hasExplicitProjectedIdentity = jsxLayers.some(
    (layer) =>
      layer.appearance !== undefined ||
      layer.definition !== undefined ||
      layer.definitionKey !== undefined
  );
  return {
    intrinsic: cur,
    owner: owner ?? elem,
    typeName,
    archetype,
    semantics,
    openingSource,
    attributes,
    hasExplicitProjectedIdentity,
  };
}

function isElement(value: unknown): value is Element {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    (typeof candidate['type'] === 'string' || typeof candidate['type'] === 'function') &&
    typeof candidate['props'] === 'object' &&
    candidate['props'] !== null &&
    !Array.isArray(candidate['props']) &&
    Array.isArray(candidate['children'])
  );
}

function renderOpeningFrom(openingSource: Element, path: string): Element | undefined {
  if (!isFamily(openingSource.type) || openingSource.type.renderOpeningErased === undefined) {
    return undefined;
  }
  const rendered: unknown = openingSource.type.renderOpeningErased(renderPropsOf(openingSource));
  if (!isElement(rendered)) {
    throw new Error(`brepjs-families: opening cutter for '${path}' must return an Element`);
  }
  return rendered;
}

/** Fragments inline: their children join the parent's child list and the
 *  fragment itself never contributes a key-path segment. */
function expandFragments(children: readonly Element[]): Element[] {
  const out: Element[] = [];
  for (const c of children) {
    if (c.type === 'Fragment') out.push(...expandFragments(c.children));
    else out.push(c);
  }
  return out;
}

function baseGeometry(intrinsic: Element): csg.IRNode {
  if (intrinsic.type === 'Box') {
    const size = intrinsic.props['size'] as readonly [number, number, number];
    return csg.box(size[0], size[1], size[2]);
  }
  if (intrinsic.type === 'Cylinder') {
    return csg.cylinder(intrinsic.props['radius'] as number, intrinsic.props['height'] as number);
  }
  // The bridge to the full csg vocabulary (Profile, Extrude, Revolve, Sweep,
  // Loft, booleans, ...): render functions build any IR node and hand it over;
  // voids/fuse/transform desugaring composes on top as usual.
  if (intrinsic.type === 'Geometry') {
    const node = intrinsic.props['node'];
    if (!isIRNode(node)) {
      throw new Error("brepjs-families: 'Geometry' requires a csg IR node in props.node");
    }
    return node;
  }
  if (intrinsic.type === 'Group' || intrinsic.type === 'Fragment') return csg.emptySolid();
  throw new Error(
    `brepjs-families: unknown intrinsic element '${String(intrinsic.type)}' (intrinsics: Box, Cylinder, Geometry, Group, Fragment)`
  );
}

function assertNoProjectedToolIdentity(
  rendered: {
    readonly hasExplicitProjectedIdentity: boolean;
    readonly semantics: EngineeringSemantics | undefined;
  },
  path: string
): void {
  const carriesRejected =
    rendered.hasExplicitProjectedIdentity ||
    (rendered.semantics?.kind === 'occurrence' &&
      (rendered.semantics.definition !== undefined ||
        rendered.semantics.definitionKey !== undefined));
  if (carriesRejected) {
    throw new Error(
      `brepjs-families: projected boolean tool '${path}' cannot carry appearance, definition, or definitionKey — plain voids, fuse entries, and opening cutters contribute geometry only`
    );
  }
}

/** Identity-free projection: element -> IR only. Used for plain geometry
 *  voids/fuse entries, which contribute a boolean tool but no resolved node. */
function project(elem: Element, contextPath?: string): csg.IRNode {
  const path = contextPath ?? typeNameOf(elem);
  const rendered = renderToIntrinsic(elem, path);
  assertNoProjectedToolIdentity(rendered, path);
  return desugar(rendered.intrinsic, null).geometry;
}

interface DesugarOut {
  readonly localGeometry: csg.IRNode;
  readonly geometry: csg.IRNode;
  readonly openings: readonly ResolvedElement[];
  readonly hostRelationships: readonly Relationship[];
}

interface OpeningCutter {
  readonly localGeometry: csg.IRNode;
  readonly geometry: csg.IRNode;
  readonly localTransforms: readonly TransformOp[];
}

function resolveOpeningCutter(openingElem: Element, path: string): OpeningCutter {
  const rendered = renderToIntrinsic(openingElem, path);
  assertNoProjectedToolIdentity(rendered, path);
  const { intrinsic } = rendered;
  if (intrinsic.children.length > 0) {
    throw new Error(
      `brepjs-families: opening cutter at '${path}' must resolve to Box, Cylinder, Geometry, or an empty Group; Group children are not cut`
    );
  }
  const d = desugar(intrinsic, null);
  const localTransforms =
    (intrinsic.props['transform'] as readonly TransformOp[] | undefined) ?? [];
  return {
    localGeometry: d.localGeometry,
    geometry: d.geometry,
    localTransforms,
  };
}

function applyOps(geometry: csg.IRNode, ops: readonly TransformOp[]): csg.IRNode {
  let out = geometry;
  for (const op of ops) {
    switch (op.op) {
      case 'translate':
        out = csg.translate(out, op.v);
        break;
      case 'rotate':
        out = csg.rotate(out, op.angleDeg, {
          ...(op.axis ? { axis: op.axis } : {}),
          ...(op.at ? { at: op.at } : {}),
        });
        break;
    }
  }
  return out;
}

/** Rebuild a resolved subtree with the host's transform applied to every
 *  geometry (identity fields untouched): synthesized openings and fills are
 *  cut in the host's LOCAL frame, so a transformed host must carry them. */
function transformResolved(node: ResolvedElement, ops: readonly TransformOp[]): ResolvedElement {
  const moved = {
    ...node,
    worldTransforms: [...(node.worldTransforms ?? node.localTransforms), ...ops],
    geometry: node.geometry.kind !== 'Empty' ? applyOps(node.geometry, ops) : node.geometry,
    children: node.children.map((c) => transformResolved(c, ops)),
  };
  linkOrigin(moved, node);
  return moved;
}

/** Normative desugaring order: voids (local frame) -> fuse -> transform.
 *  With a hostPath, fill-role voids synthesize Opening elements; pathless
 *  desugaring (projection) treats every void as plain geometry (still using
 *  any fill-role family's declared `opening` cutter). */
function desugar(intrinsic: Element, hostPath: string | null): DesugarOut {
  let geometry = baseGeometry(intrinsic);
  let openings: ResolvedElement[] = [];
  const hostRelationships: Relationship[] = [];

  const voids = (intrinsic.props['voids'] as readonly Element[] | undefined) ?? [];
  const tools: csg.IRNode[] = [];
  const slotKeys = new Set<string>();
  voids.forEach((v, i) => {
    const fillRole = isFamily(v.type) && v.type.role === 'fill';
    if (fillRole && hostPath !== null) {
      if (v.key !== undefined) assertKeyAllowed(v.key, hostPath);
      const slotKey = v.key ?? String(i);
      if (slotKeys.has(slotKey)) {
        throw new Error(
          `brepjs-families: duplicate void slot key '${slotKey}' under '${hostPath}'`
        );
      }
      slotKeys.add(slotKey);
      const openingPath = `${hostPath}/voids:${slotKey}`;
      // Fills resolve in the host's LOCAL frame; the host's own and inherited
      // transforms are applied afterwards via transformResolved.
      const { resolved: fill, openingSource } = resolveElement(
        v,
        `${openingPath}/fill`,
        v.key !== undefined,
        []
      );
      const openingElem =
        openingSource !== undefined ? renderOpeningFrom(openingSource, openingPath) : undefined;
      const cutter =
        openingElem !== undefined ? resolveOpeningCutter(openingElem, openingPath) : undefined;
      const opening: ResolvedElement = {
        type: 'Opening',
        archetype: 'opening',
        semantics: undefined,
        keyPath: openingPath,
        keyed: v.key !== undefined,
        worldTransforms: cutter
          ? cutter.localTransforms
          : (fill.worldTransforms ?? fill.localTransforms),
        localGeometry: cutter ? cutter.localGeometry : (fill.localGeometry ?? fill.geometry),
        geometry: cutter ? cutter.geometry : fill.geometry,
        localTransforms: [],
        props: {},
        attributes: {},
        relationships: [{ kind: 'Fills', target: fill.keyPath }],
        children: [fill],
      };
      linkOrigin(opening, fill);
      openings.push(opening);
      hostRelationships.push({ kind: 'Voids', target: openingPath });
      if (opening.geometry.kind !== 'Empty') tools.push(opening.geometry);
    } else if (fillRole) {
      const toolPath = typeNameOf(v);
      const rendered = renderToIntrinsic(v, toolPath);
      assertNoProjectedToolIdentity(rendered, toolPath);
      const openingElem =
        rendered.openingSource !== undefined
          ? renderOpeningFrom(rendered.openingSource, toolPath)
          : undefined;
      const tool =
        openingElem !== undefined
          ? resolveOpeningCutter(openingElem, toolPath).geometry
          : desugar(rendered.intrinsic, null).geometry;
      if (tool.kind !== 'Empty') tools.push(tool);
    } else {
      const toolPath =
        hostPath !== null ? `${hostPath}/voids:${v.key ?? String(i)}` : typeNameOf(v);
      tools.push(project(v, toolPath));
    }
  });
  if (tools.length > 0) geometry = csg.cutAll(geometry, tools);

  const fuses = (intrinsic.props['fuse'] as readonly Element[] | undefined) ?? [];
  if (fuses.length > 0) {
    geometry = csg.fuseAll([
      geometry,
      ...fuses.map((f, i) =>
        project(f, hostPath !== null ? `${hostPath}/fuse:${f.key ?? String(i)}` : typeNameOf(f))
      ),
    ]);
  }

  const localGeometry = geometry;
  const ops = (intrinsic.props['transform'] as readonly TransformOp[] | undefined) ?? [];
  if (ops.length > 0) {
    // Empty container geometry stays Empty: wrapping it in a transform would
    // make it look materializable (and fail) downstream. The transform still
    // reaches descendants through resolveAt's inherited chain.
    if (geometry.kind !== 'Empty') geometry = applyOps(geometry, ops);
    // Openings/fills were cut in the local frame; the host transform carries
    // them into the same frame as the host's own geometry.
    openings = openings.map((o) => transformResolved(o, ops));
  }

  return { geometry, localGeometry, openings, hostRelationships };
}

/** ':' is reserved for prop-embedded slot segments (`voids:d1`), which makes
 *  synthesized paths structurally collision-free against child keys. */
function assertKeyAllowed(key: string, path: string): void {
  if (key.includes(':')) {
    throw new Error(
      `brepjs-families: key '${key}' under '${path}' contains ':', which is reserved for prop-embedded slots`
    );
  }
}

function resolveElement(
  elem: Element,
  path: string,
  keyed: boolean,
  inherited: readonly TransformOp[]
): { readonly resolved: ResolvedElement; readonly openingSource: Element | undefined } {
  const { intrinsic, owner, typeName, archetype, semantics, openingSource, attributes } =
    renderToIntrinsic(elem, path);
  const d = desugar(intrinsic, path);
  // The element's own transform is applied inside desugar (local frame, after
  // voids/fuse); ancestor transforms compose outside it, and thread down so
  // children ride with their parent — a composed family places as a unit.
  const geometry =
    inherited.length > 0 && d.geometry.kind !== 'Empty'
      ? applyOps(d.geometry, inherited)
      : d.geometry;
  const openings =
    inherited.length > 0 ? d.openings.map((o) => transformResolved(o, inherited)) : d.openings;
  const ownOps = (intrinsic.props['transform'] as readonly TransformOp[] | undefined) ?? [];
  const childInherited = ownOps.length > 0 ? [...ownOps, ...inherited] : inherited;
  const relationships: Relationship[] = [...d.hostRelationships];
  const children: ResolvedElement[] = [];
  const seen = new Set<string>();
  expandFragments(intrinsic.children).forEach((c, i) => {
    if (c.key !== undefined) assertKeyAllowed(c.key, path);
    const seg = c.key ?? `${typeNameOf(c)}[${i}]`;
    if (seen.has(seg)) {
      throw new Error(`brepjs-families: duplicate sibling key '${seg}' under '${path}'`);
    }
    seen.add(seg);
    const rc = resolveAt(c, `${path}/${seg}`, c.key !== undefined, childInherited);
    children.push(rc);
    relationships.push({ kind: 'Contains', target: rc.keyPath });
  });
  children.push(...openings);
  const resolved: ResolvedElement = {
    worldTransforms: childInherited,
    localGeometry: d.localGeometry,
    type: typeName,
    archetype,
    semantics,
    keyPath: path,
    keyed,
    geometry,
    localTransforms: ownOps,
    props: owner.props,
    attributes,
    relationships,
    children,
  };
  linkOrigin(resolved, elem);
  return { resolved, openingSource };
}

function resolveAt(
  elem: Element,
  path: string,
  keyed: boolean,
  inherited: readonly TransformOp[]
): ResolvedElement {
  return resolveElement(elem, path, keyed, inherited).resolved;
}

export function resolve(root: Element): ResolvedElement {
  return resolveAt(root, root.key ?? `${typeNameOf(root)}[0]`, root.key !== undefined, []);
}
