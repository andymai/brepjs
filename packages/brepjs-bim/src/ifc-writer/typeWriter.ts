import * as WebIFC from 'web-ifc';
import type { IfcWriter } from './ifcWriter.js';
import type { IfcGuid } from '../identity/ifcGuid.js';

export type IfcTypeName =
  | 'IFCSIGNTYPE'
  | 'IFCMEMBERTYPE'
  | 'IFCPLATETYPE'
  | 'IFCROOFTYPE'
  | 'IFCRAMPTYPE'
  | 'IFCSTAIRTYPE'
  | 'IFCELEMENTASSEMBLYTYPE'
  | 'IFCCURTAINWALLTYPE'
  | 'IFCBUILDINGELEMENTPROXYTYPE'
  | 'IFCWALLTYPE'
  | 'IFCSLABTYPE'
  | 'IFCBEAMTYPE'
  | 'IFCCOLUMNTYPE'
  | 'IFCDOORTYPE'
  | 'IFCWINDOWTYPE'
  | 'IFCSPACETYPE'
  | 'IFCFOOTINGTYPE'
  | 'IFCPILETYPE'
  | 'IFCRAILINGTYPE'
  | 'IFCCOVERINGTYPE';

export interface TypeWriteResult {
  typeExpressId: number;
  relExpressId: number;
}

const TYPE_CONSTANT: Record<IfcTypeName, number> = {
  IFCSIGNTYPE: WebIFC.IFCSIGNTYPE,
  IFCMEMBERTYPE: WebIFC.IFCMEMBERTYPE,
  IFCPLATETYPE: WebIFC.IFCPLATETYPE,
  IFCROOFTYPE: WebIFC.IFCROOFTYPE,
  IFCRAMPTYPE: WebIFC.IFCRAMPTYPE,
  IFCSTAIRTYPE: WebIFC.IFCSTAIRTYPE,
  IFCELEMENTASSEMBLYTYPE: WebIFC.IFCELEMENTASSEMBLYTYPE,
  IFCCURTAINWALLTYPE: WebIFC.IFCCURTAINWALLTYPE,
  IFCBUILDINGELEMENTPROXYTYPE: WebIFC.IFCBUILDINGELEMENTPROXYTYPE,
  IFCWALLTYPE: WebIFC.IFCWALLTYPE,
  IFCSLABTYPE: WebIFC.IFCSLABTYPE,
  IFCBEAMTYPE: WebIFC.IFCBEAMTYPE,
  IFCCOLUMNTYPE: WebIFC.IFCCOLUMNTYPE,
  IFCDOORTYPE: WebIFC.IFCDOORTYPE,
  IFCWINDOWTYPE: WebIFC.IFCWINDOWTYPE,
  IFCSPACETYPE: WebIFC.IFCSPACETYPE,
  IFCFOOTINGTYPE: WebIFC.IFCFOOTINGTYPE,
  IFCPILETYPE: WebIFC.IFCPILETYPE,
  IFCRAILINGTYPE: WebIFC.IFCRAILINGTYPE,
  IFCCOVERINGTYPE: WebIFC.IFCCOVERINGTYPE,
};

function commonTypeFields(
  w: IfcWriter,
  guid: IfcGuid,
  ownerHistoryId: number,
  name: string
): Record<string, unknown> {
  return {
    GlobalId: w.mkType(WebIFC.IFCGLOBALLYUNIQUEID, guid),
    OwnerHistory: w.ref(ownerHistoryId),
    Name: w.mkType(WebIFC.IFCLABEL, name),
    Description: null,
    ApplicableOccurrence: null,
    HasPropertySets: null,
    RepresentationMaps: null,
    Tag: null,
  };
}

export function writeTypeObject(
  w: IfcWriter,
  typeName: IfcTypeName,
  guid: IfcGuid,
  ownerHistoryId: number,
  predefinedType: string,
  authored?: {
    readonly name: string;
    readonly objectType?: string;
    readonly propertyIds: readonly number[];
  }
): number {
  const id = w.nextId();
  // IfcTypeObject.NameRequired: every type object must carry a Name.
  const label = typeName
    .slice(3, -4)
    .replace('CURTAINWALL', 'CURTAIN WALL')
    .toLowerCase()
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  const base = {
    ...commonTypeFields(w, guid, ownerHistoryId, authored?.name ?? `${label} Type`),
    HasPropertySets: authored?.propertyIds.length
      ? authored.propertyIds.map((id) => w.ref(id))
      : null,
  };
  const elementType =
    authored?.objectType === undefined ? null : w.mkType(WebIFC.IFCLABEL, authored.objectType);

  // IfcDoorType carries door-specific required attributes and does not share the
  // ElementType/PredefinedType tail of the other IfcElementTypes.
  if (typeName === 'IFCDOORTYPE') {
    w.writeLine({
      expressID: id,
      type: WebIFC.IFCDOORTYPE,
      ...base,
      ElementType: elementType,
      PredefinedType: { type: 3, value: predefinedType },
      OperationType: { type: 3, value: 'NOTDEFINED' },
      ParameterTakesPrecedence: w.mkType(WebIFC.IFCBOOLEAN, false),
      UserDefinedOperationType: null,
    });
    return id;
  }

  // IfcSpaceType carries a trailing LongName attribute after the standard
  // ElementType/PredefinedType tail shared by the other building element types.
  if (typeName === 'IFCSPACETYPE') {
    w.writeLine({
      expressID: id,
      type: WebIFC.IFCSPACETYPE,
      ...base,
      ElementType: elementType,
      PredefinedType: { type: 3, value: predefinedType },
      LongName: null,
    });
    return id;
  }

  // IfcWindowType (IFC4; supersedes IFC2x3 IfcWindowStyle) carries window-specific
  // required attributes: PredefinedType (IfcWindowTypeEnum) + PartitioningType
  // (IfcWindowTypePartitioningEnum), not the IFC2x3 ConstructionType/OperationType/Sizeable.
  if (typeName === 'IFCWINDOWTYPE') {
    w.writeLine({
      expressID: id,
      type: WebIFC.IFCWINDOWTYPE,
      ...base,
      ElementType: elementType,
      PredefinedType: { type: 3, value: predefinedType },
      PartitioningType: { type: 3, value: 'NOTDEFINED' },
      ParameterTakesPrecedence: w.mkType(WebIFC.IFCBOOLEAN, false),
      UserDefinedPartitioningType: null,
    });
    return id;
  }

  w.writeLine({
    expressID: id,
    type: TYPE_CONSTANT[typeName],
    ...base,
    ElementType: elementType,
    PredefinedType: { type: 3, value: predefinedType },
  });
  return id;
}

/**
 * Writes one IfcXxxType plus an IfcRelDefinesByType that
 * links it to the given occurrence expressIDs. `typeGuid`/`relGuid` are the
 * deterministic GUIDs derived for the type object and its relationship.
 */
export function writeIfcType(
  w: IfcWriter,
  ownerHistoryId: number,
  typeName: IfcTypeName,
  typeGuid: IfcGuid,
  relGuid: IfcGuid,
  predefinedType: string,
  occurrenceExpressIds: readonly number[]
): TypeWriteResult {
  const typeExpressId = writeTypeObject(w, typeName, typeGuid, ownerHistoryId, predefinedType);
  const relExpressId = writeTypeMembership(
    w,
    ownerHistoryId,
    relGuid,
    typeExpressId,
    occurrenceExpressIds
  );
  return { typeExpressId, relExpressId };
}

export function writeTypeMembership(
  w: IfcWriter,
  ownerHistoryId: number,
  relGuid: IfcGuid,
  typeExpressId: number,
  occurrenceExpressIds: readonly number[]
): number {
  return w.writeLine({
    expressID: w.nextId(),
    type: WebIFC.IFCRELDEFINESBYTYPE,
    GlobalId: w.mkType(WebIFC.IFCGLOBALLYUNIQUEID, relGuid),
    OwnerHistory: w.ref(ownerHistoryId),
    Name: null,
    Description: null,
    RelatedObjects: occurrenceExpressIds.map((eid) => w.ref(eid)),
    RelatingType: w.ref(typeExpressId),
  });
}
