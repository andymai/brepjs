import * as WebIFC from 'web-ifc';
import { err, ok, type Result } from 'brepjs';
import { ifcError, type BimError } from '../errors/bimError.js';
import type { BimDocument } from '../model/bimDocument.js';
import type { BimModelMeta } from '../ifc-writer/headerWriter.js';
import type { IfcWriter } from '../ifc-writer/ifcWriter.js';
import type { IfcSchema } from '../ifc-writer/schemaVersion.js';
import { enumerationLabel, STATUS_ENUM_VALUES } from '../psets/psetTemplates.js';
import type { AnyBimElement } from '../types/bimTypes.js';
import { authoredRole, declaredRole, type BimTypeDefinition } from '../types/elementSemantics.js';

const classNames = {
  WALL: 'Wall',
  SLAB: 'Slab',
  ROOF: 'Roof',
  COLUMN: 'Column',
  BEAM: 'Beam',
  SPACE: 'Space',
  RAILING: 'Railing',
  COVERING: 'Covering',
  FOOTING: 'Footing',
  PILE: 'Pile',
  DOOR: 'Door',
  WINDOW: 'Window',
  MEMBER: 'Member',
  SIGN: 'Sign',
  PLATE: 'Plate',
  STAIR: 'Stair',
  RAMP: 'Ramp',
  PROXY: 'BuildingElementProxy',
  EARTHWORKS_FILL: 'EarthworksFill',
  CURTAIN_WALL: 'CurtainWall',
  ELEMENT_ASSEMBLY: 'ElementAssembly',
} as const satisfies Record<BimTypeDefinition['category'], string>;

function supportsRole(schema: IfcSchema, category: BimTypeDefinition['category'], role: string) {
  const release = schema === 'IFC4' ? WebIFC.IFC4 : WebIFC.IFC4X3;
  return validEnum(release, `Ifc${classNames[category]}TypeEnum`, role);
}

function specStatus(element: AnyBimElement): unknown {
  const spec: unknown = element.spec;
  return typeof spec === 'object' && spec !== null && 'status' in spec ? spec.status : undefined;
}

function validEnum(release: typeof WebIFC.IFC4 | typeof WebIFC.IFC4X3, name: string, role: string) {
  const enumType: unknown = Object.getOwnPropertyDescriptor(release, name)?.value;
  return (
    typeof enumType === 'function' &&
    /^[A-Z][A-Z0-9_]*$/.test(role) &&
    Object.hasOwn(enumType, role)
  );
}

export function checkExchangeSemantics(
  model: BimDocument,
  meta: BimModelMeta
): Result<void, BimError> {
  const schema = meta.ifcSchema ?? 'IFC4';
  if (
    meta.typePolicy !== undefined &&
    meta.typePolicy !== 'PRESERVE' &&
    meta.typePolicy !== 'REQUIRE_EXPLICIT'
  )
    return err(ifcError('IFC_UNSUPPORTED_TYPE_POLICY', 'Unsupported IFC type policy'));
  if (meta.requireStableKeys !== undefined && typeof meta.requireStableKeys !== 'boolean')
    return err(ifcError('IFC_INVALID_IDENTITY_POLICY', 'requireStableKeys must be a boolean'));
  const types = new Map(model.getTypeDefinitions().map((type) => [type.definitionKey, type]));
  for (const type of types.values()) {
    if (type.category === 'EARTHWORKS_FILL' || (type.category === 'SIGN' && schema === 'IFC4')) {
      return err(
        ifcError(
          'IFC_UNSUPPORTED_TYPE',
          `Cannot encode ${type.category} type in ${schema}`,
          undefined,
          { definitionKey: type.definitionKey }
        )
      );
    }
    if (type.role && !supportsRole(schema, type.category, type.role))
      return err(
        ifcError(
          'IFC_UNSUPPORTED_ROLE',
          `Invalid ${type.category} type role in ${schema}: ${type.role}`
        )
      );
    if (type.role === 'USERDEFINED' && !type.objectType)
      return err(
        ifcError('IFC_ROLE_LABEL_REQUIRED', 'A USERDEFINED type requires an ElementType label')
      );
  }
  for (const element of model.getAllElements()) {
    if (element.category === 'BRIDGE' || element.category === 'BRIDGE_PART') {
      const spec = element.spec;
      const role = spec.predefinedType;
      const roleEnum =
        element.category === 'BRIDGE' ? 'IfcBridgeTypeEnum' : 'IfcBridgePartTypeEnum';
      if (
        (role && !validEnum(WebIFC.IFC4X3, roleEnum, role)) ||
        (spec.compositionType &&
          !validEnum(WebIFC.IFC4X3, 'IfcElementCompositionEnum', spec.compositionType)) ||
        ('usageType' in spec && !validEnum(WebIFC.IFC4X3, 'IfcFacilityUsageEnum', spec.usageType))
      )
        return err(
          ifcError(
            'IFC_UNSUPPORTED_ROLE',
            'Unsupported Bridge or Bridge Part enumeration',
            undefined,
            { record: element.localId }
          )
        );
      if (role === 'USERDEFINED')
        return err(
          ifcError(
            'IFC_ROLE_LABEL_REQUIRED',
            'A USERDEFINED Bridge or Bridge Part requires an ObjectType label',
            undefined,
            { record: element.localId }
          )
        );
    }
    if (
      element.category === 'PILE' &&
      element.spec?.constructionType &&
      !validEnum(
        schema === 'IFC4' ? WebIFC.IFC4 : WebIFC.IFC4X3,
        'IfcPileConstructionEnum',
        element.spec.constructionType
      )
    )
      return err(
        ifcError('IFC_UNSUPPORTED_ROLE', 'Invalid pile construction type', undefined, {
          record: element.localId,
        })
      );
    const status = specStatus(element);
    if (typeof status === 'string' && enumerationLabel(STATUS_ENUM_VALUES, status) === undefined)
      return err(
        ifcError(
          'IFC_INVALID_PROPERTY_VALUE',
          `Status '${status}' is not a Pset Status enumeration value`,
          undefined,
          {
            record: element.localId,
            property: 'Status',
            value: status,
            allowed: STATUS_ENUM_VALUES,
          }
        )
      );
    if (meta.requireStableKeys && element.category === 'OPENING' && !element.stableKey)
      return err(
        ifcError('IFC_STABLE_KEY_REQUIRED', 'Delivery requires a stable Opening slot', undefined, {
          record: element.localId,
        })
      );
    if (
      element.representation !== 'BODY' &&
      element.category !== 'CURTAIN_WALL' &&
      element.category !== 'ELEMENT_ASSEMBLY'
    )
      continue;
    const type = element.definitionKey === undefined ? undefined : types.get(element.definitionKey);
    if (meta.typePolicy === 'REQUIRE_EXPLICIT' && !type)
      return err(
        ifcError('IFC_TYPE_REQUIRED', 'Delivery requires an authored type', undefined, {
          record: element.localId,
        })
      );
    if (meta.requireStableKeys && !element.stableKey)
      return err(
        ifcError(
          'IFC_STABLE_KEY_REQUIRED',
          'Delivery requires a stable occurrence key',
          undefined,
          { record: element.localId }
        )
      );
    const role = declaredRole(element);
    if (role && !supportsRole(schema, element.category, role))
      return err(
        ifcError(
          'IFC_UNSUPPORTED_ROLE',
          `Invalid ${element.category} role in ${schema}: ${role}`,
          undefined,
          { record: element.localId }
        )
      );
    if (type && role && type.role !== role)
      return err(
        ifcError(
          'IFC_TYPE_ROLE_CONFLICT',
          'Occurrence and assigned type disagree on role',
          undefined,
          { record: element.localId, definitionKey: type.definitionKey }
        )
      );
    if (!type && role === 'USERDEFINED' && !element.metadata?.objectType)
      return err(
        ifcError(
          'IFC_ROLE_LABEL_REQUIRED',
          'A USERDEFINED occurrence requires ObjectType',
          undefined,
          { record: element.localId }
        )
      );
    if (element.metadata?.tag !== undefined && element.category === 'SPACE')
      return err(
        ifcError('IFC_UNSUPPORTED_METADATA', 'IfcSpace has no Tag attribute', undefined, {
          record: element.localId,
        })
      );
  }
  return meta.requireStableKeys ? model.checkStableIdentityScope() : ok(undefined);
}

/** Schema fields shared by physical product handlers. A type owns its assigned role. */
export function occurrenceFields(w: IfcWriter, element: AnyBimElement) {
  const metadata = element.metadata;
  const role = authoredRole(element);
  return {
    ...(metadata?.name === undefined ? {} : { Name: w.mkType(WebIFC.IFCLABEL, metadata.name) }),
    ...(metadata?.description === undefined
      ? {}
      : { Description: w.mkType(WebIFC.IFCTEXT, metadata.description) }),
    ...(metadata?.objectType === undefined
      ? {}
      : { ObjectType: w.mkType(WebIFC.IFCLABEL, metadata.objectType) }),
    ...(metadata?.tag === undefined ? {} : { Tag: w.mkType(WebIFC.IFCIDENTIFIER, metadata.tag) }),
    PredefinedType:
      element.definitionKey === undefined && role !== undefined ? { type: 3, value: role } : null,
  };
}
