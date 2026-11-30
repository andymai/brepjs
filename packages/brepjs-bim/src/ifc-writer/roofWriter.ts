import * as WebIFC from 'web-ifc';
import type { IfcWriter, IfcOccurrenceFields } from './ifcWriter.js';
import type { IfcGuid } from '../identity/ifcGuid.js';
import type { RoofPredefinedType } from '../specs/roofSpec.js';

/** IfcRoofTypeEnum values, mirrored from {@link RoofPredefinedType}. */
export type RoofTypeEnum = RoofPredefinedType;

/**
 * Writes an IfcRoof occurrence. `localPlacementId` and `productDefinitionShapeId`
 * are the IfcLocalPlacement and IfcProductDefinitionShape express IDs produced by
 * the geometry layer; pass `null` for either when not available.
 */
export function writeRoofEntity(
  w: IfcWriter,
  guid: IfcGuid,
  name: string,
  _predefinedType: RoofTypeEnum,
  ownerHistoryId: number,
  localPlacementId: number | null,
  productDefinitionShapeId: number | null,
  fields: IfcOccurrenceFields = {}
): number {
  const id = w.nextId();
  w.writeLine({
    expressID: id,
    type: WebIFC.IFCROOF,
    GlobalId: w.mkType(WebIFC.IFCGLOBALLYUNIQUEID, guid),
    OwnerHistory: w.ref(ownerHistoryId),
    Name: w.mkType(WebIFC.IFCLABEL, name),
    Description: null,
    ObjectType: null,
    ObjectPlacement: localPlacementId === null ? null : w.ref(localPlacementId),
    Representation: productDefinitionShapeId === null ? null : w.ref(productDefinitionShapeId),
    Tag: null,
    PredefinedType: null,
    ...fields,
  });
  return id;
}
