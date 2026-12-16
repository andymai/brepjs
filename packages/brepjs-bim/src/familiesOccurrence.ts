import { z } from 'zod';
import { err, ok, type csg, type Result } from 'brepjs';
import type {
  OccurrenceIntent,
  ResolvedElement,
  SurfaceAppearance,
  TypeDefinitionIntent,
} from 'brepjs-families';
import { specError, type BimError } from './errors/bimError.js';
import { prepareFamilyBody } from './familiesBody.js';
import type { RecordRef } from './identity/recordRef.js';
import { authoring } from './model/authoring.js';
import type { BimDocument } from './model/bimDocument.js';
import { decomposeFrame, type RigidFrame } from './placementFrame.js';
import { propertySetsSchema } from './model/documentSemantics.js';
import { declaredRole, type BimPropertySets, type BimTypeSpec } from './types/elementSemantics.js';
import { bodyClassifications, type BimCategory } from './types/bimTypes.js';
import { disposeBody } from './types/body.js';
import type { SurfaceStyleSpec } from './specs/styleSpec.js';

const nonEmptyTrimmedString = z.string().trim().min(1);
const unitChannel = z.number().finite().min(0).max(1);
const boundaryAppearanceSchema = z.strictObject({
  name: nonEmptyTrimmedString.optional(),
  r: unitChannel,
  g: unitChannel,
  b: unitChannel,
  transparency: unitChannel.optional(),
});
const boundaryClassificationRefSchema: z.ZodType<Record<string, unknown>> = z.strictObject({
  code: nonEmptyTrimmedString,
  description: z.string().optional(),
  referenceDescription: z.string().optional(),
  referenceLocation: z.string().optional(),
  get parent() {
    return boundaryClassificationRefSchema.optional();
  },
});
const boundaryClassificationSchema = z.strictObject({
  system: nonEmptyTrimmedString,
  code: nonEmptyTrimmedString,
  description: z.string().optional(),
  referenceDescription: z.string().optional(),
  referenceLocation: z.string().optional(),
  source: nonEmptyTrimmedString.optional(),
  edition: nonEmptyTrimmedString.optional(),
  editionDate: z.iso.date().optional(),
  location: nonEmptyTrimmedString.optional(),
  systemDescription: z.string().optional(),
  parent: boundaryClassificationRefSchema.optional(),
});
const boundaryDefinitionSchema = z.strictObject({
  key: nonEmptyTrimmedString,
  name: nonEmptyTrimmedString,
  role: nonEmptyTrimmedString.optional(),
  objectType: nonEmptyTrimmedString.optional(),
  propertySets: z
    .record(
      nonEmptyTrimmedString,
      z
        .record(nonEmptyTrimmedString, z.union([z.string(), z.number(), z.boolean()]))
        .refine(
          (set) => Object.keys(set).length > 0,
          'A property set must contain at least one property'
        )
    )
    .optional(),
  classifications: z.array(boundaryClassificationSchema).optional(),
});

export interface DeferredLink {
  readonly keyPath: string;
  readonly apply: () => Result<unknown, BimError>;
}

export interface ResolvedElementIdentity {
  readonly appearance?: SurfaceAppearance | undefined;
  readonly definition?: TypeDefinitionIntent | undefined;
  readonly definitionKey?: string | undefined;
  readonly tag?: string | undefined;
  readonly description?: string | undefined;
  readonly objectType?: string | undefined;
}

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

function sameAppearance(a: SurfaceAppearance, b: SurfaceAppearance): boolean {
  return (
    a.r === b.r &&
    a.g === b.g &&
    a.b === b.b &&
    a.name === b.name &&
    (a.transparency ?? 0) === (b.transparency ?? 0)
  );
}

/** Validate the 6 declarative identity attributes at the BIM projection boundary. */
export function parseElementIdentity(
  el: ResolvedElement
): Result<ResolvedElementIdentity, BimError> {
  const fail = (code: string, message: string): Result<never, BimError> =>
    err({ ...specError(code, message), metadata: { keyPath: el.keyPath } });
  const attrs = el.attributes;

  let appearance: SurfaceAppearance | undefined;
  if (attrs['appearance'] !== undefined) {
    const parsed = boundaryAppearanceSchema.safeParse(attrs['appearance']);
    if (!parsed.success) {
      return fail(
        'FAMILIES_INVALID_IDENTITY',
        `familiesToBim: invalid 'appearance' at '${el.keyPath}': ${parsed.error.message}`
      );
    }
    appearance = parsed.data;
  }

  let definition: TypeDefinitionIntent | undefined;
  if (attrs['definition'] !== undefined) {
    const parsed = boundaryDefinitionSchema.safeParse(attrs['definition']);
    if (!parsed.success) {
      return fail(
        'FAMILIES_INVALID_IDENTITY',
        `familiesToBim: invalid 'definition' at '${el.keyPath}': ${parsed.error.message}`
      );
    }
    definition = parsed.data as TypeDefinitionIntent;
  }

  const parseStringField = (
    field: 'definitionKey' | 'tag' | 'description' | 'objectType'
  ): Result<string | undefined, BimError> => {
    const raw = attrs[field];
    if (raw === undefined) return ok(undefined);
    const parsed = nonEmptyTrimmedString.safeParse(raw);
    if (!parsed.success) {
      return fail(
        'FAMILIES_INVALID_IDENTITY',
        `familiesToBim: invalid '${field}' at '${el.keyPath}': ${parsed.error.message}`
      );
    }
    return ok(parsed.data);
  };

  const definitionKey = parseStringField('definitionKey');
  if (!definitionKey.ok) return definitionKey;
  const tag = parseStringField('tag');
  if (!tag.ok) return tag;
  const description = parseStringField('description');
  if (!description.ok) return description;
  const objectType = parseStringField('objectType');
  if (!objectType.ok) return objectType;

  if (
    definition !== undefined &&
    definitionKey.value !== undefined &&
    definition.key !== definitionKey.value
  ) {
    return fail(
      'FAMILIES_CONFLICTING_TYPE',
      `familiesToBim: conflicting definition.key ('${definition.key}') and definitionKey ('${definitionKey.value}') at '${el.keyPath}'`
    );
  }

  return ok({
    appearance,
    definition,
    definitionKey: definitionKey.value,
    tag: tag.value,
    description: description.value,
    objectType: objectType.value,
  });
}

function toHexByte(channel: number): string {
  return Math.round(channel * 255)
    .toString(16)
    .padStart(2, '0');
}

/** Convert a neutral SurfaceAppearance into a SurfaceStyleSpec with deterministic hex fallback name. */
export function surfaceStyleFromAppearance(appearance: SurfaceAppearance): SurfaceStyleSpec {
  const hex = `#${toHexByte(appearance.r)}${toHexByte(appearance.g)}${toHexByte(appearance.b)}`;
  const roundedTransparency =
    appearance.transparency !== undefined ? Number(appearance.transparency.toFixed(4)) : 0;
  const defaultName = roundedTransparency > 0 ? `${hex}@${roundedTransparency}` : hex;
  return {
    name: appearance.name ?? defaultName,
    r: appearance.r,
    g: appearance.g,
    b: appearance.b,
    ...(appearance.transparency !== undefined ? { transparency: appearance.transparency } : {}),
  };
}

type TypeableCategory = Exclude<BimTypeSpec['category'], 'EARTHWORKS_FILL'>;

function isTypeableCategory(category: BimCategory): category is TypeableCategory {
  if (category === 'EARTHWORKS_FILL') return false;
  return (
    category === 'CURTAIN_WALL' ||
    category === 'ELEMENT_ASSEMBLY' ||
    (bodyClassifications as readonly string[]).includes(category)
  );
}

function applySurfaceAppearance(
  model: BimDocument,
  ref: RecordRef,
  keyPath: string,
  appearance: SurfaceAppearance
): Result<void, BimError> {
  const record = model.getElement(ref);
  if (record.category === 'ELEMENT_ASSEMBLY') {
    return err({
      ...specError(
        'FAMILIES_UNSUPPORTED_APPEARANCE',
        `familiesToBim: '${keyPath}' is a bodyless ElementAssembly and cannot carry appearance — apply appearance to its geometry-bearing children instead`
      ),
      metadata: { keyPath },
    });
  }
  const style = surfaceStyleFromAppearance(appearance);
  if (record.category === 'CURTAIN_WALL') {
    for (const child of model.getChildren(ref)) {
      const styled = model.setSurfaceStyle(child.localId, style);
      if (!styled.ok) return styled;
    }
    return ok(undefined);
  }
  return model.setSurfaceStyle(ref, style);
}

/**
 * Apply merged occurrence metadata, shared BIM type definition/assignment, and
 * surface appearance for a projected product occurrence in one place.
 */
export function applyOccurrenceIdentity(
  model: BimDocument,
  ref: RecordRef,
  el: ResolvedElement,
  links: DeferredLink[]
): Result<void, BimError> {
  const parsed = parseElementIdentity(el);
  if (!parsed.ok) return parsed;
  const id = parsed.value;
  const record = model.getElement(ref);

  if (record.category === 'SPACE' && id.tag !== undefined) {
    return err({
      ...specError(
        'FAMILIES_UNSUPPORTED_METADATA',
        `familiesToBim: '${el.keyPath}' (SPACE) does not support 'tag' — IfcSpace has no Tag attribute`
      ),
      metadata: { keyPath: el.keyPath },
    });
  }

  const name = authoredOccurrenceName(el);
  const metadata = {
    ...(name !== undefined ? { name } : {}),
    ...(id.tag !== undefined ? { tag: id.tag } : {}),
    ...(id.description !== undefined ? { description: id.description } : {}),
    ...(id.objectType !== undefined ? { objectType: id.objectType } : {}),
  };
  if (Object.keys(metadata).length > 0) {
    const updated = model.setOccurrence(ref, { metadata });
    if (!updated.ok) return updated;
  }

  const effectiveKey = id.definition?.key ?? id.definitionKey;
  if (id.definition !== undefined || effectiveKey !== undefined) {
    if (!isTypeableCategory(record.category)) {
      return err({
        ...specError(
          'FAMILIES_UNSUPPORTED_TYPE',
          `familiesToBim: '${el.keyPath}' (${record.category}) does not support shared BIM type definitions`
        ),
        metadata: { keyPath: el.keyPath },
      });
    }
    if (id.definition !== undefined) {
      const inheritedRole = id.definition.role === undefined ? declaredRole(record) : undefined;
      const effectiveRole = id.definition.role ?? inheritedRole;
      const declared = model.defineType({
        category: record.category,
        definitionKey: id.definition.key,
        name: id.definition.name,
        ...(effectiveRole !== undefined ? { role: effectiveRole } : {}),
        ...(id.definition.objectType !== undefined ? { objectType: id.definition.objectType } : {}),
        ...(id.definition.propertySets !== undefined
          ? { properties: id.definition.propertySets }
          : {}),
        ...(id.definition.classifications !== undefined
          ? { classifications: id.definition.classifications }
          : {}),
      });
      if (!declared.ok) {
        const message =
          declared.error.code === 'CONFLICTING_TYPE_DEFINITION' && inheritedRole !== undefined
            ? `${declared.error.message} (at '${el.keyPath}', definition '${id.definition.key}' inherited role '${inheritedRole}' from element predefinedType)`
            : declared.error.message;
        return err({
          ...declared.error,
          message,
          metadata: {
            ...declared.error.metadata,
            keyPath: el.keyPath,
            ...(inheritedRole !== undefined ? { inferredRole: inheritedRole } : {}),
          },
        });
      }
    }
    if (effectiveKey !== undefined) {
      links.push({
        keyPath: el.keyPath,
        apply: () => model.assignType(ref, effectiveKey),
      });
    }
  }

  if (id.appearance !== undefined) {
    const styled = applySurfaceAppearance(model, ref, el.keyPath, id.appearance);
    if (!styled.ok) return styled;
  }

  return ok(undefined);
}

function occurrenceProperties(
  element: ResolvedElement,
  intent: OccurrenceIntent
): Result<BimPropertySets | undefined, BimError> {
  const fail = (detail: string) =>
    err(specError('FAMILIES_INVALID_PROPERTIES', detail + ' at ' + element.keyPath));
  const invocation = propertySetsSchema.optional().safeParse(element.attributes['psets']);
  if (!invocation.success) return fail(invocation.error.message);
  const sets = new Map(Object.entries(invocation.data ?? {}));
  for (const [name, incoming] of Object.entries(intent.propertySets ?? {})) {
    const existing = sets.get(name);
    for (const [key, value] of Object.entries(incoming)) {
      if (existing && Object.hasOwn(existing, key) && existing[key] !== value)
        return fail('Conflicting values for ' + name + '.' + key);
    }
    sets.set(name, { ...existing, ...incoming });
  }
  if (element.semantics?.kind === 'product') {
    for (const [key, value] of Object.entries(element.semantics.properties ?? {})) {
      if (![...sets.values()].some((set) => Object.hasOwn(set, key) && set[key] === value))
        return fail('Civil property ' + key + ' requires a named property set');
    }
  }
  return ok(sets.size ? Object.fromEntries(sets) : undefined);
}

/** Trims a non-empty string, returning undefined for non-strings or whitespace-only values. */
export function trimmedNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Authored display name from `attributes.name`, falling back to civil `semantics.properties.name`. */
export function authoredOccurrenceName(el: ResolvedElement): string | undefined {
  const fromAttributes = trimmedNonEmptyString(el.attributes['name']);
  if (fromAttributes !== undefined) return fromAttributes;
  const fromSemantics =
    el.semantics && 'properties' in el.semantics ? el.semantics.properties?.['name'] : undefined;
  return trimmedNonEmptyString(fromSemantics);
}

export interface ProjectedOccurrence {
  readonly ref: RecordRef;
  readonly definitionKey?: string | undefined;
}

export function projectOccurrence(
  model: BimDocument,
  element: ResolvedElement,
  intent: OccurrenceIntent,
  frame: RigidFrame,
  evaluator: csg.Evaluator | undefined
): Result<ProjectedOccurrence, BimError> {
  const failure = (message: string) =>
    err({
      ...specError('FAMILIES_UNSUPPORTED_INTENT', message + ' at ' + element.keyPath),
      metadata: { keyPath: element.keyPath },
    });
  const parsedIdentity = parseElementIdentity(element);
  if (!parsedIdentity.ok) return parsedIdentity;
  const identity = parsedIdentity.value;
  const isExplicitOccurrence = element.semantics?.kind === 'occurrence';

  let intentAppearance: SurfaceAppearance | undefined;
  if (intent.appearance !== undefined) {
    const parsedAppearance = boundaryAppearanceSchema.safeParse(intent.appearance);
    if (!parsedAppearance.success) {
      return err({
        ...specError(
          'FAMILIES_INVALID_IDENTITY',
          `familiesToBim: invalid 'appearance' at '${element.keyPath}': ${parsedAppearance.error.message}`
        ),
        metadata: { keyPath: element.keyPath },
      });
    }
    intentAppearance = parsedAppearance.data;
  }

  if (
    intent.metadata?.tag !== undefined &&
    identity.tag !== undefined &&
    intent.metadata.tag !== identity.tag
  ) {
    return failure("Conflicting 'tag' between OccurrenceIntent and identity props");
  }
  if (
    intent.metadata?.description !== undefined &&
    identity.description !== undefined &&
    intent.metadata.description !== identity.description
  ) {
    return failure("Conflicting 'description' between OccurrenceIntent and identity props");
  }
  if (
    isExplicitOccurrence &&
    intent.metadata?.objectType !== undefined &&
    identity.objectType !== undefined &&
    intent.metadata.objectType !== identity.objectType
  ) {
    return failure("Conflicting 'objectType' between OccurrenceIntent and identity props");
  }
  if (
    intentAppearance !== undefined &&
    identity.appearance !== undefined &&
    !sameAppearance(intentAppearance, identity.appearance)
  ) {
    return failure("Conflicting 'appearance' between OccurrenceIntent and identity props");
  }

  const category =
    intent.category === 'ELEMENT_ASSEMBLY'
      ? intent.category
      : bodyClassifications.find((c) => c === intent.category);
  if (!category) return failure('Unsupported category ' + intent.category);

  const intentDefinition = intent.definition;
  if (intentDefinition && intent.definitionKey && intent.definitionKey !== intentDefinition.key) {
    return failure('Conflicting type reference');
  }
  const typeKeys = [
    intentDefinition?.key,
    intent.definitionKey,
    identity.definition?.key,
    identity.definitionKey,
  ].filter((k): k is string => k !== undefined);
  if (new Set(typeKeys).size > 1) return failure('Conflicting type reference');
  if (
    intentDefinition !== undefined &&
    identity.definition !== undefined &&
    !sameTypeDefinitionIntent(intentDefinition, identity.definition)
  ) {
    return failure('Conflicting type definition');
  }

  const definition = intentDefinition ?? identity.definition;
  const definitionKey = typeKeys[0];
  const appearance = intentAppearance ?? identity.appearance;

  if ((definition !== undefined || definitionKey !== undefined) && !isTypeableCategory(category)) {
    return err({
      ...specError(
        'FAMILIES_UNSUPPORTED_TYPE',
        `familiesToBim: '${element.keyPath}' (${category}) does not support shared BIM type definitions`
      ),
      metadata: { keyPath: element.keyPath },
    });
  }
  if (category === 'ELEMENT_ASSEMBLY' && appearance !== undefined) {
    return err({
      ...specError(
        'FAMILIES_UNSUPPORTED_APPEARANCE',
        `familiesToBim: '${element.keyPath}' is a bodyless ElementAssembly and cannot carry appearance — apply appearance to its geometry-bearing children instead`
      ),
      metadata: { keyPath: element.keyPath },
    });
  }

  if (definition) {
    const effectiveRole = definition.role ?? intent.role;
    const declared = model.defineType({
      category,
      definitionKey: definition.key,
      name: definition.name,
      ...(effectiveRole !== undefined ? { role: effectiveRole } : {}),
      ...(definition.objectType !== undefined ? { objectType: definition.objectType } : {}),
      ...(definition.propertySets !== undefined ? { properties: definition.propertySets } : {}),
      ...(definition.classifications !== undefined
        ? { classifications: definition.classifications }
        : {}),
    });
    if (!declared.ok) return declared;
  }

  const authoredName = authoredOccurrenceName(element);
  const definedIntentMetadata = Object.fromEntries(
    Object.entries(intent.metadata ?? {}).filter(([, v]) => v !== undefined)
  );
  const metadata = {
    ...(authoredName !== undefined ? { name: authoredName } : {}),
    ...(identity.tag !== undefined ? { tag: identity.tag } : {}),
    ...(identity.description !== undefined ? { description: identity.description } : {}),
    ...(identity.objectType !== undefined ? { objectType: identity.objectType } : {}),
    ...definedIntentMetadata,
    ...(!isExplicitOccurrence && identity.objectType !== undefined
      ? { objectType: identity.objectType }
      : {}),
  };
  const properties = occurrenceProperties(element, intent);
  if (!properties.ok) return properties;
  const fields = {
    metadata,
    ...(intent.role && { role: intent.role }),
    ...(properties.value && { properties: properties.value }),
  };
  const pose = decomposeFrame(frame);
  let ref: RecordRef;
  if (category === 'ELEMENT_ASSEMBLY') {
    if (element.geometry.kind !== 'Empty' || intent.body || intent.opening)
      return failure('Assembly must be bodyless');
    const assembly = authoring(model).addElementAssembly(
      { name: intent.metadata?.name ?? authoredName ?? element.keyPath },
      { stableKey: element.keyPath }
    );
    if (!assembly.ok) return assembly;
    ref = assembly.value;
    const assigned = model.setOccurrence(ref, fields);
    if (!assigned.ok) return assigned;
    const moved = model.move(ref, pose);
    if (!moved.ok) return moved;
  } else {
    if (intent.opening && category !== 'ROOF') return failure('Opening requires a Roof');
    if (!evaluator) return failure('Authored Body requires a bodyEvaluator');
    const body = prepareFamilyBody({
      element,
      category,
      evaluator,
      productWorldFrame: frame,
      local: intent.body ? intent.body.frame === 'LOCAL' : element.localGeometry !== undefined,
      items: intent.body?.items ?? [element.localGeometry ?? element.geometry],
    });
    if (!body.ok) return body;
    const input = {
      ...fields,
      category,
      stableKey: element.keyPath,
      placement: { kind: 'LOCAL_FRAME' as const, frame: pose },
      solids: body.value.solids,
    };
    const opening = intent.opening;
    const added = opening
      ? authoring(model).addRoofWithOpening({
          ...input,
          opening: {
            slot: opening.slot,
            frame: opening.frame,
            definition: {
              kind: 'ROOF_OPENING',
              sizeX: opening.sizeX,
              sizeY: opening.sizeY,
              depth: opening.depth,
            },
          },
        })
      : model.addAuthoredBody(input);
    if (!added.ok) {
      const cleanup = disposeBody(body.value);
      return err({
        ...added.error,
        metadata: { ...added.error.metadata, keyPath: element.keyPath, cleanup },
      });
    }
    ref = 'roof' in added.value ? added.value.roof : added.value;
  }
  if (appearance !== undefined) {
    const styled = applySurfaceAppearance(model, ref, element.keyPath, appearance);
    if (!styled.ok) return styled;
  }
  const material =
    element.attributes['material'] ??
    element.props['materialName'] ??
    (element.semantics?.kind === 'product' ? element.semantics.material : undefined);
  if (typeof material === 'string') {
    const associated = model.addMaterial({ materialName: material }, [ref]);
    if (!associated.ok) return associated;
  }

  for (const classification of intent.classifications ?? []) {
    const edge = model.addClassification(classification, [ref]);
    if (!edge.ok) return edge;
  }
  return ok({ ref, ...(definitionKey !== undefined ? { definitionKey } : {}) });
}
