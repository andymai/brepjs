import * as WebIFC from 'web-ifc';
import type { IfcWriter, IfcOccurrenceFields } from './ifcWriter.js';
import type { IfcGuid } from '../identity/ifcGuid.js';
export function writeProxyEntity(
  w: IfcWriter,
  guid: IfcGuid,
  name: string,
  predefinedType: string,
  ownerHistoryId: number,
  localPlacementId: number,
  productDefinitionShapeId: number,
  fields: IfcOccurrenceFields = {}
): number {
  const id = w.nextId();
  w.writeLine({
    expressID: id,
    type: WebIFC.IFCBUILDINGELEMENTPROXY,
    GlobalId: w.mkType(WebIFC.IFCGLOBALLYUNIQUEID, guid),
    OwnerHistory: w.ref(ownerHistoryId),
    Name: w.mkType(WebIFC.IFCLABEL, name),
    Description: null,
    ObjectType: null,
    ObjectPlacement: w.ref(localPlacementId),
    Representation: w.ref(productDefinitionShapeId),
    Tag: null,
    PredefinedType: { type: 3, value: predefinedType },
    ...fields,
  });
  return id;
}
