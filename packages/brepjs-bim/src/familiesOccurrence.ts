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
import { ClassificationRefSchema } from './specs/materialSpec.js';
import type { SurfaceStyleSpec } from './specs/styleSpec.js';
import { bodyClassifications, type BimCategory } from './types/bimTypes.js';
import { disposeBody } from './types/body.js';
import type { ClassificationRef } from './types/classificationTypes.js';
import { declaredRole, type BimPropertySets, type BimTypeSpec } from './types/elementSemantics.js';

export interface DeferredLink {
  readonly keyPath: string;
  readonly apply: () => Result<unknown, BimError>;
}

export interface ResolvedElementIdentity {
  readonly appearance?: SurfaceAppearance | undefined;
  readonly classification?: ClassificationRef | undefined;
  readonly definition?: TypeDefinitionIntent | undefined;
  readonly definitionKey?: string | undefined;
  readonly tag?: string | undefined;
  readonly description?: string | undefined;
  readonly objectType?: string | undefined;
}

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
  systemDescription: nonEmptyTrimmedString.optional(),
  parent: boundaryClassificationRefSchema.optional(),
});
const boundaryDefinitionSchema = z.strictObject({
  key: nonEmptyTrimmedString,
  name: nonEmptyTrimmedString,
  role: nonEmptyTrimmedString.optional(),
  objectType: nonEmptyTrimmedString.optional(),
  propertySets: propertySetsSchema.optional(),
  classifications: z.array(boundaryClassificationSchema).optional(),
});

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

function withKeyPath(error: BimError, keyPath: string): BimError {
  return {
    ...error,
    metadata: { ...error.metadata, keyPath },
  };
}

/** Validate declarative identity attributes at the BIM projection boundary. */
export function parseElementIdentity(
  el: ResolvedElement
): Result<ResolvedElementIdentity, BimError> {
  const fail = (code: string, message: string): Result<never, BimError> =>
    err(withKeyPath(specError(code, message), el.keyPath));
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

  let classification: ClassificationRef | undefined;
  if (attrs['classification'] !== undefined) {
    const parsedClassification = ClassificationRefSchema.safeParse(attrs['classification']);
    if (!parsedClassification.success) {
      return fail(
        'FAMILIES_INVALID_IDENTITY',
        `familiesToBim: invalid 'classification' at '${el.keyPath}': ${parsedClassification.error.message}`
      );
    }
    classification = parsedClassification.data;
  }

  return ok({
    appearance,
    classification,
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

/** Pre-validate category-specific identity constraints before allocating bodies. */
export function validateIdentityForCategory(
  keyPath: string,
  category: BimCategory,
  identity: {
    readonly tag?: string | undefined;
    readonly definition?: TypeDefinitionIntent | undefined;
    readonly definitionKey?: string | undefined;
    readonly appearance?: SurfaceAppearance | undefined;
  }
): Result<void, BimError> {
  if (category === 'SPACE' && identity.tag !== undefined) {
    return err(
      withKeyPath(
        specError(
          'FAMILIES_UNSUPPORTED_METADATA',
          `familiesToBim: '${keyPath}' (SPACE) does not support 'tag' — IfcSpace has no Tag attribute`
        ),
        keyPath
      )
    );
  }
  if (
    (identity.definition !== undefined || identity.definitionKey !== undefined) &&
    !isTypeableCategory(category)
  ) {
    return err(
      withKeyPath(
        specError(
          'FAMILIES_UNSUPPORTED_TYPE_DEFINITION',
          `familiesToBim: '${keyPath}' (${category}) does not support shared BIM type definitions`
        ),
        keyPath
      )
    );
  }
  if (category === 'ELEMENT_ASSEMBLY' && identity.appearance !== undefined) {
    return err(
      withKeyPath(
        specError(
          'FAMILIES_UNSUPPORTED_APPEARANCE',
          `familiesToBim: '${keyPath}' is a bodyless ElementAssembly and cannot carry appearance — apply appearance to its geometry-bearing children instead`
        ),
        keyPath
      )
    );
  }
  return ok(undefined);
}

function registerSharedType(
  model: BimDocument,
  keyPath: string,
  category: TypeableCategory,
  definition: TypeDefinitionIntent,
  fallbackRole: string | undefined
): Result<void, BimError> {
  const inheritedRole = definition.role === undefined ? fallbackRole : undefined;
  const effectiveRole = definition.role ?? inheritedRole;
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
  if (!declared.ok) {
    const message =
      declared.error.code === 'CONFLICTING_TYPE_DEFINITION' && inheritedRole !== undefined
        ? `${declared.error.message} (at '${keyPath}', definition '${definition.key}' inherited role '${inheritedRole}' from element predefinedType)`
        : declared.error.message;
    return err({
      ...declared.error,
      message,
      metadata: {
        ...declared.error.metadata,
        keyPath,
        ...(inheritedRole !== undefined ? { inferredRole: inheritedRole } : {}),
      },
    });
  }
  return ok(undefined);
}

function applySurfaceAppearance(
  model: BimDocument,
  ref: RecordRef,
  keyPath: string,
  appearance: SurfaceAppearance
): Result<void, BimError> {
  const record = model.getElement(ref);
  const style = surfaceStyleFromAppearance(appearance);
  // ADR-0008: CurtainWall is a NONE assembly parent whose generated PLATE/MEMBER
  // children are not exposed in JSX, so each BODY child receives the style.
  if (record.category === 'CURTAIN_WALL') {
    for (const child of model.getChildren(ref)) {
      const styled = model.setSurfaceStyle(child.localId, style);
      if (!styled.ok) return err(withKeyPath(styled.error, keyPath));
    }
    return ok(undefined);
  }
  const styled = model.setSurfaceStyle(ref, style);
  return styled.ok ? styled : err(withKeyPath(styled.error, keyPath));
}

export function applyClassifications(
  model: BimDocument,
  ref: RecordRef,
  keyPath: string,
  classifications: readonly ClassificationRef[]
): Result<void, BimError> {
  for (const classification of classifications) {
    const edge = model.addClassification(classification, [ref]);
    if (!edge.ok) return err(withKeyPath(edge.error, keyPath));
  }
  return ok(undefined);
}

/**
 * Apply merged occurrence metadata, shared BIM type definition/assignment,
 * classifications, and surface appearance for a projected product occurrence.
 */
export function applyOccurrenceIdentity(
  model: BimDocument,
  ref: RecordRef,
  el: ResolvedElement,
  links: DeferredLink[],
  preParsed?: ResolvedElementIdentity
): Result<void, BimError> {
  let id: ResolvedElementIdentity;
  if (preParsed !== undefined) {
    id = preParsed;
  } else {
    const parsed = parseElementIdentity(el);
    if (!parsed.ok) return parsed;
    id = parsed.value;
  }
  const record = model.getElement(ref);

  const valid = validateIdentityForCategory(el.keyPath, record.category, id);
  if (!valid.ok) return valid;

  const name = authoredOccurrenceName(el);
  const metadata = {
    ...(name !== undefined ? { name } : {}),
    ...(id.tag !== undefined ? { tag: id.tag } : {}),
    ...(id.description !== undefined ? { description: id.description } : {}),
    ...(id.objectType !== undefined ? { objectType: id.objectType } : {}),
  };
  if (Object.keys(metadata).length > 0) {
    const updated = model.setOccurrence(ref, { metadata });
    if (!updated.ok) return err(withKeyPath(updated.error, el.keyPath));
  }

  const effectiveKey = id.definition?.key ?? id.definitionKey;
  if (id.definition !== undefined && isTypeableCategory(record.category)) {
    const declared = registerSharedType(
      model,
      el.keyPath,
      record.category,
      id.definition,
      declaredRole(record)
    );
    if (!declared.ok) return declared;
  }
  if (effectiveKey !== undefined) {
    links.push({
      keyPath: el.keyPath,
      apply: () => model.assignType(ref, effectiveKey),
    });
  }

  if (id.appearance !== undefined) {
    const styled = applySurfaceAppearance(model, ref, el.keyPath, id.appearance);
    if (!styled.ok) return styled;
  }

  if (id.classification !== undefined) {
    const classified = applyClassifications(model, ref, el.keyPath, [id.classification]);
    if (!classified.ok) return classified;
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

export interface ProjectOccurrenceOptions {
  /** Fallback objectType from a synthesized civil product role (overridden by identity.objectType). */
  readonly defaultObjectType?: string | undefined;
}

function parseOptionalIntentString(
  keyPath: string,
  field: string,
  value: unknown
): Result<string | undefined, BimError> {
  if (value === undefined) return ok(undefined);
  const parsed = nonEmptyTrimmedString.safeParse(value);
  if (!parsed.success) {
    return err(
      withKeyPath(
        specError(
          'FAMILIES_INVALID_IDENTITY',
          `familiesToBim: invalid '${field}' at '${keyPath}': ${parsed.error.message}`
        ),
        keyPath
      )
    );
  }
  return ok(parsed.data);
}

export function projectOccurrence(
  model: BimDocument,
  element: ResolvedElement,
  intent: OccurrenceIntent,
  frame: RigidFrame,
  evaluator: csg.Evaluator | undefined,
  options?: ProjectOccurrenceOptions
): Result<ProjectedOccurrence, BimError> {
  const failure = (message: string, code = 'FAMILIES_UNSUPPORTED_INTENT') =>
    err(withKeyPath(specError(code, message + ' at ' + element.keyPath), element.keyPath));

  const parsedIdentity = parseElementIdentity(element);
  if (!parsedIdentity.ok) return parsedIdentity;
  const identity = parsedIdentity.value;

  const intentName = parseOptionalIntentString(
    element.keyPath,
    'metadata.name',
    intent.metadata?.name
  );
  if (!intentName.ok) return intentName;
  const intentTag = parseOptionalIntentString(
    element.keyPath,
    'metadata.tag',
    intent.metadata?.tag
  );
  if (!intentTag.ok) return intentTag;
  const intentDescription = parseOptionalIntentString(
    element.keyPath,
    'metadata.description',
    intent.metadata?.description
  );
  if (!intentDescription.ok) return intentDescription;
  const intentObjectType = parseOptionalIntentString(
    element.keyPath,
    'metadata.objectType',
    intent.metadata?.objectType
  );
  if (!intentObjectType.ok) return intentObjectType;
  const intentDefinitionKey = parseOptionalIntentString(
    element.keyPath,
    'definitionKey',
    intent.definitionKey
  );
  if (!intentDefinitionKey.ok) return intentDefinitionKey;

  let intentDefinition: TypeDefinitionIntent | undefined;
  if (intent.definition !== undefined) {
    const parsedDef = boundaryDefinitionSchema.safeParse(intent.definition);
    if (!parsedDef.success) {
      return err(
        withKeyPath(
          specError(
            'FAMILIES_INVALID_IDENTITY',
            `familiesToBim: invalid 'definition' at '${element.keyPath}': ${parsedDef.error.message}`
          ),
          element.keyPath
        )
      );
    }
    intentDefinition = parsedDef.data as TypeDefinitionIntent;
  }

  if (
    intentTag.value !== undefined &&
    identity.tag !== undefined &&
    intentTag.value !== identity.tag
  ) {
    return failure("Conflicting 'tag' between OccurrenceIntent and identity props");
  }
  if (
    intentDescription.value !== undefined &&
    identity.description !== undefined &&
    intentDescription.value !== identity.description
  ) {
    return failure("Conflicting 'description' between OccurrenceIntent and identity props");
  }
  if (
    intentObjectType.value !== undefined &&
    identity.objectType !== undefined &&
    intentObjectType.value !== identity.objectType
  ) {
    return failure("Conflicting 'objectType' between OccurrenceIntent and identity props");
  }

  const category =
    intent.category === 'ELEMENT_ASSEMBLY'
      ? intent.category
      : bodyClassifications.find((c) => c === intent.category);
  if (!category) return failure('Unsupported category ' + intent.category);

  if (
    intentDefinition !== undefined &&
    intentDefinitionKey.value !== undefined &&
    intentDefinitionKey.value !== intentDefinition.key
  ) {
    return failure('Conflicting type reference', 'FAMILIES_CONFLICTING_TYPE');
  }
  const typeKeys = [
    intentDefinition?.key,
    intentDefinitionKey.value,
    identity.definition?.key,
    identity.definitionKey,
  ].filter((k): k is string => k !== undefined);
  if (new Set(typeKeys).size > 1) {
    return failure('Conflicting type reference', 'FAMILIES_CONFLICTING_TYPE');
  }
  if (
    intentDefinition !== undefined &&
    identity.definition !== undefined &&
    !sameTypeDefinitionIntent(intentDefinition, identity.definition)
  ) {
    return failure('Conflicting type definition', 'FAMILIES_CONFLICTING_TYPE');
  }

  const definition = intentDefinition ?? identity.definition;
  const definitionKey = typeKeys[0];
  const effectiveTag = identity.tag ?? intentTag.value;
  const effectiveDescription = identity.description ?? intentDescription.value;
  const effectiveObjectType =
    identity.objectType ?? intentObjectType.value ?? options?.defaultObjectType;
  const effectiveName = authoredOccurrenceName(element) ?? intentName.value;

  const valid = validateIdentityForCategory(element.keyPath, category, {
    tag: effectiveTag,
    definition,
    definitionKey,
    appearance: identity.appearance,
  });
  if (!valid.ok) return valid;

  if (definition !== undefined && isTypeableCategory(category)) {
    const declared = registerSharedType(model, element.keyPath, category, definition, intent.role);
    if (!declared.ok) return declared;
  }

  const metadata = {
    ...(effectiveName !== undefined ? { name: effectiveName } : {}),
    ...(effectiveTag !== undefined ? { tag: effectiveTag } : {}),
    ...(effectiveDescription !== undefined ? { description: effectiveDescription } : {}),
    ...(effectiveObjectType !== undefined ? { objectType: effectiveObjectType } : {}),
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
      { name: effectiveName ?? element.keyPath },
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
  if (identity.appearance !== undefined) {
    const styled = applySurfaceAppearance(model, ref, element.keyPath, identity.appearance);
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

  const classifications: ClassificationRef[] = [...(intent.classifications ?? [])];
  const own = identity.classification;
  if (own && !classifications.some((c) => canonicalDataKey(c) === canonicalDataKey(own)))
    classifications.push(own);
  const classified = applyClassifications(model, ref, element.keyPath, classifications);
  if (!classified.ok) return classified;

  return ok({ ref, ...(definitionKey !== undefined ? { definitionKey } : {}) });
}
