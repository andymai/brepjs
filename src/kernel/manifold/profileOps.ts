/**
 * Manifold-native B-rep-builder shims for planar profiles.
 *
 * Manifold has no wire/face topology, so brepjs's `sketch().extrude()` lowering
 * (edges -> wire -> face -> prism) otherwise dies at `makeWire`/`makeFace`. These
 * shims record the profile's 2D outline + plane frame in the op-graph so the
 * existing native `extrude`/`revolve` (which read it via `profileCrossSection`)
 * fire — turning sketch-based construction into fast mesh CSG instead of an OCCT
 * round-trip. Curves with no exact polygon (arc, circle, ellipse, bezier) are
 * sampled to a polyline at preview resolution; lines are exact.
 *
 * Edge/wire/face handles are consumed only via their op-node params (`pts`,
 * `ring`, `outline`) — never unwrapped to a real solid — so they share one inert
 * sentinel in the `manifold` slot.
 * @module
 */

import type { KernelShape } from '@/kernel/types.js';
import type { KernelAdapter } from '@/kernel/interfaces/index.js';
import { conicAxes, type ConicAxes } from '@/kernel/conicAxes.js';
import type { ManifoldModule } from './helpers.js';
import { makeNode, type OpNode } from './opGraph.js';
import { type CurveDesc, descPointAt } from './curveDesc.js';
import { wrap, nodeOf, asManifoldShape, resolveOcct } from './meshHandle.js';
import {
  add,
  cross,
  dot,
  ensureCCW,
  normalize3,
  scaleVec,
  sub,
  length3,
  type Vec2,
  type Vec3,
} from './approximations.js';

/** Smallest full-circle segment count, and the count when the kernel exposes no quality fn. */
const FULL_CIRCLE_SEGMENTS = 24;
/** Bezier sampling segments per edge. */
const BEZIER_SEGMENTS = 24;

/** Segments that a full circle of the given radius gets. */
type SegmentCount = (radius: number) => number;

/**
 * Full-circle segment count of one Manifold module. It follows the module's
 * quality setting (`getCircularSegments`), so a finer setting gives a finer
 * profile curve. FULL_CIRCLE_SEGMENTS is the lower limit: Manifold's default
 * setting gives a small circle only a few segments, and a coarse setting (such
 * as the `draft` quality) does not go below the limit either.
 */
function segmentCountOf(module: ManifoldModule): SegmentCount {
  const { getCircularSegments } = module as { getCircularSegments?: SegmentCount };
  if (typeof getCircularSegments !== 'function') return () => FULL_CIRCLE_SEGMENTS;
  return (radius) =>
    Math.max(FULL_CIRCLE_SEGMENTS, getCircularSegments(Math.max(Math.abs(radius), 1e-6)));
}

const ZERO3: Vec3 = [0, 0, 0];
const EPS_JOIN = 1e-6;
/** Points at most 1e-6 apart on each axis are the same point, so a closed outline can have a gap. */
const MAX_CLOSED_GAP = 2e-6;
/** The other kernels take a corner 1e-6 out of the plane of a wire, and refuse one at 1e-5. */
const MAX_PLANE_DISTANCE = 2e-6;

type Pts = Vec3[];

// delete() is a no-op (safe to share); isEmpty reports non-empty so isNull()
// treats the handle as a valid shape.
const PLACEHOLDER: unknown = { delete: () => {}, isEmpty: () => false };

function at3(pts: Pts, i: number): Vec3 {
  return pts[i] ?? ZERO3;
}

function arcSegments(segmentsFor: SegmentCount, angleSpan: number, radius: number): number {
  return Math.max(2, Math.ceil((Math.abs(angleSpan) / (2 * Math.PI)) * segmentsFor(radius)));
}

/** Sample an arc of an ellipse, or of a circle when the two radii are the same. */
function sampleArc(
  segmentsFor: SegmentCount,
  center: Vec3,
  { x, y }: { x: Vec3; y: Vec3 },
  [rx, ry]: Vec2,
  startAngle: number,
  endAngle: number
): Pts {
  const span = endAngle - startAngle;
  const segs = arcSegments(segmentsFor, span, Math.max(rx, ry));
  return Array.from({ length: segs + 1 }, (_, i) => {
    const a = startAngle + (span * i) / segs;
    return add(center, add(scaleVec(x, rx * Math.cos(a)), scaleVec(y, ry * Math.sin(a))));
  });
}

/** Circular arc through three points, sampled as a polyline p1..p2..p3. */
function circleFrom3(segmentsFor: SegmentCount, p1: Vec3, p2: Vec3, p3: Vec3): Pts {
  const v1 = sub(p2, p1);
  const v2 = sub(p3, p1);
  const n = cross(v1, v2);
  if (length3(n) < 1e-12) return [p1, p2, p3]; // collinear → straight polyline
  const nn = normalize3(n);
  const b = dot(v1, v1);
  const c = dot(v2, v2);
  const d = dot(v1, v2);
  const denom = 2 * (b * c - d * d);
  if (Math.abs(denom) < 1e-18) return [p1, p2, p3];
  const s = (c * (b - d)) / denom;
  const t = (b * (c - d)) / denom;
  const center = add(p1, add(scaleVec(v1, s), scaleVec(v2, t)));
  const radius = length3(sub(p1, center));
  const x = normalize3(sub(p1, center));
  const y = normalize3(cross(nn, x));
  const angleOf = (p: Vec3): number => Math.atan2(dot(sub(p, center), y), dot(sub(p, center), x));
  let a3 = angleOf(p3);
  if (a3 < 0) a3 += 2 * Math.PI;
  const pts = sampleArc(segmentsFor, center, { x, y }, [radius, radius], 0, a3);
  // The center of a very flat arc is so far away that its end samples miss the next edge.
  return [p1, ...pts.slice(1, -1), p3];
}

/** De Casteljau sampling of a Bezier of arbitrary degree. */
function sampleBezier(points: Pts): Pts {
  const out: Pts = [];
  for (let i = 0; i <= BEZIER_SEGMENTS; i++) {
    const t = i / BEZIER_SEGMENTS;
    const tmp = points.map((p) => [...p] as Vec3);
    for (let k = 1; k < tmp.length; k++) {
      for (let j = 0; j < tmp.length - k; j++) {
        const a = at3(tmp, j);
        const bnext = at3(tmp, j + 1);
        tmp[j] = [
          a[0] * (1 - t) + bnext[0] * t,
          a[1] * (1 - t) + bnext[1] * t,
          a[2] * (1 - t) + bnext[2] * t,
        ];
      }
    }
    out.push(at3(tmp, 0));
  }
  return out;
}

/** Newell's method: area-weighted normal of a (possibly non-convex) planar ring, with twice its area. */
export function areaNormal(ring: Pts): Vec3 {
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = at3(ring, i);
    const b = at3(ring, (i + 1) % ring.length);
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [nx, ny, nz];
}

/** The areas of loops in opposite directions can cancel. Then the first loop gives the normal. */
function ringNormal(ring: Pts): Vec3 {
  const start = at3(ring, 0);
  const firstLoop = ring.slice(0, ring.findIndex((p, i) => i > 0 && coincident(p, start)) + 1);
  const first = areaNormal(firstLoop);
  const all = areaNormal(ring);
  const n = length3(all) > 1e-9 * length3(first) ? all : first;
  return length3(n) < 1e-12 ? [0, 0, 1] : normalize3(n);
}

/** The point for which `measure` gives the largest value. */
function farthest(points: Pts, measure: (p: Vec3) => number): Vec3 {
  let best = at3(points, 0);
  let largest = -Infinity;
  for (const p of points) {
    const value = measure(p);
    if (value > largest) {
      largest = value;
      best = p;
    }
  }
  return best;
}

/**
 * Says if all points are in one plane. Three points far apart give the plane, because the area
 * normal of `ringNormal` is zero for two equal loops that cancel. The first of the three is the
 * farthest from the center, because the start of the ring can be near the others, and the plane is
 * then not exact. Points on one line are planar.
 */
function isPlanarRing(ring: Pts): boolean {
  if (ring.length < 3) return false;
  const center = scaleVec(ring.reduce(add, ZERO3), 1 / ring.length);
  const origin = farthest(ring, (p) => length3(sub(p, center)));
  const axis = normalize3(
    sub(
      farthest(ring, (p) => length3(sub(p, origin))),
      origin
    )
  );
  const normalTo = (p: Vec3): Vec3 => cross(axis, sub(p, origin));
  const normal = normalTo(farthest(ring, (p) => length3(normalTo(p))));
  if (length3(normal) <= MAX_PLANE_DISTANCE) return true;
  const unit = normalize3(normal);
  return ring.every((p) => Math.abs(dot(sub(p, origin), unit)) <= MAX_PLANE_DISTANCE);
}

function coincident(a: Vec3, b: Vec3): boolean {
  // The first comparison is only for speed: the search for an order compares each pair of edges.
  return Math.abs(a[0] - b[0]) < EPS_JOIN && length3(sub(a, b)) < EPS_JOIN;
}

function hasGap(from: Vec3, to: Vec3): boolean {
  return length3(sub(from, to)) > MAX_CLOSED_GAP;
}

function endOf(pts: Pts): Vec3 {
  return at3(pts, pts.length - 1);
}

function touches(pts: Pts, p: Vec3): boolean {
  return coincident(at3(pts, 0), p) || coincident(endOf(pts), p);
}

interface Chain {
  path: Pts;
  /** The index in `path` of each point that a gap separates from the point before it. */
  gaps: number[];
}

/** What a wire node records. The ring does not have its start point again at its end. */
export interface WireParams {
  ring?: Pts;
  closed?: boolean;
  gaps?: number[];
  /** Says if the ring of a wire with gaps ends at its start point. Without gaps, `closed` says it. */
  endsMeet?: boolean;
}

function splitAtGaps(path: Pts, gaps: number[] = []): Pts[] {
  return [0, ...gaps].map((start, i) => path.slice(start, gaps[i]));
}

/** The points of each piece between two gaps of a wire. */
export function wirePolylines({ ring = [], closed, gaps, endsMeet = closed }: WireParams): Pts[] {
  return splitAtGaps(endsMeet ? [...ring, ...ring.slice(0, 1)] : ring, gaps);
}

/**
 * The ring of a wire as one outline. The outline goes from loop to loop, and then back the same way,
 * so the lines between the loops enclose no area.
 */
function outlineRing({ ring = [], gaps = [], endsMeet }: WireParams): Pts {
  const starts = gaps.slice(0, -1).map((gap) => at3(ring, gap));
  // The last loop is then not closed in the ring, because it ends at the first point.
  if (endsMeet && starts.length > 0) starts.push(at3(ring, 0));
  return [...ring, ...starts.reverse()];
}

/** Chain edge polylines head-to-tail in the given order (flipping as needed). */
function chainInOrder([first = [], ...rest]: Pts[]): Chain {
  const path = [...first];
  const gaps: number[] = [];
  for (const pts of rest) {
    const end = endOf(path);
    const startsAtEnd = coincident(at3(pts, 0), end);
    const flips = !startsAtEnd && coincident(endOf(pts), end);
    const next = flips ? [...pts].reverse() : pts;
    if (hasGap(end, at3(next, 0))) gaps.push(path.length);
    path.push(...next.slice(startsAtEnd || flips ? 1 : 0));
  }
  return { path, gaps };
}

/**
 * Put edge polylines in an order in which each one starts where the last one ends (flipping as
 * needed). A path that comes back to a corner takes in the loops that it left out there. At a corner
 * with a choice, only the given directions say which side is the inside, so a flip gives no order.
 */
function joinOrder(edgePts: Pts[]): { order: Pts[]; flips: boolean } | undefined {
  const isLoose = (p: Vec3, own: number): boolean =>
    edgePts.every((pts, i) => i === own || !touches(pts, p));
  const looseStart = edgePts.findIndex((pts, i) => isLoose(at3(pts, 0), i));
  const looseEnd = edgePts.findIndex((pts, i) => isLoose(endOf(pts), i));
  let flips = looseStart < 0 && looseEnd >= 0;
  let choices = false;
  const first = Math.max(flips ? looseEnd : looseStart, 0);
  const rest = edgePts.filter((_, i) => i !== first);
  const trail = edgePts.slice(first, first + 1).map((pts) => (flips ? [...pts].reverse() : pts));
  const order: Pts[] = [];
  for (let last = trail.at(-1); last; last = trail.at(-1)) {
    const end = endOf(last);
    const joining = rest.filter((pts) => touches(pts, end));
    const straight = joining.find((pts) => coincident(at3(pts, 0), end));
    const next = straight ?? joining[0];
    if (!next) {
      order.unshift(last);
      trail.pop();
      continue;
    }
    choices ||= joining.length > 1;
    flips ||= !straight;
    rest.splice(rest.indexOf(next), 1);
    trail.push(straight ?? [...next].reverse());
  }
  return rest.length > 0 || (flips && choices) ? undefined : { order, flips };
}

/** The chain without a gap that another order or a flip of the first polyline gives. */
function joinedChain(edgePts: Pts[]): Chain | undefined {
  const joined = joinOrder(edgePts);
  if (joined && !joined.flips) return chainInOrder(joined.order);
  const [first = [], ...rest] = edgePts;
  const flipped = chainInOrder([[...first].reverse(), ...rest]);
  return flipped.gaps.length === 0 ? flipped : joined && chainInOrder(joined.order);
}

/** Says if each piece between two gaps ends at its start point. */
function hasClosedPieces({ path, gaps }: Chain): boolean {
  return splitAtGaps(path, gaps).every((p) => p.length > 1 && !hasGap(at3(p, 0), endOf(p)));
}

/** Chain edge polylines into one path. `ring` is the path without a second start point. */
function chainEdges(edgePts: Pts[]): Chain & { ring: Pts; endsMeet: boolean; closed: boolean } {
  const pieces = edgePts.filter((pts) => pts.length > 0);
  const given = chainInOrder(pieces);
  const inOrder = given.gaps.length === 0 || hasClosedPieces(given);
  const chain = inOrder ? given : (joinedChain(pieces) ?? given);
  const { path } = chain;
  const endsMeet = path.length > 1 && coincident(at3(path, 0), endOf(path));
  const ring = endsMeet ? path.slice(0, -1) : path;
  return { ...chain, ring, endsMeet, closed: hasClosedPieces(chain) };
}

/** Project a planar 3D ring onto its own plane → 2D outline + world frame. */
function frameFromRing(ring: Pts): { outline: Vec2[]; origin: Vec3; xAxis: Vec3; yAxis: Vec3 } {
  const normal = ringNormal(ring);
  const origin = at3(ring, 0);
  let xAxis = ring.length > 1 ? normalize3(sub(at3(ring, 1), origin)) : conicAxes(normal).x;
  xAxis = normalize3(sub(xAxis, scaleVec(normal, dot(xAxis, normal))));
  if (length3(xAxis) < 1e-9) xAxis = conicAxes(normal).x;
  const yAxis = normalize3(cross(normal, xAxis));
  const outline: Vec2[] = ensureCCW(
    ring.map((p) => {
      const rel = sub(p, origin);
      return [dot(rel, xAxis), dot(rel, yAxis)] as Vec2;
    })
  );
  return { outline, origin, xAxis, yAxis };
}

/** The closed wire through the points of a flat ring. */
export function wireFromRing(ring: Pts): KernelShape {
  const params = { ring, closed: true, ...frameFromRing(ring) };
  return wrap(PLACEHOLDER, makeNode('profileWire', params, [])) as KernelShape;
}

const OCCT_CURVE_SEGMENTS = 12;

/** Sample an OCCT edge into a polyline (line → endpoints, curve → OCCT_CURVE_SEGMENTS). */
function sampleOcctEdge(occt: KernelAdapter, edge: KernelShape): Pts {
  const [t0, t1] = occt.curveParameters(edge);
  let segs = OCCT_CURVE_SEGMENTS;
  try {
    if (occt.curveType(edge) === 'LINE') segs = 1;
  } catch {
    /* unknown curve type → fall back to dense sampling */
  }
  const pts: Pts = [];
  for (let i = 0; i <= segs; i++) {
    pts.push(occt.curvePointAtParam(edge, t0 + ((t1 - t0) * i) / segs));
  }
  return pts;
}

/** Discretize an OCCT wire (from the 2D-delegated blueprint path) into a ring. */
function discretizeOcctWire(occt: KernelAdapter, wire: KernelShape): Pts {
  const edges = occt.iterShapes(wire, 'edge');
  return chainEdges(edges.map((e) => sampleOcctEdge(occt, e))).ring;
}

export interface ProfileBuilders {
  makeVertex(x: number, y: number, z: number): KernelShape;
  makeLineEdge(p1: Vec3, p2: Vec3): KernelShape;
  makeCircleEdge(center: Vec3, normal: Vec3, radius: number): KernelShape;
  makeCircleArc(
    center: Vec3,
    normal: Vec3,
    radius: number,
    startAngle: number,
    endAngle: number
  ): KernelShape;
  makeArcEdge(p1: Vec3, p2: Vec3, p3: Vec3): KernelShape;
  makeEllipseEdge(
    center: Vec3,
    normal: Vec3,
    majorRadius: number,
    minorRadius: number,
    xDir?: Vec3
  ): KernelShape;
  makeEllipseArc(
    center: Vec3,
    normal: Vec3,
    majorRadius: number,
    minorRadius: number,
    startAngle: number,
    endAngle: number,
    xDir?: Vec3
  ): KernelShape;
  makeBezierEdge(points: Vec3[]): KernelShape;
  makeTangentArc(startPoint: Vec3, startTangent: Vec3, endPoint: Vec3): KernelShape;
  makeHelixWire(
    pitch: number,
    height: number,
    radius: number,
    center?: Vec3,
    direction?: Vec3,
    leftHanded?: boolean
  ): KernelShape;
  makeWire(edges: KernelShape[]): KernelShape;
  makeWireFromMixed(items: KernelShape[]): KernelShape;
  makeFace(wire: KernelShape, planar?: boolean): KernelShape;
  addHolesInFace(face: KernelShape, holeWires: KernelShape[]): KernelShape;
  makePolygonFace(points: Vec3[]): KernelShape;
}

export function makeProfileBuilders(module: ManifoldModule): ProfileBuilders {
  const segmentsFor = segmentCountOf(module);

  function edge(pts: Pts, curve?: CurveDesc): KernelShape {
    const params = curve ? { pts, curve } : { pts };
    return wrap(PLACEHOLDER, makeNode('profileEdge', params, [])) as KernelShape;
  }

  /** An edge that is a full ellipse, a full circle, or a part of one. */
  function conicEdge(
    center: Vec3,
    { x, y }: ConicAxes,
    [rx, ry]: Vec2,
    a0 = 0,
    a1 = 2 * Math.PI
  ): KernelShape {
    const pts = sampleArc(segmentsFor, center, { x, y }, [rx, ry], a0, a1);
    return edge(pts, { k: 'conic', center, x, y, rx, ry, a0, a1 });
  }

  /** Analytic conic descriptor for the circle through three points (or null if collinear). */
  function conicDescFrom3(p1: Vec3, p2: Vec3, p3: Vec3): CurveDesc | undefined {
    const v1 = sub(p2, p1);
    const v2 = sub(p3, p1);
    const n = cross(v1, v2);
    if (length3(n) < 1e-12) return undefined;
    const nn = normalize3(n);
    const b = dot(v1, v1);
    const c = dot(v2, v2);
    const dd = dot(v1, v2);
    const denom = 2 * (b * c - dd * dd);
    if (Math.abs(denom) < 1e-18) return undefined;
    const s = (c * (b - dd)) / denom;
    const t = (b * (c - dd)) / denom;
    const center = add(p1, add(scaleVec(v1, s), scaleVec(v2, t)));
    const radius = length3(sub(p1, center));
    const x = normalize3(sub(p1, center));
    const y = normalize3(cross(nn, x));
    let a1 = Math.atan2(dot(sub(p3, center), y), dot(sub(p3, center), x));
    if (a1 < 0) a1 += 2 * Math.PI;
    return { k: 'conic', center, x, y, rx: radius, ry: radius, a0: 0, a1 };
  }

  // Edge/wire handles carry `pts`/`ring`; OCCT shapes (2D-delegated blueprint
  // path) are discretized via the registered OCCT kernel.
  function polylinesOf(shape: KernelShape): Pts[] {
    const ms = asManifoldShape(shape);
    if (ms) {
      const params = (ms.node as { params?: WireParams & { pts?: Pts } }).params;
      return params?.ring ? wirePolylines(params) : [params?.pts ?? []];
    }
    const occt = resolveOcct();
    return occt ? [sampleOcctEdge(occt, shape)] : [];
  }

  function inputNodes(items: KernelShape[]): OpNode[] {
    const nodes: OpNode[] = [];
    for (const it of items) {
      const ms = asManifoldShape(it);
      if (ms) nodes.push(nodeOf(ms));
    }
    return nodes;
  }

  function wireFrom(items: KernelShape[]): KernelShape {
    const { gaps, ring, endsMeet, closed } = chainEdges(items.flatMap((e) => polylinesOf(e)));
    const params: WireParams = { ring, closed, ...(gaps.length > 0 && { gaps, endsMeet }) };
    // Record the projected 2D outline + frame on the wire too, so loft/sweep
    // (which read profileCrossSection from a wire, not a face) work directly.
    const frame = ring.length >= 3 ? frameFromRing(outlineRing(params)) : undefined;
    return wrap(
      PLACEHOLDER,
      makeNode('profileWire', { ...params, ...frame }, inputNodes(items))
    ) as KernelShape;
  }

  function faceFromRing(ring: Pts, input?: OpNode): KernelShape {
    const { outline, origin, xAxis, yAxis } = frameFromRing(ring);
    return wrap(
      PLACEHOLDER,
      makeNode('profileFace', { outline, origin, xAxis, yAxis }, input ? [input] : [])
    ) as KernelShape;
  }

  /**
   * A profile face is flat, so a wire that is not planar gives an error in each mode of
   * `makeFace`. `isPlanarWire()` and `face()` need this error.
   */
  function makeFace(wire: KernelShape): KernelShape {
    const ms = asManifoldShape(wire);
    let ring = outlineRing((ms?.node as { params?: WireParams } | undefined)?.params ?? {});
    if (ring.length < 3) {
      // OCCT wire from the 2D-delegated blueprint path → discretize its edges.
      const occt = resolveOcct();
      ring = occt ? discretizeOcctWire(occt, wire) : [];
    }
    if (!isPlanarRing(ring)) {
      throw new Error('manifold: makeFace: the wire is not planar, or has fewer than three points');
    }
    return faceFromRing(ring, ms ? nodeOf(ms) : undefined);
  }

  interface FaceParams {
    outline?: Vec2[];
    holes?: Vec2[][];
    origin?: Vec3;
    xAxis?: Vec3;
    yAxis?: Vec3;
  }

  function addHolesInFace(face: KernelShape, holeWires: KernelShape[]): KernelShape {
    const fms = asManifoldShape(face);
    const fp = (fms?.node as { params?: FaceParams } | undefined)?.params ?? {};
    const origin = fp.origin ?? ZERO3;
    const xAxis = fp.xAxis ?? [1, 0, 0];
    const yAxis = fp.yAxis ?? [0, 1, 0];
    const project = (p: Vec3): Vec2 => {
      const rel = sub(p, origin);
      return [dot(rel, xAxis), dot(rel, yAxis)];
    };
    const newHoles: Vec2[][] = [];
    for (const hw of holeWires) {
      const hms = asManifoldShape(hw);
      let ring: Pts;
      if (hms) {
        ring = outlineRing((hms.node as { params?: WireParams }).params ?? {});
      } else {
        const occt = resolveOcct();
        ring = occt ? discretizeOcctWire(occt, hw) : [];
      }
      if (ring.length >= 3) newHoles.push(ring.map(project));
    }
    const holes = [...(fp.holes ?? []), ...newHoles];
    const inputs = fms ? [nodeOf(fms), ...inputNodes(holeWires)] : inputNodes(holeWires);
    return wrap(
      PLACEHOLDER,
      makeNode('profileFace', { outline: fp.outline ?? [], holes, origin, xAxis, yAxis }, inputs)
    ) as KernelShape;
  }

  return {
    makeVertex: (x, y, z) => edge([[x, y, z]]),
    makeLineEdge: (p1, p2) => edge([p1, p2], { k: 'line', p1, p2 }),
    makeCircleEdge: (center, normal, radius) =>
      conicEdge(center, conicAxes(normal), [radius, radius]),
    makeCircleArc: (center, normal, radius, startAngle, endAngle) =>
      conicEdge(center, conicAxes(normal), [radius, radius], startAngle, endAngle),
    makeArcEdge: (p1, p2, p3) =>
      edge(circleFrom3(segmentsFor, p1, p2, p3), conicDescFrom3(p1, p2, p3)),
    makeEllipseEdge: (center, normal, majorRadius, minorRadius, xDir) =>
      conicEdge(center, conicAxes(normal, xDir), [majorRadius, minorRadius]),
    makeEllipseArc: (center, normal, majorRadius, minorRadius, startAngle, endAngle, xDir) =>
      conicEdge(center, conicAxes(normal, xDir), [majorRadius, minorRadius], startAngle, endAngle),
    makeBezierEdge: (points) =>
      edge(sampleBezier(points), { k: 'bezier', points: points.map((p) => [...p]) }),
    // Tangent arcs are rare in gridfinity profiles; approximate as a chord for
    // now (TODO: sample the true tangent-constrained arc when a profile needs it).
    makeTangentArc: (startPoint, _startTangent, endPoint) =>
      edge([startPoint, endPoint], { k: 'line', p1: startPoint, p2: endPoint }),
    makeHelixWire: (
      pitch,
      height,
      radius,
      center = [0, 0, 0],
      direction = [0, 0, 1],
      leftHanded = false
    ) => {
      const { normal: axis, x, y: y0 } = conicAxes(direction);
      const y = leftHanded ? scaleVec(y0, -1) : y0;
      const turns = pitch !== 0 ? height / pitch : 0;
      const desc: CurveDesc = { k: 'helix', center, axis, x, y, radius, pitch, turns };
      const segs = Math.max(8, Math.ceil(turns * FULL_CIRCLE_SEGMENTS));
      const pts: Pts = [];
      for (let i = 0; i <= segs; i++) {
        pts.push(descPointAt(desc, (2 * Math.PI * turns * i) / segs));
      }
      return edge(pts, desc);
    },
    makeWire: (edges) => wireFrom(edges),
    makeWireFromMixed: (items) => wireFrom(items),
    makeFace,
    addHolesInFace,
    makePolygonFace: (points) => faceFromRing(points),
  };
}
