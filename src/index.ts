/**
 * brepjs — Public API
 */

// ── Layer 0: kernel / utils ──

export {
  init,
  initFromOC,
  initFromManifold,
  prewarm,
  getKernel,
  registerKernel,
  withKernel,
  getKernelCapabilities,
  withQuality,
  registerKernelTier,
  getKernelTier,
  withTier,
  BrepkitAdapter,
  OcctWasmAdapter,
} from './kernel/index.js';
export { currentQuality } from './kernel/quality.js';
export type { QualityLevel } from './kernel/quality.js';
export { EXACT_BREP_CAPABILITIES, DEFAULT_CAPABILITIES } from './kernel/capabilities.js';
export type { KernelCapabilities, TessellationModel } from './kernel/capabilities.js';
export type {
  KernelAdapter,
  BrepkitHandle,
  OcctWasmHandle,
  OcctWasmModule,
  OcctKernelWasm,
  SurfaceType as KernelSurfaceType,
  ShapeOrientation,
  ShapeType,
  // Kernel sub-interfaces (ADR-0007)
  KernelBooleanOps,
  KernelBuilderOps,
  KernelCore,
  KernelCurveOps,
  KernelEvolutionOps,
  KernelIOOps,
  KernelMeasureOps,
  KernelMeshOps,
  KernelModifierOps,
  ChamferDistAngleEdge,
  KernelPrimitiveOps,
  KernelRepairOps,
  KernelSurfaceOps,
  KernelSweepOps,
  KernelTopologyOps,
  KernelTransformOps,
} from './kernel/index.js';
export { supportsProjection, supportsConstraintSketch } from './kernel/index.js';
export type { ProjectionCapability, ConstraintSketchCapability } from './kernel/index.js';
export { getPerformanceStats, resetPerformanceStats } from './kernel/index.js';
export type { PerformanceStats } from './kernel/perfStats.js';

// ── Result type ──

export {
  ok,
  err,
  OK,
  isOk,
  isErr,
  map,
  mapBoth,
  mapErr,
  andThen,
  flatMap,
  flatten,
  unwrap,
  unwrapOr,
  unwrapOrElse,
  unwrapErr,
  match,
  collect,
  or,
  orElse,
  zip as zipResults,
  all,
  tap,
  tapErr,
  fromNullable,
  tryCatch,
  tryCatchAsync,
  pipeline,
  type Result,
  type Ok,
  type Err,
  type Unit,
  type ResultPipeline,
} from './core/result.js';

export { kernelCall, kernelCallRaw, kernelCallScoped } from './core/kernelCall.js';
export { GeometryCleanupError } from './core/cleanupError.js';

export {
  type BrepError,
  type BrepErrorKind,
  BrepErrorCode,
  kernelError,
  validationError,
  typeCastError,
  sketcherStateError,
  moduleInitError,
  computationError,
  ioError,
  queryError,
  unsupportedError,
  bug,
  BrepBugError,
} from './core/errors.js';

// ── Layer 1: core ──

export { DEG2RAD, RAD2DEG, HASH_CODE_MAX } from './core/constants.js';

export {
  defineParams,
  resolveParams,
  isParams,
  type Params,
  type ParamDef,
  type ParamDefs,
  type ParamValue,
  type ParamValues,
  type NumberParamDef,
  type BooleanParamDef,
  type StringParamDef,
  type ChoiceParamDef,
} from './core/paramFns.js';

export { type Deletable } from './core/disposal.js';

export { makePlane } from './core/planeOps.js';

export type { CurveType } from './core/typeDiscriminants.js';

// ── Layer 2: topology (via barrel) ──

export {
  // cast.ts
  cast,
  downcast,
  shapeType,
  iterTopo,
  asTopo,
  isCompSolid,
  deserializeShape,
  type TopoEntity,
  type GenericTopo,
  // shapeBooleans.ts
  applyGlue,
  // shapeModifiers.ts
  isNumber,
  isChamferRadius,
  isFilletRadius,
  type ChamferRadius,
  type RadiusOptions,
} from './topology/index.js';

// ── Layer 2: operations ──

export { type AssemblyExporter, createAssembly } from './operations/exporters.js';

// ── Layer 2: 2d ──

export { type Point2D, type BoundingBox2d, type Curve2D } from './2d/lib/index.js';

export type { default as Blueprint } from './2d/blueprints/blueprint.js';
export type { default as CompoundBlueprint } from './2d/blueprints/compoundBlueprint.js';
export type { default as Blueprints } from './2d/blueprints/blueprints.js';
export { organiseBlueprints } from './2d/blueprints/lib.js';
export { polysidesBlueprint, roundedRectangleBlueprint } from './2d/blueprints/cannedBlueprints.js';
export {
  fuseBlueprints,
  cutBlueprints,
  intersectBlueprints,
} from './2d/blueprints/booleanOperations.js';
export { fuse2D, cut2D, intersect2D, type Shape2D } from './2d/blueprints/boolean2D.js';
export type { ScaleMode } from './2d/curves.js';

// ── Layer 2: 2d (functional) ──

export {
  reverseCurve,
  curve2dBoundingBox,
  curve2dFirstPoint,
  curve2dLastPoint,
  curve2dSplitAt,
  curve2dParameter,
  curve2dTangentAt,
  curve2dIsOnCurve,
  curve2dDistanceFrom,
} from './2d/lib/curve2dFns.js';

export {
  createBlueprint,
  createCompoundBlueprint,
  // Utilities - clean 2D aliases
  getBounds2D,
  getOrientation2D,
  isInside2D,
  toSVGPathD,
  // Transforms - clean 2D aliases
  translate2D,
  rotate2D,
  scale2D,
  mirror2D,
  stretch2D,
  // Sketching - clean 2D aliases
  sketchOnPlane2D,
  sketchOnFace2D,
} from './2d/blueprints/blueprintFns.js';

// ── Layer 2: query ──

export { getSingleFace, type SingleFace } from './query/helpers.js';

// ── Layer 2: io ──

export { exportOBJ } from './io/objExportFns.js';

export {
  exportGltf,
  exportGlb,
  type GltfMaterial,
  type GltfExportOptions,
  type GltfFace,
  type MaterialFn,
} from './io/gltfExportFns.js';
export {
  exportDXF,
  blueprintToDXF,
  type DXFEntity,
  type DXFExportOptions,
} from './io/dxfExportFns.js';

export {
  exportThreeMF,
  type ThreeMFExportOptions,
  type ThreeMFMaterial,
} from './io/threemfExportFns.js';

export { importSVGPathD, importSVG, type SVGImportOptions } from './io/svgImportFns.js';
export { importSVGDrawings } from './sketching/svgDrawingFns.js';

export {
  exportSTEPConfigured,
  type StepExportOptions,
  type StepExportPart,
} from './io/stepConfigFns.js';

// ── Layer 2: voxel (ADR-0013) ──

export {
  initVoxel,
  registerVoxel,
  getVoxel,
  getActiveVoxelId,
  windingNumbers,
  pointsInside,
  repairMesh,
  offsetMesh,
  shellMesh,
  voxelBoolean,
  offsetShape,
  shellShape,
  voxelBooleanShapes,
  voxelField,
  voxelBooleanField,
  fieldBoolean,
  fieldOffset,
  fieldShell,
  fieldReinit,
  fieldContour,
  voxelFieldFromShape,
  voxelBooleanFieldShapes,
  shapeToMeshInput,
} from './voxel/index.js';
export type {
  VoxelEngine,
  VoxelMeshInput,
  VoxelRepairResult,
  RepairOptions,
  VoxelOpOptions,
  VoxelFieldHandle,
  VoxelFieldOptions,
  VoxelBooleanOp,
} from './voxel/index.js';

// ── Layer 2: implicit (ADR-0013, field-first SDF) ──

export {
  sphere as sdfSphere,
  box as sdfBox,
  roundedBox as sdfRoundedBox,
  cylinder as sdfCylinder,
  cone as sdfCone,
  capsule as sdfCapsule,
  torus as sdfTorus,
  plane as sdfPlane,
  sweep as sdfSweep,
  fieldConst as sdfFieldConst,
  fieldAxialRamp as sdfFieldAxialRamp,
  fieldRadialRamp as sdfFieldRadialRamp,
  fieldFromSdf as sdfFieldFromSdf,
  fieldClamp as sdfFieldClamp,
  lattice as sdfLattice,
  strutLattice as sdfStrutLattice,
} from './implicit/index.js';
export type {
  SdfHandle,
  SdfBounds,
  SdfSweepOptions,
  ScalarFieldHandle,
  LatticeKind as SdfLatticeKind,
} from './implicit/index.js';

// ── Layer 3: lattice (ADR-0013) ──

export { latticeInfill, latticeInfillShape, tpmsLattice } from './lattice/index.js';
export type { LatticeType, LatticeOptions, LatticeBounds } from './lattice/index.js';

// ── Layer 3: sketching ──

export { default as Sketcher } from './sketching/sketcher.js';
export { default as FaceSketcher } from './sketching/faceSketcher.js';
export { BaseSketcher2d } from './2d/blueprints/baseSketcher2d.js';
export { BlueprintSketcher } from './2d/blueprints/blueprintSketcher.js';
export type { GenericSketcher, SplineOptions } from './2d/blueprints/genericSketcher.js';
export type { SketchInterface } from './sketching/sketch.js';

export { default as Sketch } from './sketching/sketch.js';
export { default as CompoundSketch } from './sketching/compoundSketch.js';
export { default as Sketches } from './sketching/sketches.js';

export {
  sketchCircle,
  sketchRectangle,
  sketchRoundedRectangle,
  sketchPolysides,
  sketchEllipse,
  polysideInnerRadius,
  sketchFaceOffset,
  sketchParametricFunction,
  sketchHelix,
} from './sketching/cannedSketches.js';

export { makeBaseBox } from './sketching/shortcuts.js';

export type { Drawing } from './sketching/drawing.js';
export { deserializeDrawing } from './sketching/drawing.js';
export {
  blueprintToContour,
  type BlueprintContourOptions,
} from './sketching/blueprintContourFns.js';
export type { DrawingPen } from './sketching/drawingPen.js';
export { draw } from './sketching/drawingPen.js';
export {
  drawRoundedRectangle,
  drawRectangle,
  drawSingleCircle,
  drawSingleEllipse,
  drawCircle,
  drawEllipse,
  drawPolysides,
  drawText,
  drawPointsInterpolation,
  drawParametricFunction,
} from './sketching/drawingFactories.js';

export { drawProjection, drawFaceOutline } from './sketching/draw3d.js';

export type { DrawingInterface, SketchData } from './2d/blueprints/lib.js';

// ── Layer 3: sketching (functional) ──

export {
  sketchExtrude,
  sketchRevolve,
  sketchLoft,
  sketchSweep,
  sketchFace,
  sketchWires,
  compoundSketchExtrude,
  compoundSketchRevolve,
  compoundSketchFace,
  compoundSketchLoft,
} from './sketching/sketchFns.js';

export {
  drawingToSketchOnPlane,
  drawingFuse,
  drawingCut,
  drawingIntersect,
  drawingFillet,
  drawingChamfer,
  translateDrawing,
  rotateDrawing,
  scaleDrawing,
  mirrorDrawing,
} from './sketching/drawFns.js';

// ── Layer 3: text ──

export { loadFont, getFont, setFallbackFont } from './text/fontRegistry.js';
export { textBlueprints } from './text/textBlueprints.js';
export { sketchText } from './text/sketchText.js';
export {
  textMetrics,
  fontMetrics,
  type TextMetricsResult,
  type FontMetricsResult,
} from './text/textMetrics.js';

// ── Layer 3: projection ──

export {
  isProjectionPlane,
  type ProjectionPlane,
  type CubeFace,
} from './projection/projectionPlanes.js';

// eslint-disable-next-line @typescript-eslint/no-deprecated -- a public name until the next major release
export { makeProjectedEdges } from './projection/makeProjectedEdges.js';

// ═══════════════════════════════════════════════════════════════════════════
// FUNCTIONAL API — Vec3 tuples, branded types, standalone functions
// ═══════════════════════════════════════════════════════════════════════════

// ── Core types ──

export type {
  Vec3,
  Vec2,
  PointInput,
  Direction as DirectionInput,
  Matrix4x4,
  MatrixTransform,
  MatrixInput,
} from './core/types.js';

export { toVec3, toVec2, resolveDirection } from './core/types.js';

export {
  vecAdd,
  vecSub,
  vecScale,
  vecNegate,
  vecDot,
  vecCross,
  vecLength,
  vecLengthSq,
  vecDistance,
  vecNormalize,
  vecEquals,
  vecIsZero,
  vecAngle,
  vecProjectToPlane,
  vecRotate,
  vecRepr,
} from './core/vecOps.js';

export {
  toKernelVec,
  fromKernelVec,
  fromKernelPnt,
  fromKernelDir,
  withKernelVec,
  withKernelPnt,
  withKernelDir,
} from './core/kernelBoundary.js';

// ── Branded shape types ──

export type {
  Dimension,
  ShapeKind,
  Vertex,
  Edge,
  Wire,
  Face,
  Shell,
  Solid,
  CompSolid,
  Compound,
  AnyShape,
  Shape1D,
  Shape3D,
  UnknownDimShape,
  // Curve adaptor
  CurveLike,
  // Topological validity types (ADR-0005)
  ClosedWire,
  OrientedFace,
  ManifoldShell,
  ValidSolid,
  PlanarFace,
  PlanarWire,
} from './core/shapeTypes.js';

export {
  castShape,
  castResultShape,
  castShape3D,
  getShapeKind,
  createVertex,
  createEdge,
  createWire,
  createFace,
  createShell,
  createSolid,
  createCompound,
  isVertex,
  isEdge,
  isWire,
  isFace,
  isShell,
  isSolid,
  isCompound,
  isShape3D,
  isShape1D,
  is3D,
  is2D,
  as3D,
  as2D,
  // Topological validity guards & smart constructors (ADR-0005)
  isClosedWire,
  isOrientedFace,
  isManifoldShell,
  isValidSolid,
  isPlanarFace,
  isPlanarWire,
  closedWire,
  orientedFace,
  manifoldShell,
  validSolid,
  planarFace,
  planarWire,
} from './core/shapeTypes.js';

export type { DimensionError, RequireDimension, SameDimension } from './core/dimensionTypes.js';

// ── Disposal / resource management ──

export type { ShapeHandle, KernelHandle, DisposalStats } from './core/disposal.js';
export type { Curve2DHandle } from './core/curve2dHandle.js';

export {
  createHandle,
  createKernelHandle,
  DisposalScope,
  withScope,
  withScopeResult,
  withScopeResultAsync,
  isLive,
  getDisposalStats,
  resetDisposalStats,
} from './core/disposal.js';

// ── Plane types ──

export type { Plane, PlaneName, PlaneInput } from './core/planeTypes.js';

export {
  createPlane,
  createNamedPlane,
  resolvePlane,
  translatePlane,
  pivotPlane,
} from './core/planeOps.js';

// ── Shape functions (topology) ──

export {
  getHashCode,
  isSameShape,
  isEqualShape,
  getEdges,
  getFaces,
  getWires,
  getVertices,
  getSolids,
  getShells,
  getCompSolids,
  iterEdges,
  iterFaces,
  iterWires,
  iterVertices,
  iterSolids,
  iterShells,
  iterCompSolids,
  getBounds,
  vertexPosition,
  invalidateShapeCache,
  setShapeOrigin,
  getFaceOrigins,
  resize,
  type Bounds3D,
  type ShapeDescription,
} from './topology/shapeFns.js';

export {
  tagFaces,
  findFacesByTag,
  getFaceTags,
  setTagMetadata,
  getTagMetadata,
} from './topology/metadata/faceTagFns.js';

export {
  colorFaces,
  colorShape,
  getFaceColor,
  getShapeColor,
} from './topology/metadata/colorFns.js';
export type { Color, ColorInput } from './topology/metadata/colorFns.js';

export { chamferDistAngle as chamferDistAngleShape } from './topology/chamferAngleFns.js';

export {
  facesOfEdge,
  edgesOfFace,
  wiresOfFace,
  verticesOfEdge,
  verticesOfFace,
  facesOfVertex,
  adjacentFaces,
  sharedEdges,
} from './topology/adjacencyFns.js';

export {
  getCurveType,
  curveStartPoint,
  curveEndPoint,
  curvePointAt,
  curveTangentAt,
  curveAxis,
  curveLength,
  curveIsClosed,
  curveIsPeriodic,
  curvePeriod,
  getOrientation,
  flipOrientation,
  offsetWire2D,
  interpolateCurve,
  approximateCurve,
  type InterpolateCurveOptions,
  type ApproximateCurveOptions,
} from './topology/curveFns.js';

export { getNurbsCurveData, getNurbsSurfaceData } from './topology/nurbsFns.js';
export type { NurbsCurveData, NurbsSurfaceData } from '@/kernel/types.js';

export {
  getSurfaceType,
  faceGeomType,
  faceOrientation,
  flipFaceOrientation,
  uvBounds,
  pointOnSurface,
  uvCoordinates,
  normalAt,
  faceCenter,
  faceAxis,
  classifyPointOnFace,
  outerWire,
  innerWires,
  removeHolesFromFace,
  projectPointOnFace,
  type SurfaceType,
  type UVBounds,
  type PointProjectionResult,
} from './topology/faceFns.js';

// ── Meshing and export ──

export {
  exportSTEP,
  exportSTL,
  exportIGES,
  meshMultiLOD,
  meshLODs,
  meshLODsProgressive,
  type ShapeMesh,
  type EdgeMesh,
  type MeshOptions,
  type MultiLODMesh,
  type LODMesh,
  type MeshLODsOptions,
  type MeshLODsProgressiveOptions,
  type MeshLevelFn,
} from './topology/meshFns.js';

export { clearMeshCache, createMeshCache, type MeshCacheContext } from './topology/meshCache.js';

// ── Three.js integration ──

export {
  toBufferGeometryData,
  toLineGeometryData,
  toGroupedBufferGeometryData,
  type BufferGeometryData,
  type LineGeometryData,
  type GroupedBufferGeometryData,
  type BufferGeometryGroup,
  toLODGeometryData,
  type LODGeometryData,
  toLODGeometryLevels,
  type LODGeometryLevel,
} from './topology/threeHelpers.js';

// ── Boolean operations (functional) ──

export {
  booleanPipeline,
  type BooleanOptions,
  type BooleanPipelineStep,
} from './topology/booleanFns.js';
export {
  fuseAllBisect,
  cutAllBisect,
  type BatchBisectResult,
  type BatchBisectTelemetry,
} from './topology/booleanBatchFns.js';
export { type PipelineOp } from './topology/booleanFns.js';
export { checkBoolean } from './topology/booleanDiagnosticFns.js';
export type {
  CheckBooleanResult,
  BooleanIssue,
  BooleanOpType,
  BooleanDiagnostics,
} from '@/kernel/types.js';

// ── Evolution-tracking operations (functional) ──

export {
  fuseWithEvolution,
  cutWithEvolution,
  intersectWithEvolution,
  filletWithEvolution,
  chamferWithEvolution,
  shellWithEvolution,
  moveFacesWithEvolution,
  stretchWithEvolution,
  type EvolutionResult,
} from './topology/evolutionFns.js';

export type { ShapeEvolution } from './kernel/types.js';

// ── Shape references (parametric face tracking) ──
export {
  captureHint,
  assignRoles,
  createRef,
  updateRoles,
  resolveRef,
  defaultScorer,
  createEdgeRef,
  resolveEdgeRef,
  createVertexRef,
  resolveVertexRef,
  createDerivedFaceRef,
  resolveDerivedFaceRef,
  isLineageRef,
  isFaceRef,
  isEdgeRef,
  isVertexRef,
  isDerivedFaceRef,
  resolveLineageRef,
  resolveRefIn,
  resolveRefParams,
} from './topology/shapeRef/index.js';
export type {
  GeometricHint,
  ShapeRef,
  RoleTable,
  ResolvedRef,
  BrokenRef,
  FaceScorer,
  EdgeHint,
  EdgeRef,
  ResolvedEdgeRef,
  BrokenEdgeRef,
  VertexHint,
  VertexRef,
  ResolvedVertexRef,
  BrokenVertexRef,
  DerivedFaceHint,
  DerivedFaceRef,
  ResolvedDerivedFaceRef,
  BrokenDerivedFaceRef,
  LineageRef,
  ResolvedEntity,
  BrokenReason,
  LineageResolution,
} from './topology/shapeRef/index.js';

export {
  surfaceFromGrid,
  surfaceFromImage,
  type SurfaceFromGridOptions,
  type SurfaceFromImageOptions,
} from './topology/surfaceFns.js';

export { hull, type HullOptions } from './topology/hullFns.js';

export { convexHull } from './operations/convexHullFns.js';

export { minkowski, type MinkowskiOptions } from './topology/minkowskiFns.js';

export { polyhedron, type PolyhedronOptions } from './topology/polyhedronFns.js';

// (modifiers available via public API: fillet, chamfer, shell, offset, thicken)

// ── Positioning (functional) ──

export { positionOnCurve } from './topology/positionFns.js';

// ── Variable-radius modifiers (functional) ──

export {
  variableFillet,
  type VariableFilletRadius,
  type FilletCorner,
  type FilletOptions,
} from './topology/modifierFns.js';

// ── Healing (functional) ──

export {
  healSolid,
  healFace,
  healWire,
  autoHeal,
  fixShape,
  solidFromShell,
  fixSelfIntersection,
  type HealingReport,
  type AutoHealOptions,
  type HealingStepDiagnostic,
} from './topology/healingFns.js';

// ── Operations (functional) ──

export {
  sweep,
  supportExtrude,
  complexExtrude,
  twistExtrude,
  type SweepOptions,
  type ExtrusionProfile,
  extrudeAll,
  type ExtrudeAllEntry,
} from './operations/extrudeFns.js';

export {
  multiSectionSweep,
  type SweepSectionConfig,
  type MultiSweepOptions,
} from './operations/multiSweepFns.js';

export { guidedSweep, type GuidedSweepOptions } from './operations/guidedSweepFns.js';

export { roof, type RoofOptions } from './operations/roofFns.js';

export {
  computeStraightSkeleton,
  type SkPoint2D,
  type SkeletonNode,
  type SkeletonFace,
  type StraightSkeleton,
} from './operations/straightSkeleton.js';

export {
  exportAssemblySTEP,
  type ShapeOptions,
  type SupportedUnit,
} from './operations/exporterFns.js';

export { linearPattern, circularPattern, gridPattern } from './operations/patternFns.js';

export {
  instance,
  instanceGrid,
  materialize,
  instancedMesh,
  instanceCount,
  isInstanced,
  type InstancedShape,
  type InstancedMesh,
  type InstanceGridOptions,
  type MaterializeOptions,
} from './operations/instanceFns.js';

export {
  createAssemblyNode,
  addChild,
  removeChild,
  updateNode,
  findNode,
  walkAssembly,
  countNodes,
  collectShapes,
  type AssemblyNode,
  type AssemblyNodeOptions,
} from './operations/assemblyFns.js';

export {
  addMate,
  solveAssembly,
  type MateConstraint,
  type MateEntity,
  type AssemblySolveResult,
} from './operations/mateFns.js';

export {
  revoluteJoint,
  prismaticJoint,
  cylindricalJoint,
  planarJoint,
  sphericalJoint,
  setJointValue,
  setJointValues,
  jointTransform,
  addJoint,
  forwardKinematics,
  mechanismDOF,
  type Joint,
  type JointDOF,
  type JointAxis,
  type JointType,
  type JointPose,
  type JointOptions,
  type CylindricalOptions,
  type PlanarOptions,
  type SphericalOptions,
} from './operations/jointFns.js';

export {
  inverseKinematics,
  jointTrajectory,
  type IKTarget,
  type IKOptions,
  type IKResult,
  type TrajectorySample,
} from './operations/ikFns.js';

export { jointsFromDH, type DHRow, type DHOptions } from './operations/dhFns.js';

export {
  exportURDF,
  importURDF,
  type UrdfExportOptions,
  type UrdfDocument,
} from './operations/urdfFns.js';

export {
  createHistory,
  addStep,
  undoLast,
  findStep,
  getShape as getHistoryShape,
  stepCount,
  stepsFrom,
  registerShape,
  createRegistry,
  registerOperation,
  replayHistory,
  replayFrom,
  modifyStep,
  serializeHistory,
  deserializeHistory,
  type OperationStep,
  type ModelHistory,
  type SerializedHistory,
  type OperationFn,
  type OperationRegistry as HistoryOperationRegistry,
} from './operations/historyFns.js';

// ── Measurement (functional) ──

export {
  measureVolume,
  measureArea,
  measureLength,
  measureDistance,
  measureDistanceProps,
  createDistanceQuery,
  measureVolumeProps,
  measureSurfaceProps,
  measureLinearProps,
  type PhysicalProps,
  type VolumeProps,
  type SurfaceProps,
  type LinearProps,
  type DistanceProps,
  measureCurvatureAt,
  measureCurvatureAtMid,
  type CurvatureResult,
} from './measurement/measureFns.js';

export {
  checkInterference,
  checkAllInterferences,
  type InterferenceResult,
  type InterferencePair,
} from './measurement/interferenceFns.js';

export { principalBoundingBox, type PrincipalBoundingBox } from './measurement/principalBoxFns.js';

// ── Import (functional) ──

export { importSTEP, importSTL, importIGES } from './io/importFns.js';
export { importDXF } from './io/dxfImportFns.js';
export { importOBJ } from './io/objImportFns.js';
export { importThreeMF } from './io/threemfImportFns.js';
export { importGLB } from './io/gltfImportFns.js';
export type { DXFImportOptions } from './io/dxfImportFns.js';

// ── Query (functional, immutable finders) ──

export {
  edgeFinder,
  faceFinder,
  wireFinder,
  vertexFinder,
  cornerFinder,
  type EdgeFinderFn,
  type FaceFinderFn,
  type WireFinderFn,
  type VertexFinderFn,
  type CornerFinderFn,
  type CornerFilter,
  type ShapeFinder,
} from './query/finderFns.js';

// ── Projection (functional) ──

export {
  createCamera,
  cameraLookAt,
  cameraFromPlane,
  projectEdges,
  type Camera,
} from './projection/cameraFns.js';

// ── Worker protocol ──

export {
  type WorkerRequest,
  type InitRequest,
  type OperationRequest,
  type DisposeRequest,
  type WorkerResponse,
  type SuccessResponse,
  type ErrorResponse,
  type BatchRequest,
  type BatchOperation,
  type BatchItemResult,
  isInitRequest,
  isOperationRequest,
  isDisposeRequest,
  isBatchRequest,
  isSuccessResponse,
  isErrorResponse,
  type PendingTask,
  type TaskQueue,
  createTaskQueue,
  enqueueTask,
  dequeueTask,
  pendingCount,
  isQueueEmpty,
  rejectAll,
  createWorkerClient,
  createOperationRegistry,
  registerHandler,
  createWorkerHandler,
  createWorkerPool,
  type WorkerClient,
  type WorkerClientOptions,
  type WorkerResult,
  type OperationHandler,
  type OperationRegistry,
  type WorkerPool,
  type WorkerPoolOptions,
  type WorkerOperation,
} from './worker/index.js';

// ═══════════════════════════════════════════════════════════════════════════
// CLEAN API — Short names, Shapeable<T>, options objects, shape() wrapper
// ═══════════════════════════════════════════════════════════════════════════

// ── API types ──

export type {
  Shapeable,
  WrappedMarker,
  FinderFn,
  FilletRadius,
  ChamferDistance,
  DraftAngle,
  DraftOptions,
  FaceDistance,
  MoveFacesOptions,
  DrawingLike,
  DrillOptions,
  PocketOptions,
  BossOptions,
  MirrorJoinOptions,
  RectangularPatternOptions,
} from './topology/apiTypes.js';

export { resolve, resolve3D } from './topology/apiTypes.js';

// ── Primitives (clean names) ──

export {
  // Solids
  box,
  cylinder,
  sphere,
  cone,
  torus,
  ellipsoid,
  // Curves
  line,
  circle,
  ellipse,
  helix,
  threePointArc,
  ellipseArc,
  bsplineApprox,
  bezier,
  tangentArc,
  // Topology constructors
  wire,
  wireLoop,
  face,
  filledFace,
  nSidedFace,
  edgeOnFace,
  nurbsSurface,
  subFace,
  polygon,
  vertex,
  compound,
  solid,
  offsetFace,
  sewShells,
  addHoles,
  // Types
  type BoxOptions,
  type CylinderOptions,
  type SphereOptions,
  type ConeOptions,
  type TorusOptions,
  type EllipsoidOptions,
  type CircleOptions,
  type EllipseOptions,
  type HelixOptions,
  type EllipseArcOptions,
} from './topology/primitiveFns.js';
export type {
  NSidedBoundaryEdge,
  NSidedFaceOptions,
  EdgeOnFaceOptions,
  NurbsSurfaceInput,
} from './topology/surfaceBuilders.js';
export { blendSurface, matchSurface, fairSurface } from './topology/surfaceBlendFns.js';
export type {
  BlendSurfaceOptions,
  MatchSurfaceOptions,
  FairSurfaceOptions,
} from './topology/surfaceBlendFns.js';

export { fill } from './topology/surfaceBuilders.js';

// ── Transforms, booleans, modifiers, utilities (clean names) ──

export {
  // Transforms
  translate,
  rotate,
  mirror,
  scale,
  clone,
  locate,
  applyMatrix,
  composeTransforms,
  transformCopy,
  type TransformOp,
  type ComposedTransform,
  // Booleans
  fuse,
  cut,
  fuseAll,
  cutAll,
  intersect,
  section,
  sectionToFace,
  split,
  slice,
  // Modifiers
  fillet,
  chamfer,
  shell,
  removeFaces,
  offset,
  thicken,
  draft,
  moveFaces,
  stretch,
  // Utilities
  heal,
  simplify,
  mesh,
  meshEdges,
  describe,
  toBREP,
  fromBREP,
  isValid,
  isEmpty,
  // Types
  type RotateOptions,
  type MirrorOptions,
  type ScaleOptions,
} from './topology/api.js';

// ── 3D operations (clean names) ──

export {
  extrude,
  revolve,
  loft,
  type RevolveOptions,
  type LoftOptions as CleanLoftOptions,
  type LoftEndCondition,
  type SweepOptions as CleanSweepOptions,
} from './operations/api.js';

export { loftAll, type LoftAllEntry } from './operations/loftFns.js';

export { thread, type ThreadOptions } from './operations/threadFns.js';

// ── Compound operations ──

export {
  drill,
  pocket,
  boss,
  mirrorJoin,
  rectangularPattern,
} from './operations/compoundOpsFns.js';

// ── shape() wrapper ──

export {
  shape,
  BrepWrapperError,
  type Wrapped,
  type Wrapped3D,
  type WrappedCurve,
  type WrappedFace,
} from './topology/wrapperFns.js';

// ── Gears (planetary + single spur) ──

export {
  type ExternalGearParams,
  type InternalGearParams,
  type PlanetaryGearParams,
  type GearResult,
  type PlanetaryGearAssembly,
  type GearDiagnostic,
  type GearDiagnosticCode,
  type GearDiagnosticSeverity,
  type GearGeometry,
  type PlanetPlacement,
  type PlanetPlacementParams,
  makeExternalGear,
  makeInternalGear,
  makePlanetaryGear,
  gearGeometry,
  validatePlanetary,
  planetPlacements,
} from './gear/index.js';

// ── Namespace re-exports (grouped API) ──
export * as primitives from './ns/primitives.js';
export * as booleans from './ns/booleans.js';
export * as modifiers from './ns/modifiers.js';
export * as transforms from './ns/transforms.js';
export * as measurement from './ns/measurement.js';
export * as io from './ns/ioNs.js';
export * as query from './ns/query.js';
export * as construction from './ns/construction.js';
export * as patterns from './ns/patterns.js';
export * as csg from './ns/csg.js';
