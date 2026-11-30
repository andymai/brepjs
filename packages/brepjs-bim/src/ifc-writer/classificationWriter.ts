import * as WebIFC from 'web-ifc';
import type { IfcGuid } from '../identity/ifcGuid.js';
import type { IfcWriter } from './ifcWriter.js';
import type { IfcSchema } from './schemaVersion.js';
import type {
  ClassificationRef,
  ClassificationReferenceNode,
} from '../types/classificationTypes.js';

export type { ClassificationRef } from '../types/classificationTypes.js';

/** Classifications and intermediate references can be shared by occurrences and definitions. */
export function writeClassificationRefs(
  w: IfcWriter,
  ownerHistoryId: number,
  refs: ReadonlyMap<ClassificationRef, readonly number[]>,
  schema: IfcSchema = 'IFC4'
): void {
  writeClassificationAssignments(
    w,
    ownerHistoryId,
    Array.from(refs, ([ref, targets]) => ({ ref, targets })),
    schema
  );
}

export interface ClassificationAssignment {
  readonly ref: ClassificationRef;
  readonly targets: readonly number[];
  readonly guid?: IfcGuid;
}

/** Share classification resources while retaining each authored association and its endpoints. */
export function writeClassificationAssignments(
  w: IfcWriter,
  ownerHistoryId: number,
  assignments: readonly ClassificationAssignment[],
  schema: IfcSchema = 'IFC4'
): void {
  const systems = new Map<string, number>();
  const references = new Map<string, number>();
  const optional = (type: number, value: string | undefined) =>
    value === undefined ? null : w.mkType(type, value);

  const reference = (ref: ClassificationReferenceNode, systemId: number): number => {
    const parentId = ref.parent ? reference(ref.parent, systemId) : systemId;
    const key = JSON.stringify([
      parentId,
      ref.code,
      ref.description,
      ref.referenceDescription,
      ref.referenceLocation,
    ]);
    const existing = references.get(key);
    if (existing !== undefined) return existing;
    const id = w.writeLine({
      expressID: w.nextId(),
      type: WebIFC.IFCCLASSIFICATIONREFERENCE,
      Location: optional(WebIFC.IFCURIREFERENCE, ref.referenceLocation),
      Identification: w.mkType(WebIFC.IFCIDENTIFIER, ref.code),
      Name: optional(WebIFC.IFCLABEL, ref.description),
      ReferencedSource: w.ref(parentId),
      Description: optional(WebIFC.IFCTEXT, ref.referenceDescription),
      Sort: null,
    });
    references.set(key, id);
    return id;
  };

  for (const { ref, targets: related, guid } of assignments) {
    if (!related.length) continue;
    const key = JSON.stringify([
      ref.system,
      ref.source,
      ref.edition,
      ref.editionDate,
      ref.systemDescription,
      ref.location,
    ]);
    let id = systems.get(key);
    if (id === undefined) {
      id = w.writeLine({
        expressID: w.nextId(),
        type: WebIFC.IFCCLASSIFICATION,
        Name: w.mkType(WebIFC.IFCLABEL, ref.system),
        Source: optional(WebIFC.IFCLABEL, ref.source),
        Edition: optional(WebIFC.IFCLABEL, ref.edition),
        EditionDate: optional(WebIFC.IFCDATE, ref.editionDate),
        Description: optional(WebIFC.IFCTEXT, ref.systemDescription),
        [schema === 'IFC4' ? 'Location' : 'Specification']: optional(
          WebIFC.IFCURIREFERENCE,
          ref.location
        ),
        ReferenceTokens: null,
      });
      systems.set(key, id);
    }
    const referenceId = reference(ref, id);
    const relation = w.nextId();
    w.writeLine({
      expressID: relation,
      type: WebIFC.IFCRELASSOCIATESCLASSIFICATION,
      GlobalId: w.mkType(WebIFC.IFCGLOBALLYUNIQUEID, guid ?? w.guidFor(relation)),
      OwnerHistory: w.ref(ownerHistoryId),
      Name: null,
      Description: null,
      RelatedObjects: related.map((target) => w.ref(target)),
      RelatingClassification: w.ref(referenceId),
    });
  }
}
