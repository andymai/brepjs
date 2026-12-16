import { err, ok, type csg, type Result } from 'brepjs';
import type { OccurrenceIntent, ResolvedElement } from 'brepjs-families';
import { specError, type BimError } from './errors/bimError.js';
import { prepareFamilyBody } from './familiesBody.js';
import type { RecordRef } from './identity/recordRef.js';
import { authoring } from './model/authoring.js';
import type { BimDocument } from './model/bimDocument.js';
import { decomposeFrame, type RigidFrame } from './placementFrame.js';
import { propertySetsSchema } from './model/documentSemantics.js';
import type { BimPropertySets } from './types/elementSemantics.js';
import { bodyClassifications } from './types/bimTypes.js';
import { disposeBody } from './types/body.js';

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

export function projectOccurrence(
  model: BimDocument,
  element: ResolvedElement,
  intent: OccurrenceIntent,
  frame: RigidFrame,
  evaluator: csg.Evaluator | undefined
): Result<RecordRef, BimError> {
  const failure = (message: string) =>
    err({
      ...specError('FAMILIES_UNSUPPORTED_INTENT', message + ' at ' + element.keyPath),
      metadata: { keyPath: element.keyPath },
    });
  const category =
    intent.category === 'ELEMENT_ASSEMBLY'
      ? intent.category
      : bodyClassifications.find((c) => c === intent.category);
  if (!category) return failure('Unsupported category ' + intent.category);
  const definition = intent.definition;
  if (definition && intent.definitionKey && intent.definitionKey !== definition.key)
    return failure('Conflicting type reference');
  if (definition) {
    const declared = model.defineType({
      category,
      definitionKey: definition.key,
      name: definition.name,
      ...(definition.role && { role: definition.role }),
      ...(definition.objectType && { objectType: definition.objectType }),
      ...(definition.propertySets && { properties: definition.propertySets }),
      ...(definition.classifications && { classifications: definition.classifications }),
    });
    if (!declared.ok) return declared;
  }
  const authoredName = trimmedNonEmptyString(element.attributes['name']);
  const metadata = {
    ...(authoredName !== undefined ? { name: authoredName } : {}),
    ...intent.metadata,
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
      { name: intent.metadata?.name ?? element.keyPath },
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
  return ok(ref);
}
