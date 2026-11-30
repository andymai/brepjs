import { err, ok, type csg, type Result } from 'brepjs';
import type { OccurrenceIntent, ResolvedElement } from 'brepjs-families';
import { specError, type BimError } from './errors/bimError.js';
import { prepareFamilyBody } from './familiesBody.js';
import type { RecordRef } from './identity/recordRef.js';
import { authoring } from './model/authoring.js';
import type { BimDocument } from './model/bimDocument.js';
import { decomposeFrame, type RigidFrame } from './placementFrame.js';
import { bodyClassifications } from './types/bimTypes.js';
import { disposeBody } from './types/body.js';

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
  const metadata = {
    ...(typeof element.attributes['name'] === 'string' ? { name: element.attributes['name'] } : {}),
    ...intent.metadata,
  };
  const material =
    element.attributes['material'] ??
    element.props['materialName'] ??
    (element.semantics?.kind === 'product' ? element.semantics.material : undefined);
  if (typeof material === 'string') {
    const associated = model.addMaterial({ materialName: material }, [ref]);
    if (!associated.ok) return associated;
  }

  const fields = model.setOccurrence(ref, {
    ...(intent.role && { role: intent.role }),
    ...(intent.propertySets && { properties: intent.propertySets }),
    metadata,
  });
  if (!fields.ok) return fields;

  for (const classification of intent.classifications ?? []) {
    const edge = model.addClassification(classification, [ref]);
    if (!edge.ok) return edge;
  }
  return ok(ref);
}
