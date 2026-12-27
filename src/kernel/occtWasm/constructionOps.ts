/**
 * Shape construction (builder) operations for the occt-wasm adapter.
 *
 * @module
 */

import type {
  FillBoundaryEdge,
  FillSurfaceOptions,
  NurbsSurfaceInput,
} from '@/kernel/interfaces/builderOps.js';
import type { KernelShape, KernelType } from '@/kernel/types.js';
import type { OcctKernelWasm, OcctWasmModule } from './occtWasmTypes.js';
import {
  handle,
  isOcctWasmHandle,
  makeVecDouble,
  makeVecInt,
  makeVecU32,
  noop,
  unwrap,
  wrapResult,
} from './helpers.js';

export function makeVertex(k: OcctKernelWasm, x: number, y: number, z: number): KernelShape {
  return handle('vertex', k.makeVertex(x, y, z));
}

export function makeEdge(_k: OcctKernelWasm, curve: KernelType): KernelShape {
  if (isOcctWasmHandle(curve)) {
    throw new Error('occt-wasm: makeEdge from curve handle is not implemented');
  }
  throw new Error('occt-wasm: makeEdge is not implemented');
}

export function makeWire(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  edges: KernelShape[]
): KernelShape {
  const vec = makeVecU32(Module, edges.map(unwrap));
  try {
    return handle('wire', k.makeWire(vec));
  } finally {
    vec.delete();
  }
}

export function makeWireFromMixed(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  items: KernelShape[]
): KernelShape {
  // The native makeWire casts every input to TopoDS::Edge, so a wire input
  // throws. Explode each item to its edges first (an edge yields itself),
  // which lets a mix of edges and wires assemble into one wire.
  const edgeIds: number[] = [];
  const inputIds = new Set(items.map((it) => unwrap(it)));
  for (const item of items) {
    const sub = k.getSubShapes(unwrap(item), 'edge');
    try {
      const n = sub.size();
      for (let i = 0; i < n; i++) edgeIds.push(sub.get(i));
    } finally {
      sub.delete();
    }
  }
  const vec = makeVecU32(Module, edgeIds);
  try {
    return handle('wire', k.makeWire(vec));
  } finally {
    vec.delete();
    // getSubShapes copies each edge into its own arena slot; makeWire shares
    // their refcounted TShape, so release the copies once it has consumed them.
    // Skip any id that is an input itself (getSubShapes yields an edge as-is).
    for (const id of edgeIds) if (!inputIds.has(id)) k.release(id);
  }
}

export function makeFace(k: OcctKernelWasm, wire: KernelShape, _planar?: boolean): KernelShape {
  return handle('face', k.makeFace(unwrap(wire)));
}

export function makeLineEdge(
  k: OcctKernelWasm,
  p1: [number, number, number],
  p2: [number, number, number]
): KernelShape {
  return handle('edge', k.makeLineEdge(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]));
}

export function makeCircleEdge(
  k: OcctKernelWasm,
  center: [number, number, number],
  normal: [number, number, number],
  radius: number
): KernelShape {
  return handle(
    'edge',
    k.makeCircleEdge(center[0], center[1], center[2], normal[0], normal[1], normal[2], radius)
  );
}

export function makeCircleArc(
  k: OcctKernelWasm,
  center: [number, number, number],
  normal: [number, number, number],
  radius: number,
  startAngle: number,
  endAngle: number
): KernelShape {
  return handle(
    'edge',
    k.makeCircleArc(
      center[0],
      center[1],
      center[2],
      normal[0],
      normal[1],
      normal[2],
      radius,
      startAngle,
      endAngle
    )
  );
}

export function makeArcEdge(
  k: OcctKernelWasm,
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number]
): KernelShape {
  return handle(
    'edge',
    k.makeArcEdge(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2])
  );
}

type Vec3 = [number, number, number];

function rawEllipse(k: OcctKernelWasm, center: Vec3, normal: Vec3, major: number, minor: number) {
  return k.makeEllipseEdge(...center, ...normal, major, minor);
}

/** Where OCCT puts the major axis for `normal` alone: the direction to parameter 0. */
function defaultMajorAxis(k: OcctKernelWasm, ellipseId: number, center: Vec3): Vec3 {
  const vertices = k.getSubShapes(ellipseId, 'vertex');
  try {
    const p = k.vertexPosition(vertices.get(0));
    try {
      return [p.get(0) - center[0], p.get(1) - center[1], p.get(2) - center[2]];
    } finally {
      p.delete();
    }
  } finally {
    for (let i = 0; i < vertices.size(); i++) k.release(vertices.get(i));
    vertices.delete();
  }
}

/** Angle about `normal` that turns `from` onto `xDir` projected into the ellipse plane. */
function angleToXDir(from: Vec3, normal: Vec3, xDir: Vec3): number {
  const nLen = Math.hypot(...normal);
  const n = normal.map((v) => v / nLen) as Vec3;
  const along = xDir[0] * n[0] + xDir[1] * n[1] + xDir[2] * n[2];
  const xp = xDir.map((v, i) => v - along * (n[i] ?? 0)) as Vec3;
  if (Math.hypot(...xp) < 1e-12 * Math.max(1, Math.hypot(...xDir))) {
    throw new Error('occt-wasm: ellipse xDir is parallel to the normal');
  }
  const cross: Vec3 = [
    from[1] * xp[2] - from[2] * xp[1],
    from[2] * xp[0] - from[0] * xp[2],
    from[0] * xp[1] - from[1] * xp[0],
  ];
  const sin = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2];
  const cos = from[0] * xp[0] + from[1] * xp[1] + from[2] * xp[2];
  return Math.atan2(sin, cos);
}

/** Rotate `id` about the ellipse axis, releasing it; returns the rotated id. */
function turnAboutAxis(k: OcctKernelWasm, id: number, center: Vec3, normal: Vec3, angle: number) {
  if (Math.abs(angle) < 1e-12) return id;
  try {
    return k.rotate(id, ...center, ...normal, angle);
  } finally {
    k.release(id);
  }
}

/*
 * The raw makeEllipseEdge/makeEllipseArc take no xDir; OCCT picks the major
 * axis from the normal. occt-wasm 5.8 adds makeEllipseArcOriented; on older
 * builds (and for a whole ellipse) the shape is built in OCCT's frame and
 * turned about its axis, which keeps the analytic ellipse.
 */
export function makeEllipseEdge(
  k: OcctKernelWasm,
  center: Vec3,
  normal: Vec3,
  majorRadius: number,
  minorRadius: number,
  xDir?: Vec3
): KernelShape {
  const id = rawEllipse(k, center, normal, majorRadius, minorRadius);
  if (!xDir) return handle('edge', id);
  let angle: number;
  try {
    angle = angleToXDir(defaultMajorAxis(k, id, center), normal, xDir);
  } catch (e) {
    k.release(id);
    throw e;
  }
  return handle('edge', turnAboutAxis(k, id, center, normal, angle));
}

export function makeEllipseArc(
  k: OcctKernelWasm,
  center: Vec3,
  normal: Vec3,
  majorRadius: number,
  minorRadius: number,
  startAngle: number,
  endAngle: number,
  xDir?: Vec3
): KernelShape {
  const arc = () =>
    k.makeEllipseArc(...center, ...normal, majorRadius, minorRadius, startAngle, endAngle);
  if (!xDir) return handle('edge', arc());
  if (k.makeEllipseArcOriented) {
    return handle(
      'edge',
      k.makeEllipseArcOriented(
        ...center,
        ...normal,
        ...xDir,
        majorRadius,
        minorRadius,
        startAngle,
        endAngle
      )
    );
  }
  const probe = rawEllipse(k, center, normal, majorRadius, minorRadius);
  let angle: number;
  try {
    angle = angleToXDir(defaultMajorAxis(k, probe, center), normal, xDir);
  } finally {
    k.release(probe);
  }
  return handle('edge', turnAboutAxis(k, arc(), center, normal, angle));
}

export function makeBezierEdge(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  points: [number, number, number][]
): KernelShape {
  const flat: number[] = [];
  for (const p of points) flat.push(p[0], p[1], p[2]);
  const vec = makeVecDouble(Module, flat);
  try {
    return handle('edge', k.makeBezierEdge(vec));
  } finally {
    vec.delete();
  }
}

export function makeTangentArc(
  k: OcctKernelWasm,
  startPoint: [number, number, number],
  startTangent: [number, number, number],
  endPoint: [number, number, number]
): KernelShape {
  const [x1, y1, z1] = startPoint;
  const [tx, ty, tz] = startTangent;
  const [x2, y2, z2] = endPoint;
  return handle('edge', k.makeTangentArc(x1, y1, z1, tx, ty, tz, x2, y2, z2));
}

export function makeHelixWire(
  k: OcctKernelWasm,
  pitch: number,
  height: number,
  radius: number,
  center?: [number, number, number],
  direction?: [number, number, number],
  leftHanded = false
): KernelShape {
  const px = center ? center[0] : 0;
  const py = center ? center[1] : 0;
  const pz = center ? center[2] : 0;
  const dx = direction ? direction[0] : 0;
  const dy = direction ? direction[1] : 0;
  const dz = direction ? direction[2] : 1;
  let wireId: number;
  if (typeof k.makeHelixWireHanded === 'function') {
    wireId = k.makeHelixWireHanded(px, py, pz, dx, dy, dz, pitch, height, radius, leftHanded);
  } else if (leftHanded) {
    throw new Error('occt-wasm: a left-handed helix needs occt-wasm 4.3.0 or newer');
  } else {
    wireId = k.makeHelixWire(px, py, pz, dx, dy, dz, pitch, height, radius);
  }
  // The helix edge is built as a 2D curve on a cylindrical surface with no 3D
  // curve. BRepOffsetAPI_MakePipe/MakePipeShell require a 3D curve on the spine,
  // so without this they throw on a helix spine (#1353). Build the 3D curves so
  // the helix is sweepable, matching the opencascade.js build.
  k.buildCurves3d(wireId);
  return handle('wire', wireId);
}

export function makeCompound(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  shapes: KernelShape[]
): KernelShape {
  const vec = makeVecU32(Module, shapes.map(unwrap));
  try {
    return handle('compound', k.makeCompound(vec));
  } finally {
    vec.delete();
  }
}

export function solidFromShell(k: OcctKernelWasm, shell: KernelShape): KernelShape {
  return handle('solid', k.solidFromShell(unwrap(shell)));
}

export function buildSolidFromFaces(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  points: Array<{ x: number; y: number; z: number }>,
  faces: Array<readonly [number, number, number]>,
  tolerance: number
): KernelShape {
  // Build triangle faces, sew them, and solidify.
  const faceIds: number[] = [];
  for (const [i0, i1, i2] of faces) {
    const p0 = points[i0];
    const p1 = points[i1];
    const p2 = points[i2];
    if (!p0 || !p1 || !p2) continue;
    faceIds.push(k.buildTriFace(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z));
  }
  const vec = makeVecU32(Module, faceIds);
  try {
    const sewn0 = k.sewAndSolidify(vec, tolerance);
    const sewn = k.fixFaceOrientations(sewn0);
    // fixFaceOrientations returns a fresh slot; release the pre-fix intermediate.
    if (sewn !== sewn0) k.release(sewn0);
    return wrapResult(k, sewn);
  } finally {
    vec.delete();
    // Each buildTriFace is a fresh arena slot consumed into the sewn solid
    // (shared refcounted TShape); release the triangles once sewing is done.
    for (const id of faceIds) k.release(id);
  }
}

export function makeNonPlanarFace(k: OcctKernelWasm, wire: KernelShape): KernelShape {
  return handle('face', k.makeNonPlanarFace(unwrap(wire)));
}

/** OCCT's `BRepOffsetAPI_MakeFilling` controls, in the order the facade packs them. */
function fillParams(o: FillSurfaceOptions): number[] {
  const tuned = [
    o.degree,
    o.pointsOnCurve,
    o.iterations,
    o.tolerance,
    o.angularTolerance,
    o.maxDegree,
    o.maxSegments,
  ].some((v) => v !== undefined);
  if (!tuned) return [];
  // [degree, nbPtsOnCur, nbIter, anisotropy, tol2d, tol3d, tolAng, tolCurv, maxDeg, maxSegments]
  return [
    o.degree ?? 3,
    o.pointsOnCurve ?? 15,
    o.iterations ?? 2,
    0,
    1e-5,
    o.tolerance ?? 1e-4,
    o.angularTolerance ?? 1e-2,
    0.1,
    o.maxDegree ?? 8,
    o.maxSegments ?? 9,
  ];
}

export function fillNSided(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  boundary: readonly FillBoundaryEdge[],
  options: FillSurfaceOptions = {}
): KernelShape {
  if (typeof k.fillSurface !== 'function') {
    throw new Error('occt-wasm: fillNSided needs occt-wasm 5.12.0 or later');
  }
  const free = boundary.filter((b) => b.support === undefined);
  const supported = boundary.filter(
    (b): b is FillBoundaryEdge & { support: KernelShape } => b.support !== undefined
  );
  const vecs = [
    makeVecU32(
      Module,
      free.map((b) => unwrap(b.edge))
    ),
    makeVecU32(
      Module,
      supported.map((b) => unwrap(b.edge))
    ),
    makeVecU32(
      Module,
      supported.map((b) => unwrap(b.support))
    ),
    makeVecInt(
      Module,
      supported.map((b) => (b.continuity === 'G2' ? 2 : 1))
    ),
    makeVecU32(Module, (options.guides ?? []).map(unwrap)),
    makeVecDouble(
      Module,
      (options.points ?? []).flatMap((p) => [p[0], p[1], p[2]])
    ),
    makeVecDouble(Module, fillParams(options)),
  ] as const;
  try {
    const [freeVec, edgeVec, faceVec, orderVec, guideVec, pointVec, paramVec] = vecs;
    const init = options.initSurface === undefined ? 0 : unwrap(options.initSurface);
    return handle(
      'face',
      k.fillSurface(freeVec, edgeVec, faceVec, orderVec, guideVec, pointVec, init, paramVec)
    );
  } finally {
    for (const v of vecs) v.delete();
  }
}

export function nurbsSurface(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  data: NurbsSurfaceInput
): KernelShape {
  if (typeof k.nurbsSurface !== 'function') {
    throw new Error('occt-wasm: nurbsSurface needs occt-wasm 5.15.0 or later');
  }
  const nbU = data.poles.length;
  const nbV = data.poles[0]?.length ?? 0;
  const layout = [
    data.degreeU,
    data.degreeV,
    nbU,
    nbV,
    data.isPeriodicU === true ? 1 : 0,
    data.isPeriodicV === true ? 1 : 0,
  ];
  const vecs = [
    makeVecDouble(
      Module,
      data.poles.flatMap((row) => row.flatMap((p) => [p[0], p[1], p[2]]))
    ),
    makeVecDouble(Module, data.weights?.flat() ?? []),
    makeVecDouble(Module, [...data.knotsU]),
    makeVecDouble(Module, [...data.knotsV]),
    makeVecInt(Module, [...data.multiplicitiesU]),
    makeVecInt(Module, [...data.multiplicitiesV]),
    makeVecInt(Module, layout),
  ] as const;
  try {
    const [poles, weights, knotsU, knotsV, multsU, multsV, layoutVec] = vecs;
    return handle(
      'face',
      k.nurbsSurface(poles, weights, knotsU, knotsV, multsU, multsV, layoutVec)
    );
  } finally {
    for (const v of vecs) v.delete();
  }
}

export function edgeOnSurface(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  face: KernelShape,
  points: readonly (readonly [number, number, number])[],
  tolerance: number,
  closed: boolean
): KernelShape {
  if (typeof k.edgeOnSurface !== 'function') {
    throw new Error('occt-wasm: edgeOnSurface needs occt-wasm 5.12.0 or later');
  }
  const flat = makeVecDouble(
    Module,
    points.flatMap((p) => [p[0], p[1], p[2]])
  );
  try {
    return handle('edge', k.edgeOnSurface(unwrap(face), flat, tolerance, closed));
  } finally {
    flat.delete();
  }
}

export function addHolesInFace(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  face: KernelShape,
  holeWires: KernelShape[]
): KernelShape {
  const vec = makeVecU32(Module, holeWires.map(unwrap));
  try {
    return handle('face', k.addHolesInFace(unwrap(face), vec));
  } finally {
    vec.delete();
  }
}

export function removeHolesFromFace(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  face: KernelShape
): KernelShape {
  // C++ facade takes face + hole indices to remove. Pass all inner wire indices.
  const allWires = k.getSubShapes(unwrap(face), 'wire');
  const holeCount = (() => {
    try {
      return allWires.size() - 1; // exclude outer wire
    } finally {
      allWires.delete();
    }
  })();
  const indices: number[] = [];
  for (let i = 0; i < holeCount; i++) indices.push(i);
  const vec = makeVecInt(Module, indices);
  try {
    return handle('face', k.removeHolesFromFace(unwrap(face), vec));
  } finally {
    vec.delete();
  }
}

export function makeFaceOnSurface(
  k: OcctKernelWasm,
  surface: KernelType,
  wire: KernelShape
): KernelShape {
  // brepjs-patterns-disable: no-double-cast
  const faceId = unwrap(surface);
  return handle('face', k.makeFaceOnSurface(faceId, unwrap(wire)));
}

export function bsplineSurface(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  points: [number, number, number][],
  rows: number,
  cols: number
): KernelShape {
  const vec = new Module.VectorDouble();
  for (const [x, y, z] of points) {
    vec.push_back(x);
    vec.push_back(y);
    vec.push_back(z);
  }
  try {
    return handle('face', k.bsplineSurface(vec, rows, cols));
  } finally {
    vec.delete();
  }
}

export function triangulatedSurface(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  points: [number, number, number][],
  rows: number,
  cols: number
): KernelShape {
  const faceIds: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i00 = r * cols + c;
      const i10 = (r + 1) * cols + c;
      const i01 = r * cols + (c + 1);
      const i11 = (r + 1) * cols + (c + 1);
      const p00 = points[i00];
      const p10 = points[i10];
      const p01 = points[i01];
      const p11 = points[i11];
      if (p00 && p10 && p01) {
        faceIds.push(
          k.buildTriFace(p00[0], p00[1], p00[2], p10[0], p10[1], p10[2], p01[0], p01[1], p01[2])
        );
      }
      if (p10 && p11 && p01) {
        faceIds.push(
          k.buildTriFace(p10[0], p10[1], p10[2], p11[0], p11[1], p11[2], p01[0], p01[1], p01[2])
        );
      }
    }
  }
  const vec = makeVecU32(Module, faceIds);
  try {
    const sewn = k.sewAndSolidify(vec, 1e-3);
    let oriented: number | undefined;
    try {
      oriented = k.fixFaceOrientations(sewn);
    } finally {
      if (oriented !== sewn) k.release(sewn);
    }
    return wrapResult(k, oriented);
  } finally {
    vec.delete();
    // Each buildTriFace is a fresh arena slot consumed into the sewn surface
    // (shared refcounted TShape); release the triangles once sewing is done.
    for (const id of faceIds) k.release(id);
  }
}

export function buildTriFace(
  k: OcctKernelWasm,
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number]
): KernelShape | null {
  const id = k.buildTriFace(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  if (id === 0) return null;
  return handle('face', id);
}

export function sewAndSolidify(
  k: OcctKernelWasm,
  Module: OcctWasmModule,
  faces: KernelShape[],
  tolerance: number
): KernelShape {
  const vec = makeVecU32(Module, faces.map(unwrap));
  try {
    const sewn0 = k.sewAndSolidify(vec, tolerance);
    const sewn = k.fixFaceOrientations(sewn0);
    // fixFaceOrientations returns a fresh slot; release the pre-fix intermediate.
    // (The input `faces` are caller-owned and intentionally left untouched.)
    if (sewn !== sewn0) k.release(sewn0);
    return handle('solid', sewn);
  } finally {
    vec.delete();
  }
}

// ─── Geometric primitives (point/direction/vector/axis builders) ──────────

export function createPoint3d(x: number, y: number, z: number): KernelType {
  return { x, y, z, __type: 'point3d', delete: noop };
}

export function createDirection3d(x: number, y: number, z: number): KernelType {
  return { x, y, z, __type: 'direction3d', delete: noop };
}

export function createVector3d(x: number, y: number, z: number): KernelType {
  return { x, y, z, __type: 'vector3d', delete: noop };
}

export function createAxis1(
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number
): KernelType {
  return {
    origin: { x: cx, y: cy, z: cz },
    direction: { x: dx, y: dy, z: dz },
    __type: 'axis1',
    delete: noop,
  };
}

export function createAxis2(
  ox: number,
  oy: number,
  oz: number,
  zx: number,
  zy: number,
  zz: number,
  xx?: number,
  xy?: number,
  xz?: number
): KernelType {
  return {
    origin: { x: ox, y: oy, z: oz },
    zDir: { x: zx, y: zy, z: zz },
    xDir: xx !== undefined ? { x: xx, y: xy, z: xz } : undefined,
    __type: 'axis2',
    delete: noop,
  };
}

export function createAxis3(
  ox: number,
  oy: number,
  oz: number,
  zx: number,
  zy: number,
  zz: number,
  xx?: number,
  xy?: number,
  xz?: number
): KernelType {
  return {
    origin: { x: ox, y: oy, z: oz },
    zDir: { x: zx, y: zy, z: zz },
    xDir: xx !== undefined ? { x: xx, y: xy, z: xz } : undefined,
    __type: 'axis3',
    delete: noop,
  };
}
