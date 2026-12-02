export { toIfc, toIfcValidated } from './serialize/toIfc.js';
export type { ValidatedIfcResult } from './serialize/toIfc.js';
export { setIfcWasmLocateFile } from './ifcRuntime.js';
export { fromIfc } from './import/fromIfc.js';
export { disposeImportedModel, effectiveImportedProperty } from './import/importedModel.js';
export type { FromIfcOptions } from './import/fromIfc.js';
export { SpfReader } from './import/spfReader.js';
export type { SpfReaderSettings } from './import/spfReader.js';
export { checkReferentialIntegrity } from './validation/referentialIntegrity.js';
export { checkSchema } from './validation/schemaCheck.js';
export { checkRoundTrip } from './validation/roundTrip.js';
export { checkGeometryValidity } from './validation/geometryValidity.js';
export { checkGherkinRules } from './validation/gherkinChecks.js';
export { issue, emptyReport, hasErrors, countBySeverity } from './validation/severity.js';
export {
  IFC_SCHEMAS,
  DEFAULT_IFC_SCHEMA,
  fileSchemaString,
  isIfcSchema,
  schemaSupports,
} from './ifc-writer/schemaVersion.js';
export { ifcError } from './errors/bimError.js';
export type {
  AssemblyPlaceIfc,
  ElementAssemblyPredefinedTypeIfc,
} from './ifc-writer/assemblyWriter.js';
export type { PathConnectionTypeIfc } from './ifc-writer/connectivityWriter.js';
export { importError } from './errors/bimError.js';
export type {
  ImportedModel,
  ImportedSchema,
  ImportedSchemaRelease,
  ImportedElement,
  ImportedElementCategory,
  ImportedGeometry,
  ImportedBodyCompleteness,
  ImportedBodyItem,
  ImportedPlacement,
  ImportedTypeDefinition,
  ImportedClassificationAssociation,
  ImportedClassificationReference,
  ImportedRelationship,
  ImportedStyleAssignment,
  GeometryFidelity,
  ImportedPset,
  ImportedUnit,
  ImportedPropertyValue,
  ImportedMaterial,
  ImportedMaterialLayer,
  ImportedClassification,
  ImportedSpatialNode,
} from './import/importedModel.js';
export type { BimModelMeta } from './ifc-writer/headerWriter.js';
export type {
  ValidationSeverity,
  ValidationIssue,
  ValidationReport,
  SeverityCounts,
} from './validation/severity.js';
export type { ModelGraph, IntegrityInput } from './validation/referentialIntegrity.js';
export type { RoundTripReport, EntityCounts } from './validation/roundTrip.js';
export type { IfcTypeName } from './ifc-writer/typeWriter.js';
export type { IfcSchema } from './ifc-writer/schemaVersion.js';
export type { OwnerHistoryAuthor, OwnerHistoryMeta } from './ifc-writer/ownerHistoryWriter.js';
export { toIfcLengthM } from './units/units.js';
