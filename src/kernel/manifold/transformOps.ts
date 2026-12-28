import type { KernelTransformOps, TransformEntry } from '@/kernel/interfaces/transformOps.js';
import type { KernelShape, KernelType } from '@/kernel/types.js';
import type { ManifoldModule } from './helpers.js';
import { notImplemented } from './helpers.js';
import { makeNode, type OpNode } from './opGraph.js';
import { wrap, unwrap, nodeOf, type ManifoldShape, type ManifoldSolid } from './meshHandle.js';

type Vec3 = readonly [number, number, number];
type Mat3 = readonly [number, number, number, number, number, number, number, number, number];
// Column-major 4x4 affine matrix as a flat 16-element array; last row implied [0,0,0,1].
type Mat4 = number[];

function asShape(shape: KernelShape): ManifoldShape {
  return shape as ManifoldShape;
}

function identityMatrix(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function normalizeAxis(axis: Vec3): Vec3 {
  const len = Math.hypot(axis[0], axis[1], axis[2]);
  if (len < 1e-12) return [0, 0, 1];
  return [axis[0] / len, axis[1] / len, axis[2] / len];
}

function translationMatrix(x: number, y: number, z: number): Mat4 {
  const m = identityMatrix();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

function rotationMatrix(angleRad: number, axis: Vec3, center: Vec3): Mat4 {
  // The kernel `rotate` contract is radians (matches the OCCT adapters, which
  // pass the angle straight to the native kernel). Do NOT convert from degrees
  // here — doing so double-converts the already-radian input (a 90° = π/2 rad
  // request would otherwise rotate by only ~1.57°).
  const rad = angleRad;
  const [ax, ay, az] = normalizeAxis(axis);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const t = 1 - c;

  const r00 = t * ax * ax + c;
  const r01 = t * ax * ay + s * az;
  const r02 = t * ax * az - s * ay;
  const r10 = t * ax * ay - s * az;
  const r11 = t * ay * ay + c;
  const r12 = t * ay * az + s * ax;
  const r20 = t * ax * az + s * ay;
  const r21 = t * ay * az - s * ax;
  const r22 = t * az * az + c;

  const m = identityMatrix();
  m[0] = r00;
  m[1] = r01;
  m[2] = r02;
  m[4] = r10;
  m[5] = r11;
  m[6] = r12;
  m[8] = r20;
  m[9] = r21;
  m[10] = r22;
  m[12] = center[0] - (r00 * center[0] + r10 * center[1] + r20 * center[2]);
  m[13] = center[1] - (r01 * center[0] + r11 * center[1] + r21 * center[2]);
  m[14] = center[2] - (r02 * center[0] + r12 * center[1] + r22 * center[2]);
  return m;
}

function scaleMatrix(center: Vec3, factor: number): Mat4 {
  const m = identityMatrix();
  m[0] = factor;
  m[5] = factor;
  m[10] = factor;
  m[12] = center[0] * (1 - factor);
  m[13] = center[1] * (1 - factor);
  m[14] = center[2] * (1 - factor);
  return m;
}

function mirrorMatrix(origin: Vec3, normal: Vec3): Mat4 {
  const [nx, ny, nz] = normalizeAxis(normal);
  const r00 = 1 - 2 * nx * nx;
  const r11 = 1 - 2 * ny * ny;
  const r22 = 1 - 2 * nz * nz;
  const r01 = -2 * nx * ny;
  const r02 = -2 * nx * nz;
  const r12 = -2 * ny * nz;

  const m = identityMatrix();
  m[0] = r00;
  m[1] = r01;
  m[2] = r02;
  m[4] = r01;
  m[5] = r11;
  m[6] = r12;
  m[8] = r02;
  m[9] = r12;
  m[10] = r22;
  const d = origin[0] * nx + origin[1] * ny + origin[2] * nz;
  m[12] = 2 * d * nx;
  m[13] = 2 * d * ny;
  m[14] = 2 * d * nz;
  return m;
}

function affineMatrix(linear: Mat3, translation: Vec3): Mat4 {
  // Source linear is row-major 3x3; manifold Mat4 columns are linear columns.
  const m = identityMatrix();
  m[0] = linear[0];
  m[1] = linear[3];
  m[2] = linear[6];
  m[4] = linear[1];
  m[5] = linear[4];
  m[6] = linear[7];
  m[8] = linear[2];
  m[9] = linear[5];
  m[10] = linear[8];
  m[12] = translation[0];
  m[13] = translation[1];
  m[14] = translation[2];
  return m;
}

/**
 * Profile shapes — edges, wires and faces — have no Manifold counterpart, so
 * they carry a placeholder value and live purely as op-graph nodes holding
 * their points. Calling Manifold's solid transform on one throws
 * `solid.transform is not a function`.
 *
 * Transform them by baking the matrix into the recorded points and emitting a
 * node of the same kind. `polylinesOf` reads points off the node and does not
 * walk inputs, so a transform-shaped node would read as an empty profile;
 * replay rebuilds profile nodes from those same points, so a baked transform
 * applies exactly once.
 */
const PROFILE_POINT_KEYS = ['pts', 'ring', 'outline'] as const;

function isVec3(v: unknown): v is readonly [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number');
}

function applyMat4(m: Mat4, v: readonly [number, number, number]): [number, number, number] {
  const g = (i: number): number => m[i] ?? 0;
  return [
    g(0) * v[0] + g(4) * v[1] + g(8) * v[2] + g(12),
    g(1) * v[0] + g(5) * v[1] + g(9) * v[2] + g(13),
    g(2) * v[0] + g(6) * v[1] + g(10) * v[2] + g(14),
  ];
}

function numOf(v: unknown, fallback = 0): number {
  return typeof v === 'number' ? v : fallback;
}

// Directions carry no translation, so map the vector and subtract the mapped origin.
function transformDir(
  matrix: Mat4,
  v: readonly [number, number, number]
): [number, number, number] {
  const o = applyMat4(matrix, [0, 0, 0]);
  const p = applyMat4(matrix, v);
  return [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
}

function unit3(v: [number, number, number]): [number, number, number] {
  const n = Math.hypot(v[0], v[1], v[2]);
  return n < 1e-12 ? v : [v[0] / n, v[1] / n, v[2] / n];
}

// Uniform scale factor of the matrix's linear part, or undefined when it scales
// non-uniformly or shears.
function similarityScale(m: Mat4): number | undefined {
  const g = (i: number): number => m[i] ?? 0;
  const cx: readonly [number, number, number] = [g(0), g(1), g(2)];
  const cy: readonly [number, number, number] = [g(4), g(5), g(6)];
  const cz: readonly [number, number, number] = [g(8), g(9), g(10)];
  const len = (v: readonly [number, number, number]): number => Math.hypot(v[0], v[1], v[2]);
  const dot = (
    a: readonly [number, number, number],
    b: readonly [number, number, number]
  ): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const nx = len(cx);
  const ny = len(cy);
  const nz = len(cz);
  if (nx < 1e-12 || ny < 1e-12 || nz < 1e-12) return undefined;
  const tol = 1e-9 * nx;
  if (Math.abs(nx - ny) > tol || Math.abs(nx - nz) > tol) return undefined;
  if (Math.abs(dot(cx, cy)) > tol * ny) return undefined;
  if (Math.abs(dot(cx, cz)) > tol * nz) return undefined;
  if (Math.abs(dot(cy, cz)) > tol * nz) return undefined;
  return nx;
}

// The transformed descriptor, or undefined when the result cannot be expressed
// in the descriptor's own form.
//
// Dropping is deliberate. Without a descriptor, curve queries fall back to the
// sample points, which this function's caller has already transformed; keeping a
// stale one leaves geometryOps/measureOps answering exactly, in the old space.
function transformCurveDesc(
  desc: Record<string, unknown>,
  matrix: Mat4
): Record<string, unknown> | undefined {
  const kind = desc['k'];
  // Lines and Beziers are defined purely by points, so any affine map applies.
  if (kind === 'line') {
    const p1: unknown = desc['p1'];
    const p2: unknown = desc['p2'];
    if (!isVec3(p1) || !isVec3(p2)) return undefined;
    return { ...desc, p1: applyMat4(matrix, p1), p2: applyMat4(matrix, p2) };
  }
  if (kind === 'bezier') {
    const pts: unknown = desc['points'];
    if (!Array.isArray(pts)) return undefined;
    return {
      ...desc,
      points: (pts as unknown[]).map((p) => (isVec3(p) ? applyMat4(matrix, p) : p)),
    };
  }
  // Conics and helices hold radii and pitch as scalars against unit axes, a form
  // only a similarity preserves: shear turns a circle into an ellipse whose axes
  // these fields cannot express, and a sheared helix is not a helix at all.
  const s = similarityScale(matrix);
  if (s === undefined) return undefined;
  if (kind === 'conic') {
    const c: unknown = desc['center'];
    const x: unknown = desc['x'];
    const y: unknown = desc['y'];
    if (!isVec3(c) || !isVec3(x) || !isVec3(y)) return undefined;
    return {
      ...desc,
      center: applyMat4(matrix, c),
      x: unit3(transformDir(matrix, x)),
      y: unit3(transformDir(matrix, y)),
      rx: numOf(desc['rx']) * s,
      ry: numOf(desc['ry']) * s,
    };
  }
  if (kind === 'helix') {
    const c: unknown = desc['center'];
    const ax: unknown = desc['axis'];
    const x: unknown = desc['x'];
    const y: unknown = desc['y'];
    if (!isVec3(c) || !isVec3(ax) || !isVec3(x) || !isVec3(y)) return undefined;
    return {
      ...desc,
      center: applyMat4(matrix, c),
      axis: unit3(transformDir(matrix, ax)),
      x: unit3(transformDir(matrix, x)),
      y: unit3(transformDir(matrix, y)),
      radius: numOf(desc['radius']) * s,
      pitch: numOf(desc['pitch']) * s,
    };
  }
  return undefined;
}

function transformProfileNode(node: OpNode, matrix: Mat4, input: OpNode): ManifoldShape {
  const src = (node as { params?: Record<string, unknown> }).params ?? {};
  const params: Record<string, unknown> = { ...src };
  for (const k of PROFILE_POINT_KEYS) {
    const pts: unknown = src[k];
    if (!Array.isArray(pts)) continue;
    params[k] = (pts as unknown[]).map((v) => (isVec3(v) ? applyMat4(matrix, v) : v));
  }
  // Point-valued frame fields travel with the geometry; direction-valued ones
  // are rotated without translation.
  for (const k of ['origin'] as const) {
    const v: unknown = src[k];
    if (isVec3(v)) params[k] = applyMat4(matrix, v);
  }
  for (const k of ['xAxis', 'yAxis'] as const) {
    const v: unknown = src[k];
    if (!isVec3(v)) continue;
    const a = applyMat4(matrix, [0, 0, 0]);
    const b = applyMat4(matrix, v);
    params[k] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  }
  // profileEdge carries an exact curve descriptor that geometryOps and
  // measureOps prefer over the sample points; leaving it in the source frame
  // would answer point and length queries in the pre-transform space.
  const curve: unknown = src['curve'];
  if (curve !== null && typeof curve === 'object') {
    const moved = transformCurveDesc(curve as Record<string, unknown>, matrix);
    if (moved === undefined) delete params['curve'];
    else params['curve'] = moved;
  }
  const kind = (node as { op?: string }).op ?? 'profileWire';
  // Same inert stand-in profileOps uses: a profile has no Manifold value.
  const placeholder: unknown = { delete: () => {}, isEmpty: () => false };
  return wrap(placeholder, makeNode(kind, params, [input]));
}

function applyMatrix(
  solid: ManifoldSolid,
  matrix: Mat4,
  op: string,
  params: Readonly<Record<string, unknown>>,
  input: OpNode
): ManifoldShape {
  // Profile shapes (wires/faces built from points) are backed by a placeholder,
  // not a Manifold, so they have no transform(). Bake the matrix into their
  // recorded points instead. Probing the backing object rather than the node's
  // params matters: solid-producing nodes also carry point arrays, and matching
  // on those diverted real solids into the profile path untransformed.
  if (typeof (solid as { transform?: unknown }).transform !== 'function') {
    return transformProfileNode(input, matrix, input);
  }
  const next = solid.transform(matrix);
  const stretch = Math.max(...[0, 4, 8].map((i) => Math.hypot(...matrix.slice(i, i + 3))));
  const meshTolerance = stretch * input.meshTolerance;
  return wrap(next, { ...makeNode(op, params, [input]), meshTolerance });
}

export function translate(shape: KernelShape, x: number, y: number, z: number): KernelShape {
  const s = asShape(shape);
  return applyMatrix(
    unwrap(s),
    translationMatrix(x, y, z),
    'translateShape',
    { x, y, z },
    nodeOf(s)
  );
}

export function rotate(
  shape: KernelShape,
  angle: number,
  axis: Vec3 = [0, 0, 1],
  center: Vec3 = [0, 0, 0]
): KernelShape {
  const s = asShape(shape);
  return applyMatrix(
    unwrap(s),
    rotationMatrix(angle, axis, center),
    'rotateShape',
    { angle, axis, center },
    nodeOf(s)
  );
}

export function mirror(shape: KernelShape, origin: Vec3, normal: Vec3): KernelShape {
  const s = asShape(shape);
  return applyMatrix(
    unwrap(s),
    mirrorMatrix(origin, normal),
    'mirrorShape',
    { origin, normal },
    nodeOf(s)
  );
}

export function scale(shape: KernelShape, center: Vec3, factor: number): KernelShape {
  const s = asShape(shape);
  return applyMatrix(
    unwrap(s),
    scaleMatrix(center, factor),
    'scaleShape',
    { center, factor },
    nodeOf(s)
  );
}

export function transform(shape: KernelShape, trsf: KernelType): KernelShape {
  if (!Array.isArray(trsf) || trsf.length !== 16) {
    throw new Error('manifold: transform expects a 16-element column-major matrix');
  }
  const s = asShape(shape);
  return applyMatrix(unwrap(s), trsf as Mat4, 'transformShape', { matrix: [...trsf] }, nodeOf(s));
}

export function generalTransform(
  shape: KernelShape,
  linear: Mat3,
  translation: Vec3,
  isOrthogonal: boolean
): KernelShape {
  const s = asShape(shape);
  return applyMatrix(
    unwrap(s),
    affineMatrix(linear, translation),
    'generalTransform',
    { linear, translation, isOrthogonal },
    nodeOf(s)
  );
}

export function generalTransformNonOrthogonal(
  shape: KernelShape,
  linear: Mat3,
  translation: Vec3
): KernelShape {
  const s = asShape(shape);
  return applyMatrix(
    unwrap(s),
    affineMatrix(linear, translation),
    'generalTransformNonOrthogonal',
    { linear, translation },
    nodeOf(s)
  );
}

export function composeTransform(
  ops: Array<
    | { type: 'translate'; x: number; y: number; z: number }
    | {
        type: 'rotate';
        angle: number;
        axis?: Vec3 | undefined;
        center?: Vec3 | undefined;
      }
  >
): { handle: KernelType; dispose: () => void } {
  let acc = identityMatrix();
  for (const o of ops) {
    // Unlike kernel `rotate` (radians), the `composeTransform` boundary is
    // degrees: the OCCT adapters convert per-op internally, so this one must
    // too or composed placements land at radian-sized angles.
    const step =
      o.type === 'translate'
        ? translationMatrix(o.x, o.y, o.z)
        : rotationMatrix((o.angle * Math.PI) / 180, o.axis ?? [0, 0, 1], o.center ?? [0, 0, 0]);
    acc = multiplyMatrix(step, acc);
  }
  return { handle: acc as KernelType, dispose: () => {} };
}

export function linearPattern(
  shape: KernelShape,
  direction: [number, number, number],
  spacing: number,
  count: number
): KernelShape[] {
  const results: KernelShape[] = [];
  for (let i = 0; i < count; i++) {
    const offset = spacing * i;
    results.push(
      translate(shape, direction[0] * offset, direction[1] * offset, direction[2] * offset)
    );
  }
  return results;
}

export function circularPattern(
  shape: KernelShape,
  center: [number, number, number],
  axis: [number, number, number],
  angleStep: number,
  count: number
): KernelShape[] {
  const results: KernelShape[] = [];
  for (let i = 0; i < count; i++) {
    // `circularPattern` receives degrees (matching the OCCT adapters); kernel
    // `rotate` expects radians.
    results.push(rotate(shape, (angleStep * i * Math.PI) / 180, axis, center));
  }
  return results;
}

export function gridPattern(
  module: ManifoldModule,
  shape: KernelShape,
  directionX: [number, number, number],
  directionY: [number, number, number],
  spacingX: number,
  spacingY: number,
  countX: number,
  countY: number
): KernelShape {
  const s = asShape(shape);
  const solids: ManifoldSolid[] = [];
  const inputs: OpNode[] = [];
  for (let ix = 0; ix < countX; ix++) {
    for (let iy = 0; iy < countY; iy++) {
      const ox = directionX[0] * spacingX * ix + directionY[0] * spacingY * iy;
      const oy = directionX[1] * spacingX * ix + directionY[1] * spacingY * iy;
      const oz = directionX[2] * spacingX * ix + directionY[2] * spacingY * iy;
      solids.push(unwrap(s).transform(translationMatrix(ox, oy, oz)));
      inputs.push(nodeOf(s));
    }
  }
  const fused = solids.length === 1 ? solids[0] : module.Manifold.union(solids);
  return wrap(
    fused,
    makeNode('gridPattern', { directionX, directionY, spacingX, spacingY, countX, countY }, inputs)
  );
}

export function transformBatch(entries: TransformEntry[]): KernelShape[] {
  return entries.map((e) => {
    switch (e.type) {
      case 'translate':
        return translate(e.shape, e.x, e.y, e.z);
      case 'rotate':
        // Batch entries carry degrees (the OCCT adapters convert per-entry).
        return rotate(e.shape, (e.angle * Math.PI) / 180, e.axis, e.center);
      case 'scale':
        return scale(e.shape, e.center, e.factor);
      case 'mirror':
        return mirror(e.shape, e.origin, e.normal);
    }
  });
}

export function makeTransformOps(module: ManifoldModule): KernelTransformOps {
  return {
    composeTransform,
    transform,
    // Mesh kernel: a transform bakes into the vertex buffer (no location
    // concept to share), so locate is the same operation.
    locate: transform,
    translate,
    rotate,
    mirror,
    scale,
    generalTransform,
    generalTransformNonOrthogonal,
    positionOnCurve: () => notImplemented('positionOnCurve'),
    linearPattern,
    circularPattern,
    gridPattern: (shape, dx, dy, sx, sy, cx, cy) =>
      gridPattern(module, shape, dx, dy, sx, sy, cx, cy),
    transformBatch,
  };
}

// Column-major 4x4 multiply: result = a * b (apply b first, then a).
function multiplyMatrix(a: Mat4, b: Mat4): Mat4 {
  const out = identityMatrix();
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        const aVal = a[k * 4 + row] ?? 0;
        const bVal = b[col * 4 + k] ?? 0;
        sum += aVal * bVal;
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}
