export { BimAuthoring, authoring } from './model/authoring.js';
export { parseWallSpec } from './specs/wallSpec.js';
export { parseSlabSpec } from './specs/slabSpec.js';
export { parseBeamSpec } from './specs/beamSpec.js';
export { parseColumnSpec } from './specs/columnSpec.js';
export { parseProfile, isExtendedProfile } from './specs/profile.js';
export { extendedProfileToFace, extendedProfileArea } from './specs/profilesExtended.js';
export { parseSpaceSpec } from './specs/spaceSpec.js';
export { parseRoofSpec } from './specs/roofSpec.js';
export { parseCurtainWallSpec } from './specs/curtainWallSpec.js';
export { parseFootingSpec, parsePileSpec } from './specs/foundationSpec.js';
export { parseStairSpec, parseStairFlightSpec } from './specs/stairSpec.js';
export { parseRampSpec, parseRampFlightSpec } from './specs/rampSpec.js';
export { parseRailingSpec } from './specs/railingSpec.js';
export { parseCoveringSpec } from './specs/coveringSpec.js';
export { parseElementAssemblySpec } from './specs/assemblySpec.js';
export { parseZoneSpec, parseSystemSpec } from './specs/groupSpec.js';
export { parseSurfaceStyleSpec } from './specs/styleSpec.js';
export { parseDoorSpec, parseWindowSpec, parseSlabOpeningInput } from './specs/openingSpec.js';
export { parseBridgeSpec, parseBridgePartSpec } from './specs/infrastructureSpec.js';
export {
  PSET_TEMPLATES,
  PSET_PROPERTY_TYPE_TABLE,
  measureTypeFor,
  templateFor,
} from './psets/psetTemplates.js';
export type { WallSpec } from './specs/wallSpec.js';
export type { SlabSpec, SlabPredefinedType } from './specs/slabSpec.js';
export type { BeamSpec, BeamPredefinedType } from './specs/beamSpec.js';
export type { ColumnSpec, ColumnPredefinedType } from './specs/columnSpec.js';
export type {
  Profile,
  CoreProfile,
  RectangularProfile,
  CircularProfile,
  IShapeProfile,
} from './specs/profile.js';
export type {
  ExtendedProfile,
  LShapeProfile,
  TShapeProfile,
  UShapeProfile,
  ZShapeProfile,
  CShapeProfile,
  AsymmetricIShapeProfile,
  EllipseProfile,
  TrapeziumProfile,
  RectangleHollowProfile,
  CircleHollowProfile,
  ArbitraryClosedProfile,
  ArbitraryProfileWithVoids,
} from './specs/profilesExtended.js';
export type { SpaceSpec, SpacePredefinedType } from './specs/spaceSpec.js';
export type { RoofSpec, RoofPredefinedType } from './specs/roofSpec.js';
export type { CurtainWallSpec, CurtainWallPredefinedType } from './specs/curtainWallSpec.js';
export type { CurtainWallGrid, CurtainWallComponent } from './elementFns/curtainWallFns.js';
export type {
  FootingSpec,
  PileSpec,
  FootingPredefinedType,
  PilePredefinedType,
  PileConstructionType,
} from './specs/foundationSpec.js';
export type { StairSpec, StairFlightSpec, StairPredefinedType } from './specs/stairSpec.js';
export type {
  RampSpec,
  RampFlightSpec,
  RampPredefinedType,
  RampFlightPredefinedType,
} from './specs/rampSpec.js';
export type { RailingSpec, RailingPredefinedType } from './specs/railingSpec.js';
export type { CoveringSpec, CoveringPredefinedType } from './specs/coveringSpec.js';
export type {
  ElementAssemblySpec,
  AssemblyPredefinedType,
  AssemblyPlace,
} from './specs/assemblySpec.js';
export type { ZoneSpec, SystemSpec } from './specs/groupSpec.js';
export type { DoorSpec, WindowSpec, SlabOpeningInput } from './specs/openingSpec.js';
export type { ProxySpec } from './specs/proxySpec.js';
export type {
  BridgeSpec,
  BridgePartSpec,
  CivilSpatialSpec,
  BridgePredefinedType,
  BridgePartPredefinedType,
  EarthworksFillSpec,
  EarthworksFillPredefinedType,
  FacilityUsageType,
} from './specs/infrastructureSpec.js';
export type {
  IfcElementCompositionType,
  SpatialPlacementSpec,
  SiteSpec,
  BuildingSpec,
  StoreySpec,
} from './specs/spatialSpec.js';
export type {
  MaterialLayerSetSpec,
  MaterialProfileSpec,
  MaterialSpec,
} from './ifc-writer/materialWriter.js';
export type {
  PsetCategory,
  PsetMeasureType,
  PsetTemplate,
  PsetPropertyTemplate,
} from './psets/psetTemplates.js';
