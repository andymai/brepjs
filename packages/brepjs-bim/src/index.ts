export type { FrameSpace, DocumentFrame } from './model/documentFrames.js';
export type { ProjectSpec, ProjectCrs } from './specs/spatialSpec.js';
export type { SurfaceStyleSpec } from './specs/styleSpec.js';
export { BimDocument } from './model/bimDocument.js';
export {
  type AuthoredBodyInput,
  type BodyCommitReceipt,
  type ElementIdentityOptions,
  type OpeningIdentityOptions,
} from './model/bimDocument.js';
export type { BimTreeNode, BimTreeSummary } from './model/treeSummary.js';
export {
  bodySolids,
  validateBody,
  copyBody,
  transformBody,
  bodyBounds,
  measureBodyMaterial,
  disposeBody,
} from './types/body.js';
export type {
  NonEmpty,
  Body,
  BodyError,
  BodyOperation,
  BodyBounds,
  BodySpace,
  CleanupReport,
  GeometryCleanupDiagnostic,
} from './types/body.js';
export type { PlacementDefinition } from './types/placementDefinition.js';
export type { FrameInput, RigidFrame, Mat4x4 } from './placementFrame.js';
export {
  frameFromPlacement,
  frameFromMatrix,
  decomposeFrame,
  frameMul,
  frameInverse,
  translationFrame,
  rotationFrame,
  IDENTITY_FRAME,
} from './placementFrame.js';
export { newIfcGuid, isValidIfcGuid } from './identity/ifcGuid.js';
export { deriveIfcGuid, deriveIfcGuidSync } from './identity/guidDerivation.js';
export { DEFAULT_UNITS, toLengthMm } from './units/units.js';
export { specError, geometryError, fromBrepError } from './errors/bimError.js';
export type {
  BimCategory,
  BimElement,
  AnyBimElement,
  OpeningSpec,
  WallOpeningSpec,
  SlabOpeningSpec,
} from './types/bimTypes.js';
export { isWallOpening, isSlabOpening } from './types/bimTypes.js';
export type {
  BimRelationship,
  AssociatesMaterialRel,
  AssociatesClassificationRel,
  VoidsRel,
  FillsOpeningRel,
  SpaceBoundaryRel,
  NestsRel,
  ConnectsElementsRel,
  ConnectsPathElementsRel,
  CoversElementRel,
  AssignsToGroupRel,
} from './types/relationships.js';
export type { MaterialLayer } from './types/materialTypes.js';
export type {
  ClassificationRef,
  ClassificationReferenceNode,
} from './types/classificationTypes.js';
export type {
  BimPropertySets,
  ElementMetadata,
  OccurrenceSemantics,
  BimTypeSpec,
  BimTypeDefinition,
} from './types/elementSemantics.js';
export type { BimError, BimErrorKind } from './errors/bimError.js';
export type { IfcGuid } from './identity/ifcGuid.js';
export type { RecordRef } from './identity/recordRef.js';
export type { UnitSystem, LengthUnit } from './units/units.js';
