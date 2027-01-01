/**
 * Wall opening cutter extraction: derives the host-local rectangular
 * `WallOpeningSpec` from a synthesized `Opening` node's cutter IR and
 * transforms, rejecting empty, non-rectangular, tilted, or partial-depth
 * cutters rather than silently diverging from the viewport cut.
 */

import { csg, err, ok, vecAdd, vecDot, vecLength, vecSub, type Result } from 'brepjs';
import type { ResolvedElement, TransformOp } from 'brepjs-families';
import { specError, type BimError } from './errors/bimError.js';
import { frameFromOps, requireFrame } from './familiesFrame.js';
import {
  IDENTITY_FRAME,
  frameFromPlacement,
  frameInverse,
  frameMul,
  frameOrigin,
  rotationFrame,
  translationFrame,
  type RigidFrame,
  type Vec3,
} from './placementFrame.js';
import type { WallSpec } from './specs/wallSpec.js';
import type { WallOpeningSpec } from './types/bimTypes.js';

export interface WallOpeningCutterInput {
  readonly host: ResolvedElement;
  readonly opening: ResolvedElement;
  readonly wall: Pick<WallSpec, 'length' | 'height' | 'thickness'>;
}

interface Cuboid {
  readonly origin: Vec3;
  readonly edges: readonly [Vec3, Vec3, Vec3];
}

interface PlacedCuboid extends Cuboid {
  readonly frame: RigidFrame;
}

interface Interval {
  readonly min: number;
  readonly max: number;
}

type Basis = readonly [Vec3, Vec3, Vec3];

/** The start of a filler along the wall, and above the floor. */
type Corner = readonly [number, number];

interface FillerBox {
  readonly corner: Corner;
  /** The geometry of the fill turns the box around, by 180 degrees along the wall. */
  readonly isTurned: boolean;
}

const DEFAULT_AXIS_X: Vec3 = [1, 0, 0];
const DEFAULT_AXIS_Z: Vec3 = [0, 0, 1];
const ALIGNMENT_TOLERANCE = 1e-6;
const THICKNESS_TOLERANCE_MM = 1e-6;
const ZERO_SNAP_TOLERANCE_MM = 1e-6;

/**
 * Derive a host-local rectangular `WallOpeningSpec` from a synthesized
 * `Opening` element's cutter geometry and host-local transforms. A cutter may
 * overshoot the wall on any side: the opening is clipped to the wall.
 */
export function extractWallOpeningSpec(
  input: WallOpeningCutterInput
): Result<WallOpeningSpec, BimError> {
  const { host, opening, wall } = input;
  if (opening.geometry.kind === 'Empty' || opening.localGeometry?.kind === 'Empty') {
    return err(
      specError(
        'FAMILIES_EMPTY_OPENING_CUTTER',
        `familiesToBim: opening '${opening.keyPath}' has an empty cutter — IFC wall openings cannot represent a zero-cut fill`
      )
    );
  }

  const basisResult = wallBasisOf(host);
  if (!basisResult.ok) return basisResult;
  const basis = basisResult.value;

  const cutterNode = opening.localGeometry ?? opening.geometry;
  const localFrameResult =
    opening.localGeometry !== undefined
      ? cutterLocalFrame(host, opening)
      : inverseHostWorldFrame(host);
  if (!localFrameResult.ok) return localFrameResult;

  const unwrapped = unwrapIrNode(cutterNode);
  if (unwrapped === null) {
    return unsupportedCutter(
      opening,
      'cutter transforms or expressions could not be resolved as a rigid rectangular opening'
    );
  }
  if (unwrapped.base.kind === 'Empty') {
    return err(
      specError(
        'FAMILIES_EMPTY_OPENING_CUTTER',
        `familiesToBim: opening '${opening.keyPath}' has an empty cutter — IFC wall openings cannot represent a zero-cut fill`
      )
    );
  }
  const rawCuboid = extractBaseCuboid(unwrapped.base);
  if (rawCuboid === null) {
    return unsupportedCutter(
      opening,
      `cutter '${unwrapped.base.kind}' is not a rectangular box — IFC wall openings require a Box or a csg.extrude of a rectangle`
    );
  }

  const totalFrame = frameMul(localFrameResult.value, unwrapped.frame);
  if (!totalFrame.ok) return totalFrame;
  const cutterCuboid = transformCuboid(rawCuboid, totalFrame.value);

  if (!isAxisAlignedToBasis(cutterCuboid.edges, basis)) {
    return unsupportedCutter(
      opening,
      'cutter is rotated out of alignment with the host wall frame — IFC wall openings must be axis-aligned to the wall'
    );
  }

  const cutterThickness = projectCuboid(cutterCuboid, basis[1]);
  const wallSpan = wallThicknessInterval(host, basis, wall.thickness);
  if (wallSpan === undefined) {
    const cutterDepth = cutterThickness.max - cutterThickness.min;
    if (cutterDepth < wall.thickness - THICKNESS_TOLERANCE_MM) {
      return unsupportedCutter(
        opening,
        `cutter is ${roundMm(cutterDepth)} mm deep in a ${roundMm(wall.thickness)} mm wall — IFC wall openings must cut through the full wall thickness`
      );
    }
  } else if (
    cutterThickness.min > wallSpan.min + THICKNESS_TOLERANCE_MM ||
    cutterThickness.max < wallSpan.max - THICKNESS_TOLERANCE_MM
  ) {
    return unsupportedCutter(
      opening,
      `cutter spans [${roundMm(cutterThickness.min)}, ${roundMm(cutterThickness.max)}] mm across a wall occupying [${roundMm(wallSpan.min)}, ${roundMm(wallSpan.max)}] mm — IFC wall openings must cut through the full wall thickness`
    );
  }

  const along = clipToWall(projectCuboid(cutterCuboid, basis[0]), wall.length);
  const vertical = clipToWall(projectCuboid(cutterCuboid, basis[2]), wall.height);
  if (
    along.max - along.min <= THICKNESS_TOLERANCE_MM ||
    vertical.max - vertical.min <= THICKNESS_TOLERANCE_MM
  ) {
    return unsupportedCutter(opening, 'cutter does not intersect the wall');
  }
  return ok({
    kind: 'WALL_OPENING',
    width: along.max - along.min,
    height: vertical.max - vertical.min,
    offsetAlongWall: along.min,
    offsetFromFloor: vertical.min,
  });
}

/**
 * Derive a fill element's host-local offsets along the wall's length and
 * height axes. A box in the solid of the fill locates the filler when it is as
 * wide and as high as the fill's `width` and `height` props and lies inside
 * `opening`, so IR transforms (`csg.translate`, `csg.rotate`) and offset
 * extrusions count. When no box qualifies (a round window, an open leaf beside
 * its opening), or when several do at different positions, the offsets come from
 * `fill.localTransforms` alone. They also do so for a door that is drawn open,
 * see {@link isDrawnOpen}.
 */
export function extractWallFillerOffsets(
  fill: ResolvedElement,
  axisX: Vec3,
  axisZ: Vec3,
  opening: WallOpeningSpec
): { readonly offsetAlongWall: number; readonly offsetFromFloor: number } {
  const localFrame = requireFrame(frameFromOps(fill.localTransforms));
  const origin = frameOrigin(localFrame);
  const own: Corner = [vecDot(origin, axisX), vecDot(origin, axisZ)];
  const box = fillerBox(fill, localFrame, axisX, axisZ, opening);
  const [along, vertical] = box && !isDrawnOpen(fill, own, box, opening) ? box.corner : own;
  return { offsetAlongWall: snapZero(along), offsetFromFloor: snapZero(vertical) };
}

const same = (a: number, b: unknown): boolean =>
  typeof b === 'number' && Math.abs(a - b) <= THICKNESS_TOLERANCE_MM;

const inside = (i: Interval, min: number, size: number): boolean =>
  i.min >= min - THICKNESS_TOLERANCE_MM && i.max <= min + size + THICKNESS_TOLERANCE_MM;

/**
 * Tells if a door leaf is drawn open. The door then fits into the opening at its
 * `own` position too, and the leaf is more than half of its width beside that
 * position. A leaf that starts at its centre is exactly half of its width beside
 * it. A leaf that is not turned must be on the side of the end of the wall,
 * because a closed door can also have its origin at its other end.
 *
 * A door that its transform leaves at the start of the wall has no position of
 * its own.
 */
function isDrawnOpen(
  fill: ResolvedElement,
  own: Corner,
  { corner, isTurned }: FillerBox,
  opening: WallOpeningSpec
): boolean {
  const width = fill.props['width'];
  if (fill.archetype !== 'door' || same(own[0], 0)) return false;
  if (typeof width !== 'number' || !same(own[1], corner[1])) return false;
  const moved = corner[0] - own[0];
  return (
    inside({ min: own[0], max: own[0] + width }, opening.offsetAlongWall, opening.width) &&
    (isTurned ? Math.abs(moved) : moved) > width / 2 + THICKNESS_TOLERANCE_MM
  );
}

function fillerBox(
  fill: ResolvedElement,
  localFrame: RigidFrame,
  axisX: Vec3,
  axisZ: Vec3,
  opening: WallOpeningSpec
): FillerBox | undefined {
  if (fill.localGeometry === undefined) return undefined;
  const alongFill = transformDir(localFrame, DEFAULT_AXIS_X);
  let found: FillerBox | undefined;
  for (const cuboid of solidCuboids(fill.localGeometry, localFrame)) {
    const along = projectCuboid(cuboid, axisX);
    const vertical = projectCuboid(cuboid, axisZ);
    if (!same(along.max - along.min, fill.props['width'])) continue;
    if (!same(vertical.max - vertical.min, fill.props['height'])) continue;
    if (!inside(along, opening.offsetAlongWall, opening.width)) continue;
    if (!inside(vertical, opening.offsetFromFloor, opening.height)) continue;
    const corner: Corner = [along.min, vertical.min];
    if (found && !(same(corner[0], found.corner[0]) && same(corner[1], found.corner[1]))) {
      return undefined;
    }
    const isTurned = vecDot(transformDir(cuboid.frame, DEFAULT_AXIS_X), alongFill) < -0.5;
    found ??= { corner, isTurned };
  }
  return found;
}

function unsupportedCutter(opening: ResolvedElement, detail: string): Result<never, BimError> {
  return err(
    specError(
      'FAMILIES_UNSUPPORTED_OPENING_CUTTER',
      `familiesToBim: opening '${opening.keyPath}' ${detail}`
    )
  );
}

function wallBasisOf(host: ResolvedElement): Result<Basis, BimError> {
  const frame = frameFromPlacement({
    origin: [0, 0, 0],
    axisX: host.props['axisX'] === undefined ? DEFAULT_AXIS_X : host.props['axisX'],
    axisZ: host.props['axisZ'] === undefined ? DEFAULT_AXIS_Z : host.props['axisZ'],
  });
  if (!frame.ok) return frame;
  const m = frame.value.matrix;
  return ok([
    [m[0], m[1], m[2]],
    [m[4], m[5], m[6]],
    [m[8], m[9], m[10]],
  ]);
}

function inverseHostWorldFrame(host: ResolvedElement): Result<RigidFrame, BimError> {
  const hostFrame = frameFromOps(host.worldTransforms ?? host.localTransforms);
  if (!hostFrame.ok) return hostFrame;
  return frameInverse(hostFrame.value);
}

function cutterLocalFrame(
  host: ResolvedElement,
  opening: ResolvedElement
): Result<RigidFrame, BimError> {
  const openingWorld = opening.worldTransforms ?? opening.localTransforms;
  const hostWorld = host.worldTransforms ?? host.localTransforms;
  if (hasTransformSuffix(openingWorld, hostWorld)) {
    return frameFromOps(openingWorld.slice(0, openingWorld.length - hostWorld.length));
  }
  const openFrame = frameFromOps(openingWorld);
  if (!openFrame.ok) return openFrame;
  const hostFrame = frameFromOps(hostWorld);
  if (!hostFrame.ok) return hostFrame;
  const invHost = frameInverse(hostFrame.value);
  if (!invHost.ok) return invHost;
  return frameMul(invHost.value, openFrame.value);
}

function hasTransformSuffix(ops: readonly TransformOp[], suffix: readonly TransformOp[]): boolean {
  if (ops.length < suffix.length) return false;
  const offset = ops.length - suffix.length;
  for (let i = 0; i < suffix.length; i++) {
    const a = ops[offset + i];
    const b = suffix[i];
    if (a === undefined || b === undefined || !sameTransformOp(a, b)) return false;
  }
  return true;
}

function sameTransformOp(a: TransformOp, b: TransformOp): boolean {
  if (a === b) return true;
  if (a.op !== b.op) return false;
  if (a.op === 'translate' && b.op === 'translate') return sameVec3(a.v, b.v);
  if (a.op === 'rotate' && b.op === 'rotate') {
    return a.angleDeg === b.angleDeg && sameVec3(a.axis, b.axis) && sameVec3(a.at, b.at);
  }
  return false;
}

function sameVec3(a: Vec3 | undefined, b: Vec3 | undefined): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function unwrapIrNode(
  node: csg.IRNode
): { readonly base: csg.IRNode; readonly frame: RigidFrame } | null {
  let cur = node;
  let frame = IDENTITY_FRAME;
  for (;;) {
    if (cur.kind === 'Color') {
      cur = cur.target;
      continue;
    }
    if (cur.kind === 'Translate') {
      const vec = constantVec3(cur.vector);
      if (vec === undefined) return null;
      const step = translationFrame(vec);
      if (!step.ok) return null;
      const composed = frameMul(frame, step.value);
      if (!composed.ok) return null;
      frame = composed.value;
      cur = cur.target;
      continue;
    }
    if (cur.kind === 'Rotate') {
      const angle = constantScalar(cur.angle);
      const axis = cur.axis === undefined ? DEFAULT_AXIS_Z : constantVec3(cur.axis);
      const at: Vec3 | undefined = cur.at === undefined ? [0, 0, 0] : constantVec3(cur.at);
      if (angle === undefined || axis === undefined || at === undefined) return null;
      const step = rotationFrame(angle, axis, at);
      if (!step.ok) return null;
      const composed = frameMul(frame, step.value);
      if (!composed.ok) return null;
      frame = composed.value;
      cur = cur.target;
      continue;
    }
    return { base: cur, frame };
  }
}

function extractBaseCuboid(node: csg.IRNode): Cuboid | null {
  if (node.kind === 'Box') {
    const x = constantScalar(node.x);
    const y = constantScalar(node.y);
    const z = constantScalar(node.z);
    if (x === undefined || y === undefined || z === undefined || x <= 0 || y <= 0 || z <= 0) {
      return null;
    }
    return {
      origin: [0, 0, 0],
      edges: [
        [x, 0, 0],
        [0, y, 0],
        [0, 0, z],
      ],
    };
  }
  if (node.kind === 'Extrude' && node.profile.kind === 'Polygon') {
    const pts: Vec3[] = [];
    for (const expr of node.profile.points) {
      const pt = constantVec3(expr);
      if (pt === undefined) return null;
      pts.push(pt);
    }
    return extractRectangularExtrudeFromPoints(pts, node.vector);
  }
  if (
    node.kind === 'Extrude' &&
    node.profile.kind === 'Profile' &&
    node.profile.holes.length === 0
  ) {
    const start = constantVec2(node.profile.outline.start);
    if (start === undefined) return null;
    const pts: Vec3[] = [start];
    for (const segment of node.profile.outline.segments) {
      if (segment.kind !== 'Line') return null;
      const pt = constantVec2(segment.to);
      if (pt === undefined) return null;
      pts.push(pt);
    }
    return extractRectangularExtrudeFromPoints(pts, node.vector);
  }
  return null;
}

function extractRectangularExtrudeFromPoints(
  points: readonly Vec3[],
  vectorExpr: csg.Expr
): Cuboid | null {
  const extrudeVec = constantVec3(vectorExpr);
  if (extrudeVec === undefined || vecLength(extrudeVec) <= 0) return null;
  const pts = [...points];
  if (pts.length === 5) {
    const first = pts[0];
    const last = pts[4];
    if (
      first !== undefined &&
      last !== undefined &&
      vecLength(vecSub(last, first)) <= ALIGNMENT_TOLERANCE
    ) {
      pts.pop();
    }
  }
  if (pts.length !== 4) return null;
  const [p0, p1, p2, p3] = pts as [Vec3, Vec3, Vec3, Vec3];
  const e1 = vecSub(p1, p0);
  const e2 = vecSub(p3, p0);
  const e3 = extrudeVec;
  const l1 = vecLength(e1);
  const l2 = vecLength(e2);
  const l3 = vecLength(e3);
  if (l1 <= 0 || l2 <= 0 || l3 <= 0) return null;
  const expectedP2 = vecAdd(vecAdd(p0, e1), e2);
  if (vecLength(vecSub(p2, expectedP2)) > ALIGNMENT_TOLERANCE * Math.max(1, l1, l2)) return null;
  if (
    Math.abs(vecDot(e1, e2)) > ALIGNMENT_TOLERANCE * l1 * l2 ||
    Math.abs(vecDot(e1, e3)) > ALIGNMENT_TOLERANCE * l1 * l3 ||
    Math.abs(vecDot(e2, e3)) > ALIGNMENT_TOLERANCE * l2 * l3
  ) {
    return null;
  }
  return { origin: p0, edges: [e1, e2, e3] };
}

/**
 * Locate the wall across its thickness from the host geometry. Returns
 * `undefined` when no solid matches `wallThickness`, or when several match at
 * different positions.
 */
function wallThicknessInterval(
  host: ResolvedElement,
  basis: Basis,
  wallThickness: number
): Interval | undefined {
  if (host.localGeometry === undefined) return undefined;
  let found: Interval | undefined;
  for (const cuboid of solidCuboids(host.localGeometry, IDENTITY_FRAME)) {
    if (!isAxisAlignedToBasis(cuboid.edges, basis)) continue;
    const span = projectCuboid(cuboid, basis[1]);
    if (Math.abs(span.max - span.min - wallThickness) > THICKNESS_TOLERANCE_MM) continue;
    if (found !== undefined && Math.abs(found.min - span.min) > THICKNESS_TOLERANCE_MM) {
      return undefined;
    }
    found ??= span;
  }
  return found;
}

/** Cuboids that add material to `node`: union operands and the bases of cuts. */
function solidCuboids(node: csg.IRNode, parent: RigidFrame): readonly PlacedCuboid[] {
  const unwrapped = unwrapIrNode(node);
  if (unwrapped === null) return [];
  const composed = frameMul(parent, unwrapped.frame);
  if (!composed.ok) return [];
  const frame = composed.value;
  const { base } = unwrapped;
  if (base.kind === 'CutAll') return solidCuboids(base.base, frame);
  if (base.kind === 'Cut') return solidCuboids(base.a, frame);
  if (base.kind === 'Fuse') return [base.a, base.b].flatMap((n) => solidCuboids(n, frame));
  if (base.kind === 'FuseAll') return base.shapes.flatMap((n) => solidCuboids(n, frame));
  const cuboid = extractBaseCuboid(base);
  return cuboid === null ? [] : [{ ...transformCuboid(cuboid, frame), frame }];
}

function clipToWall(interval: Interval, wallExtent: number): Interval {
  return {
    min: Math.max(snapZero(interval.min), 0),
    max: interval.max > wallExtent ? wallExtent : interval.max,
  };
}

function transformDir(frame: RigidFrame, v: Vec3): Vec3 {
  const m = frame.matrix;
  return [
    m[0] * v[0] + m[4] * v[1] + m[8] * v[2],
    m[1] * v[0] + m[5] * v[1] + m[9] * v[2],
    m[2] * v[0] + m[6] * v[1] + m[10] * v[2],
  ];
}

function transformPoint(frame: RigidFrame, p: Vec3): Vec3 {
  const m = frame.matrix;
  const r = transformDir(frame, p);
  return [r[0] + m[12], r[1] + m[13], r[2] + m[14]];
}

function transformCuboid(cuboid: Cuboid, frame: RigidFrame): Cuboid {
  return {
    origin: transformPoint(frame, cuboid.origin),
    edges: [
      transformDir(frame, cuboid.edges[0]),
      transformDir(frame, cuboid.edges[1]),
      transformDir(frame, cuboid.edges[2]),
    ],
  };
}

function isAxisAlignedToBasis(edges: readonly [Vec3, Vec3, Vec3], basis: Basis): boolean {
  const matched = [false, false, false];
  for (const edge of edges) {
    const len = vecLength(edge);
    if (len <= 0) return false;
    const comps: readonly [number, number, number] = [
      Math.abs(vecDot(edge, basis[0])) / len,
      Math.abs(vecDot(edge, basis[1])) / len,
      Math.abs(vecDot(edge, basis[2])) / len,
    ];
    let best: 0 | 1 | 2 = 0;
    if (comps[1] > comps[best]) best = 1;
    if (comps[2] > comps[best]) best = 2;
    for (let i = 0; i < 3; i++) {
      if (i !== best && (comps[i] ?? 1) > ALIGNMENT_TOLERANCE) return false;
    }
    matched[best] = true;
  }
  return matched[0] === true && matched[1] === true && matched[2] === true;
}

function projectCuboid(cuboid: Cuboid, axis: Vec3): Interval {
  let min = vecDot(cuboid.origin, axis);
  let max = min;
  for (const edge of cuboid.edges) {
    const d = vecDot(edge, axis);
    if (d < 0) min += d;
    else max += d;
  }
  return { min, max };
}

function constantScalar(expr: csg.Expr): number | undefined {
  const folded = csg.foldExpr(expr);
  return folded.kind === 'NumLit' && Number.isFinite(folded.value) ? folded.value : undefined;
}

function constantVec2(expr: csg.Expr): Vec3 | undefined {
  const folded = csg.foldExpr(expr);
  if (folded.kind !== 'Vec2Lit') return undefined;
  const [x, y] = folded.value;
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y, 0] : undefined;
}

function constantVec3(expr: csg.Expr): Vec3 | undefined {
  const folded = csg.foldExpr(expr);
  if (folded.kind !== 'Vec3Lit') return undefined;
  const [x, y, z] = folded.value;
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) ? [x, y, z] : undefined;
}

function snapZero(value: number): number {
  return Math.abs(value) <= ZERO_SNAP_TOLERANCE_MM ? 0 : value;
}

function roundMm(value: number): number {
  return Math.round(value * 1000) / 1000;
}
