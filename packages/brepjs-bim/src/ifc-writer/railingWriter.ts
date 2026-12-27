import * as WebIFC from 'web-ifc';
import type { IfcWriter, IfcOccurrenceFields } from './ifcWriter.js';
import type { IfcGuid } from '../identity/ifcGuid.js';
import type { RailingPredefinedType } from '../specs/railingSpec.js';

export function writeRailingEntity(
  w: IfcWriter,
  guid: IfcGuid,
  name: string,
  _predefinedType: RailingPredefinedType,
  ownerHistoryId: number,
  localPlacementId: number,
  productDefinitionShapeId: number,
  fields: IfcOccurrenceFields = {}
): number {
  const id = w.nextId();
  w.writeLine({
    expressID: id,
    type: WebIFC.IFCRAILING,
    GlobalId: w.mkType(WebIFC.IFCGLOBALLYUNIQUEID, guid),
    OwnerHistory: w.ref(ownerHistoryId),
    Name: w.mkType(WebIFC.IFCLABEL, name),
    Description: null,
    ObjectType: null,
    ObjectPlacement: w.ref(localPlacementId),
    Representation: w.ref(productDefinitionShapeId),
    Tag: null,
    PredefinedType: null,
    ...fields,
  });
  return id;
}
