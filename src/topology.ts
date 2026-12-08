/**
 * brepjs/topology — Shape creation, transforms, booleans, modifiers, meshing, and healing.
 *
 * @example
 * ```typescript
 * import { box, fuseAll, variableFillet } from 'brepjs/topology';
 * ```
 */

// ── Shape functions ──

export {
  getHashCode,
  isSameShape,
  isEqualShape,
  getEdges,
  getFaces,
  getWires,
  getVertices,
  iterEdges,
  iterFaces,
  iterWires,
  iterVertices,
  getBounds,
  vertexPosition,
  invalidateShapeCache,
  type Bounds3D,
  type ShapeDescription,
} from './topology/shapeFns.js';

// ── Primitives ──

export {
  box,
  cylinder,
  sphere,
  cone,
  torus,
  ellipsoid,
  line,
  circle,
  ellipse,
  helix,
  threePointArc,
  ellipseArc,
  bsplineApprox,
  bezier,
  tangentArc,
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
  sewShells,
  offsetFace,
  addHoles,
  type CylinderOptions,
  type SphereOptions,
  type ConeOptions,
  type TorusOptions,
  type CircleOptions,
  type HelixOptions,
  type EllipseArcOptions,
  type BSplineApproximationOptions,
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

// ── Boolean operations ──

export { fuseAll, cutAll, type BooleanOptions } from './topology/booleanFns.js';
export {
  fuseAllBisect,
  cutAllBisect,
  type BatchBisectResult,
  type BatchBisectTelemetry,
} from './topology/booleanBatchFns.js';
export { checkBoolean } from './topology/booleanDiagnosticFns.js';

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

export type { ShapeEvolution } from '@/kernel/types.js';

export { chamferDistAngle as chamferDistAngleShape } from './topology/chamferAngleFns.js';

export {
  variableFillet,
  type VariableFilletRadius,
  type FilletCorner,
  type FilletOptions,
} from './topology/modifierFns.js';

// ── Curves ──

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

// ── NURBS introspection ──

export { getNurbsCurveData, getNurbsSurfaceData } from './topology/nurbsFns.js';

// ── Faces ──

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
  projectPointOnFace,
  type SurfaceType,
  type UVBounds,
  type PointProjectionResult,
} from './topology/faceFns.js';

// ── Adjacency ──

export {
  facesOfEdge,
  edgesOfFace,
  wiresOfFace,
  verticesOfEdge,
  adjacentFaces,
  sharedEdges,
} from './topology/adjacencyFns.js';

// ── Meshing and export ──

export {
  exportSTEP,
  exportSTL,
  exportIGES,
  type ShapeMesh,
  type EdgeMesh,
  type MeshOptions,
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
} from './topology/threeHelpers.js';

// ── Positioning ──

export { positionOnCurve } from './topology/positionFns.js';

// ── Healing ──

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

// ── Cast ──

export {
  cast,
  downcast,
  shapeType,
  iterTopo,
  asTopo,
  isCompSolid,
  deserializeShape,
  type TopoEntity,
  type GenericTopo,
} from './topology/index.js';
