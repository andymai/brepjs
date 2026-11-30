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
  authored: {
    readonly name: string;
    readonly objectType?: string;
    readonly propertyIds: readonly number[];
  }
): number {
  const id = w.nextId();
  const base = {
    ...commonTypeFields(w, guid, ownerHistoryId, authored.name),
    HasPropertySets: authored.propertyIds.length
      ? authored.propertyIds.map((id) => w.ref(id))
      : null,
  };
  const elementType =
    authored.objectType === undefined ? null : w.mkType(WebIFC.IFCLABEL, authored.objectType);

  // IfcDoorType appends operation and parameter-precedence fields after PredefinedType.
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
