import type { KernelModifierOps } from '@/kernel/interfaces/modifierOps.js';
import type { KernelShape } from '@/kernel/types.js';
import { UnsupportedKernelOperationError } from '@/kernel/unsupported.js';
import type { ManifoldModule } from './helpers.js';
import { notImplemented, withTemporaries } from './helpers.js';
import type { ManifoldShape, ManifoldSolid } from './meshHandle.js';
import { asManifoldShape, cloneSolid, nodeOf, unwrap, wrap } from './meshHandle.js';
import { meshWithFaces } from './coplanarFaces.js';
import { extractEdges } from './nativeEdges.js';
import { extractFaces } from './nativeFaces.js';
import { makeNode } from './opGraph.js';
import { orientPositive } from './approximations.js';
import { withOwnId } from './moduleCompat.js';

const ROUNDING_BALL_SEGMENTS = 16;

/** The coordinates of a mesh have 32 bits. */
const MESH_PRECISION = 1e-6;

// Rolling-ball preview: Minkowski shrink-then-grow rounds convex edges by
// `radius`. Falls back to a clone of the input solid when the build lacks
// Minkowski ops (a clone, not the input, to avoid handle aliasing).
function approxFilletMesh(
  module: ManifoldModule,
  solid: ManifoldSolid,
  radius: number
): ManifoldSolid {
  if (
    !(radius > 0) ||
    typeof solid?.minkowskiDifference !== 'function' ||
    typeof solid?.minkowskiSum !== 'function'
  ) {
    return cloneSolid(solid);
  }
  const ball = roundingBall(module, radius);
  if (ball === undefined) return cloneSolid(solid);
  return withTemporaries((keep) => {
    const inner = keep(solid.minkowskiDifference(keep(ball)));
    return withOwnId(inner.minkowskiSum(ball));
  });
}

// Offset the surface outward (distance > 0) or inward (distance < 0) via a
// Minkowski operation with a sphere of the offset radius.
function approxOffsetMesh(
  module: ManifoldModule,
  solid: ManifoldSolid,
  distance: number
): ManifoldSolid {
  if (distance === 0) return cloneSolid(solid);
  const ball = roundingBall(module, Math.abs(distance));
  if (ball === undefined) return cloneSolid(solid);
  return withTemporaries((keep) => {
    keep(ball);
    const result = distance > 0 ? solid?.minkowskiSum?.(ball) : solid?.minkowskiDifference?.(ball);
    return result ? withOwnId(result) : cloneSolid(solid);
  });
}

// Hollow the solid (subtract an inward offset). `keepSolid` instead grows it
// outward by |thickness| for thicken semantics.
function approxShellMesh(
  module: ManifoldModule,
  solid: ManifoldSolid,
  thickness: number,
  keepSolid: boolean
): ManifoldSolid {
  if (thickness === 0) return cloneSolid(solid);
  if (keepSolid) return approxOffsetMesh(module, solid, Math.abs(thickness));
  if (typeof solid?.subtract !== 'function') return cloneSolid(solid);
  return withTemporaries((keep) =>
    solid.subtract(keep(approxOffsetMesh(module, solid, -Math.abs(thickness))))
  );
}

function roundingBall(module: ManifoldModule, radius: number): ManifoldSolid | undefined {
  const Manifold = module?.Manifold as
    { sphere?: (r: number, segments?: number) => ManifoldSolid } | undefined;
  if (typeof Manifold?.sphere !== 'function') return undefined;
  return Manifold.sphere(radius, ROUNDING_BALL_SEGMENTS);
}

/**
 * How far an offset by `distance` moves a face along its normal. The ball has facets, so a face
 * that is not parallel to one of its corners moves a little less than `distance`.
 */
export function faceShift(module: ManifoldModule, distance: number): (normal: Vec3) => number {
  const ball = distance === 0 ? undefined : roundingBall(module, Math.abs(distance));
  if (ball === undefined) return () => 0;
  const corners = withTemporaries((keep) => cornersOf(keep(ball)));
  return ([x, y, z]) =>
    Math.sign(distance) * Math.max(...corners.map((c) => c[0] * x + c[1] * y + c[2] * z));
}

function cornersOf(solid: ManifoldSolid): Vec3[] {
  const { vertProperties, numProp, numVert } = solid.getMesh();
  return Array.from({ length: numVert }, (_, i) => {
    const [x = 0, y = 0, z = 0] = vertProperties.subarray(i * numProp, i * numProp + 3);
    return [x, y, z];
  });
}

type FilletRadius = number | [number, number] | ((edge: KernelShape) => number | [number, number]);

type Vec3 = readonly [number, number, number];

interface Selection {
  readonly kind: 'all' | 'index' | 'witness';
  readonly count: number;
  readonly indices?: readonly number[];
  readonly points?: ReadonlyArray<Vec3>;
}

function asShape(shape: KernelShape): ManifoldShape {
  return shape as ManifoldShape;
}

function readIndex(handle: KernelShape): number | undefined {
  const h = handle as { index?: unknown; id?: unknown } | null | undefined;
  if (h === null || h === undefined) return undefined;
  if (typeof h.index === 'number') return h.index;
  if (typeof h.id === 'number') return h.id;
  return undefined;
}

function boxCenter(box: { min?: readonly number[]; max?: readonly number[] }): Vec3 | undefined {
  const { min, max } = box;
  if (min === undefined || max === undefined || min.length < 3 || max.length < 3) {
    return undefined;
  }
  return [
    ((min[0] ?? 0) + (max[0] ?? 0)) / 2,
    ((min[1] ?? 0) + (max[1] ?? 0)) / 2,
    ((min[2] ?? 0) + (max[2] ?? 0)) / 2,
  ];
}

/**
 * A representative 3D point on a selected sub-shape, used to re-identify the
 * matching OCCT sub-shape on replay (positional indices don't survive the
 * round-trip). manifold `iterShapes` handles carry the sub-shape's OCCT
 * bounding box directly; other handles expose a `manifold.boundingBox()`.
 */
function readWitness(handle: KernelShape): Vec3 | undefined {
  const sub = handle as { box?: { min?: readonly number[]; max?: readonly number[] } } | null;
  if (sub?.box !== undefined) return boxCenter(sub.box);
  const solid = (handle as { manifold?: { boundingBox?: () => unknown } } | null)?.manifold;
  const box = solid?.boundingBox?.() as
    { min?: readonly number[]; max?: readonly number[] } | undefined;
  return box === undefined ? undefined : boxCenter(box);
}

interface PartHandle {
  /** The node of the shape that gave this part. */
  readonly parent?: object;
  readonly box?: { readonly min: Vec3; readonly max: Vec3 };
}

const isSameBox = (a: NonNullable<PartHandle['box']>, b: NonNullable<PartHandle['box']>) =>
  [...a.min, ...a.max].every((value, i) => {
    const other = [...b.min, ...b.max][i] ?? NaN;
    return Math.abs(value - other) <= MESH_PRECISION * Math.max(1, Math.abs(value));
  });

function facesAndEdges(solid: ManifoldSolid) {
  const mesh = meshWithFaces(solid);
  return [...extractFaces(mesh), ...extractEdges(mesh)];
}

/**
 * Leaves out each shape that is no part of the solid, such as an edge of a wire. A list of only such
 * shapes is an error, because an empty selection is the full solid.
 */
function onlyPartsOf<T>(
  { manifold, node }: ManifoldShape,
  items: readonly T[],
  handleOf: (item: T) => KernelShape
): T[] {
  let boxes: ReturnType<typeof facesAndEdges> | undefined;
  const kept = items.filter((item) => {
    const handle = handleOf(item);
    if (asManifoldShape(handle)) return false;
    const { parent, box } = handle as PartHandle;
    if (parent === node || !box) return true;
    boxes ??= facesAndEdges(manifold);
    return boxes.some((own) => isSameBox(own, box));
  });
  if (kept.length === 0 && items.length > 0) {
    throw new UnsupportedKernelOperationError(
      'manifold: a shape that is not on the solid selects no part of it'
    );
  }
  return kept;
}

function describeSelection(input: ManifoldShape, selected: readonly KernelShape[]): Selection {
  const handles = onlyPartsOf(input, selected, (handle) => handle);
  const count = handles.length;
  if (count === 0) return { kind: 'all', count };

  const points: Vec3[] = [];
  for (const handle of handles) {
    const point = readWitness(handle);
    if (point === undefined) {
      points.length = 0;
      break;
    }
    points.push(point);
  }
  if (points.length === count) return { kind: 'witness', count, points };

  const indices: number[] = [];
  for (const handle of handles) {
    const idx = readIndex(handle);
    if (idx === undefined) {
      indices.length = 0;
      break;
    }
    indices.push(idx);
  }
  if (indices.length === count) return { kind: 'index', count, indices };

  return { kind: 'all', count };
}

function normalizeRadius(radius: FilletRadius): number | [number, number] {
  if (typeof radius === 'function') {
    notImplemented('fillet (per-edge radius callback)');
  }
  return radius;
}

function scalarRadius(radius: number | [number, number]): number {
  return typeof radius === 'number' ? radius : radius[0];
}

function parseVariableSpecRadius(spec: string): number {
  const match = spec.match(/[-+]?\d*\.?\d+/);
  return match ? Number(match[0]) : 0;
}

function rounded(
  module: ManifoldModule,
  op: string,
  shape: KernelShape,
  edges: readonly KernelShape[],
  radius: FilletRadius
): ManifoldShape {
  const input = asShape(shape);
  const value = normalizeRadius(radius);
  const selection = describeSelection(input, edges);
  const manifold = approxFilletMesh(module, unwrap(input), scalarRadius(value));
  return wrap(manifold, makeNode(op, { radius: value, selection }, [nodeOf(input)]));
}

function chamferDistAngle(
  module: ManifoldModule,
  shape: KernelShape,
  edges: readonly KernelShape[],
  distance: number,
  angleDeg: number
): ManifoldShape {
  const input = asShape(shape);
  const selection = describeSelection(input, edges);
  const manifold = approxFilletMesh(module, unwrap(input), distance);
  return wrap(
    manifold,
    makeNode('chamferDistAngle', { distance, angleDeg, selection }, [nodeOf(input)])
  );
}

/**
 * Hollow an extrude-origin solid with an open top — the gridfinity bin-body case
 * (and what `approxShellMesh` cannot do: manifold-3d exposes no Minkowski inward
 * offset, so the generic shell no-ops and leaves the body solid). Reconstruct the
 * cavity from the extrude op-node's recorded outline: offset it inward by
 * `thickness` (Clipper2 2D), extrude full height so it punches through the top
 * (open), lifted by `thickness` along the extrude dir so a floor remains, then
 * subtract. Returns undefined for non-extrude solids (caller falls back).
 */
function extrudeOpenTopShell(
  module: ManifoldModule,
  input: ManifoldShape,
  thickness: number
): ManifoldSolid | undefined {
  const node = input.node as { op?: string; params?: Record<string, unknown> } | undefined;
  if (node?.op !== 'extrude') return undefined;
  const p = node.params ?? {};
  const outline = p['outline'] as ReadonlyArray<readonly [number, number]> | undefined;
  const origin = p['origin'] as Vec3 | undefined;
  const dir = p['direction'] as Vec3 | undefined;
  const length = p['length'] as number | undefined;
  if (!outline || outline.length < 3 || !origin || !dir || typeof length !== 'number') {
    return undefined;
  }
  const t = Math.abs(thickness);
  try {
    return withTemporaries((keep) => {
      const loop = outline.map((q) => [q[0], q[1]] as [number, number]);
      const section = keep(new module.CrossSection([loop]));
      const inner = keep(section.offset(-t, undefined, undefined, module.circularQuality));
      if (typeof inner.isEmpty === 'function' && inner.isEmpty()) return undefined;
      let cavity = keep(module.Manifold.extrude(inner, length));
      const dlen = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      const alignedZ = Math.abs(dir[0]) < 1e-9 && Math.abs(dir[1]) < 1e-9 && dir[2] > 0;
      if (!alignedZ) {
        const pitch = Math.atan2(Math.hypot(dir[0], dir[1]), dir[2]) * (180 / Math.PI);
        const yaw = Math.atan2(dir[1], dir[0]) * (180 / Math.PI);
        cavity = keep(cavity.rotate([0, pitch, yaw]));
      }
      const placed = keep(
        cavity.translate([
          origin[0] + (dir[0] / dlen) * t,
          origin[1] + (dir[1] / dlen) * t,
          origin[2] + (dir[2] / dlen) * t,
        ])
      );
      return orientPositive(module, unwrap(input).subtract(placed));
    });
  } catch {
    return undefined;
  }
}

function shell(
  module: ManifoldModule,
  shape: KernelShape,
  faces: readonly KernelShape[],
  thickness: number,
  tolerance: number | undefined
): ManifoldShape {
  const input = asShape(shape);
  const selection = describeSelection(input, faces);
  const manifold =
    extrudeOpenTopShell(module, input, thickness) ??
    approxShellMesh(module, unwrap(input), thickness, false);
  const params =
    tolerance === undefined ? { thickness, selection } : { thickness, selection, tolerance };
  return wrap(manifold, makeNode('shell', params, [nodeOf(input)]));
}

function thicken(module: ManifoldModule, shape: KernelShape, thickness: number): ManifoldShape {
  const input = asShape(shape);
  const manifold = approxShellMesh(module, unwrap(input), thickness, true);
  return wrap(manifold, makeNode('thicken', { thickness }, [nodeOf(input)]));
}

function offset(
  module: ManifoldModule,
  shape: KernelShape,
  distance: number,
  tolerance: number | undefined
): ManifoldShape {
  const input = asShape(shape);
  const manifold = approxOffsetMesh(module, unwrap(input), distance);
  const params = tolerance === undefined ? { distance } : { distance, tolerance };
  return wrap(manifold, makeNode('offset', params, [nodeOf(input)]));
}

function filletVariable(module: ManifoldModule, shape: KernelShape, spec: string): ManifoldShape {
  const input = asShape(shape);
  const manifold = approxFilletMesh(module, unwrap(input), parseVariableSpecRadius(spec));
  return wrap(manifold, makeNode('filletVariable', { spec }, [nodeOf(input)]));
}

function draft(
  shape: KernelShape,
  faces: readonly KernelShape[],
  pullDirection: readonly [number, number, number],
  neutralPlane: readonly [number, number, number],
  angleDeg: number | ((face: KernelShape) => number)
): ManifoldShape {
  if (typeof angleDeg === 'function') {
    notImplemented('draft (per-face angle callback)');
  }
  const input = asShape(shape);
  const selection = describeSelection(input, faces);
  return wrap(
    cloneSolid(unwrap(input)),
    makeNode('draft', { pullDirection, neutralPlane, angleDeg, selection }, [nodeOf(input)])
  );
}

function defeature(shape: KernelShape, faces: readonly KernelShape[]): ManifoldShape {
  const input = asShape(shape);
  const selection = describeSelection(input, faces);
  return wrap(cloneSolid(unwrap(input)), makeNode('defeature', { selection }, [nodeOf(input)]));
}

function simplify(shape: KernelShape): ManifoldShape {
  const input = asShape(shape);
  const solid = unwrap(input);
  // Version 3 keeps the tolerance of a raw mesh in the solid, and version 4 does not.
  const tolerance = typeof solid?.getMesh64 === 'function' ? nodeOf(input).meshTolerance : 0;
  const simplified = solid?.simplify?.(tolerance) ?? cloneSolid(solid);
  return wrap(simplified, makeNode('simplify', {}, [nodeOf(input)]));
}

function reverseShape(shape: KernelShape): ManifoldShape {
  const input = asShape(shape);
  const solid = unwrap(input);
  const reversed =
    typeof solid?.mirror === 'function' ? solid.mirror([1, 0, 0]) : cloneSolid(solid);
  return wrap(reversed, makeNode('reverseShape', {}, [nodeOf(input)]));
}

function filletBatchEntry(
  module: ManifoldModule,
  entry: {
    shape: KernelShape;
    edges: ReadonlyArray<{ edge: KernelShape; radius: number; r2?: number | undefined }>;
  }
): ManifoldShape {
  const input = asShape(entry.shape);
  const edges = onlyPartsOf(input, entry.edges, (e) => e.edge);
  const selection = describeSelection(
    input,
    edges.map((e) => e.edge)
  );
  const radii = edges.map((e) =>
    e.r2 === undefined ? e.radius : ([e.radius, e.r2] as [number, number])
  );
  const firstRadius = edges[0]?.radius ?? 0;
  const manifold = approxFilletMesh(module, unwrap(input), firstRadius);
  return wrap(manifold, makeNode('fillet', { radii, selection }, [nodeOf(input)]));
}

export function makeModifierOps(module: ManifoldModule): KernelModifierOps {
  return {
    fillet: (shape, edges, radius) => rounded(module, 'fillet', shape, edges, radius),
    chamfer: (shape, edges, distance) => rounded(module, 'chamfer', shape, edges, distance),
    chamferDistAngle: (shape, edges, distance, angleDeg) =>
      chamferDistAngle(module, shape, edges, distance, angleDeg),
    shell: (shape, faces, thickness, tolerance) =>
      shell(module, shape, faces, thickness, tolerance),
    thicken: (shape, thickness) => thicken(module, shape, thickness),
    offset: (shape, distance, tolerance) => offset(module, shape, distance, tolerance),
    filletVariable: (shape, spec) => filletVariable(module, shape, spec),
    draft: (shape, faces, pullDirection, neutralPlane, angleDeg) =>
      draft(shape, faces, pullDirection, neutralPlane, angleDeg),
    defeature: (shape, faces) => defeature(shape, faces),
    offsetWire2D: () => notImplemented('offsetWire2D'),
    simplify: (shape) => simplify(shape),
    reverseShape: (shape) => reverseShape(shape),
    shellBatch: (entries) =>
      entries.map((e) => shell(module, e.shape, e.faces, e.thickness, e.tolerance)),
    filletBatch: (entries) => entries.map((e) => filletBatchEntry(module, e)),
  };
}
