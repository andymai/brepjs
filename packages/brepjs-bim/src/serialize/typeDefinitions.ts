import { deriveIfcGuidSync } from '../identity/guidDerivation.js';
import type { RecordRef } from '../identity/recordRef.js';
import type { BimDocument } from '../model/bimDocument.js';
import type { ClassificationAssignment } from '../ifc-writer/classificationWriter.js';
import type { BimTypeDefinition } from '../types/elementSemantics.js';
import type { IfcWriter } from '../ifc-writer/ifcWriter.js';
import { writeCustomPropertySets, writeCustomPsets } from '../ifc-writer/psetWriter.js';
import {
  writeTypeObject,
  writeTypeMembership,
  type IfcTypeName,
} from '../ifc-writer/typeWriter.js';

const typeNames = {
  WALL: 'IFCWALLTYPE',
  SIGN: 'IFCSIGNTYPE',
  MEMBER: 'IFCMEMBERTYPE',
  PLATE: 'IFCPLATETYPE',
  SLAB: 'IFCSLABTYPE',
  ROOF: 'IFCROOFTYPE',
  COLUMN: 'IFCCOLUMNTYPE',
  BEAM: 'IFCBEAMTYPE',
  SPACE: 'IFCSPACETYPE',
  FOOTING: 'IFCFOOTINGTYPE',
  PILE: 'IFCPILETYPE',
  DOOR: 'IFCDOORTYPE',
  WINDOW: 'IFCWINDOWTYPE',
  COVERING: 'IFCCOVERINGTYPE',
  RAILING: 'IFCRAILINGTYPE',
  STAIR: 'IFCSTAIRTYPE',
  RAMP: 'IFCRAMPTYPE',
  CURTAIN_WALL: 'IFCCURTAINWALLTYPE',
  ELEMENT_ASSEMBLY: 'IFCELEMENTASSEMBLYTYPE',
  PROXY: 'IFCBUILDINGELEMENTPROXYTYPE',
  EARTHWORKS_FILL: null,
} as const satisfies Record<BimTypeDefinition['category'], IfcTypeName | null>;

/** Write even unassigned definitions. Empty IFC membership relations are illegal. */
export function writeTypeDefinitions(
  w: IfcWriter,
  ownerHistoryId: number,
  model: BimDocument,
  ids: ReadonlyMap<RecordRef, number>,
  classifications: ClassificationAssignment[]
) {
  const members = new Map<string, number[]>();
  for (const element of model.getAllElements()) {
    const id = ids.get(element.localId);
    if (id === undefined) continue;
    const recipe =
      element.spec && 'customProperties' in element.spec
        ? element.spec.customProperties
        : undefined;
    if (recipe || element.properties) {
      const properties = { ...recipe };
      for (const [set, values] of Object.entries(element.properties ?? {})) {
        properties[set] = { ...properties[set], ...values };
      }
      writeCustomPsets(w, ownerHistoryId, id, properties);
    }
    if (element.definitionKey === undefined) continue;
    const list = members.get(element.definitionKey) ?? [];
    list.push(id);
    members.set(element.definitionKey, list);
  }
  for (const type of model.getTypeDefinitions()) {
    const name = typeNames[type.category];
    if (name === null) throw new Error('Unsupported type passed exchange preflight');
    const propertyIds = writeCustomPropertySets(w, ownerHistoryId, type.properties ?? {});
    const typeId = writeTypeObject(w, name, type.guid, ownerHistoryId, type.role ?? 'NOTDEFINED', {
      ...type,
      propertyIds,
    });
    const targets = members.get(type.definitionKey);
    if (targets)
      writeTypeMembership(
        w,
        ownerHistoryId,
        deriveIfcGuidSync(`rel-type:${type.guid}`),
        typeId,
        targets
      );
    for (const ref of type.classifications ?? []) classifications.push({ ref, targets: [typeId] });
  }
}
