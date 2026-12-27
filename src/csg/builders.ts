// Builders are the only sanctioned way to construct nodes: they normalize
// literal inputs to expressions and pre-compute structuralHash + freeParams.
import {
  asScalarExpr,
  asVec2Expr,
  asVec3Expr,
  type Expr,
  type ScalarInput,
  type Vec2Input,
  type Vec3Input,
} from './expressions.js';
import {
  hashSegments,
  segmentFreeParams,
  hashContour,
  contourFreeParams,
  type Contour,
  type Segment2D,
} from './segments.js';
import {
  fnvInit,
  fnvMixString,
  fnvMixHash,
  fnvMixNumber,
  fnvMixBool,
  fnvMixInt32,
  fnvMixText,
} from './hash.js';
import { canonicalJson, hashJson } from './jsonData.js';
import type { Matrix4x4 } from '@/core/types.js';
import { parseColor, type ColorInput } from '@/topology/metadata/colorFns.js';
import type { EdgeRef, ShapeRef } from '@/topology/shapeRef/shapeRefTypes.js';
import type {
  BoxNode,
  SphereNode,
  CylinderNode,
  ConeNode,
  TorusNode,
  PolygonNode,
  CircleNode,
  LineNode,
  VertexLitNode,
  EmptyNode,
  FuseNode,
  CutNode,
  IntersectNode,
  FuseAllNode,
  CutAllNode,
  TranslateNode,
  RotateNode,
  ScaleNode,
  MirrorNode,
  ExtrudeNode,
  RevolveNode,
  LoftNode,
  SweepNode,
  ProfileNode,
  PathNode,
  ColorNode,
  ShellNode,
  FilletNode,
  ChamferNode,
  CompoundNode,
  InstanceNode,
  ExtensionNode,
  IRNode,
  EmptyOutputKind,
  JsonValue,
  OutputKind,
  SolidNode,
  FaceNode,
  EdgeNode,
  VertexNode,
} from './types.js';
import { isOutputKind } from './types.js';

const EMPTY_DEPS: ReadonlySet<string> = new Set();

interface Hashable {
  readonly structuralHash: bigint;
  readonly freeParams: ReadonlySet<string>;
}

function startHash(tag: string): bigint {
  return fnvMixString(fnvInit(), tag);
}

function mix(h: bigint, x: Hashable): bigint {
  return fnvMixHash(h, x.structuralHash);
}

function mixOptExpr(h: bigint, e: Expr | undefined): bigint {
  if (e === undefined) return fnvMixBool(h, false);
  return mix(fnvMixBool(h, true), e);
}

function mixOptNumber(h: bigint, n: number | undefined): bigint {
  if (n === undefined) return fnvMixBool(h, false);
  return fnvMixNumber(fnvMixBool(h, true), n);
}

function depsOf(...sources: ReadonlyArray<Hashable | undefined>): ReadonlySet<string> {
  const acc = new Set<string>();
  for (const s of sources) {
    if (!s) continue;
    for (const p of s.freeParams) acc.add(p);
  }
  return acc.size === 0 ? EMPTY_DEPS : acc;
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export function box(x: ScalarInput, y: ScalarInput, z: ScalarInput): BoxNode {
  const xe = asScalarExpr(x);
  const ye = asScalarExpr(y);
  const ze = asScalarExpr(z);
  let h = startHash('Box');
  h = mix(mix(mix(h, xe), ye), ze);
  return { kind: 'Box', x: xe, y: ye, z: ze, structuralHash: h, freeParams: depsOf(xe, ye, ze) };
}

export function sphere(radius: ScalarInput): SphereNode {
  const re = asScalarExpr(radius);
  const h = mix(startHash('Sphere'), re);
  return { kind: 'Sphere', radius: re, structuralHash: h, freeParams: re.freeParams };
}

export function cylinder(radius: ScalarInput, height: ScalarInput): CylinderNode {
  const re = asScalarExpr(radius);
  const he = asScalarExpr(height);
  const h = mix(mix(startHash('Cylinder'), re), he);
  return {
    kind: 'Cylinder',
    radius: re,
    height: he,
    structuralHash: h,
    freeParams: depsOf(re, he),
  };
}

export function cone(radius1: ScalarInput, radius2: ScalarInput, height: ScalarInput): ConeNode {
  const r1 = asScalarExpr(radius1);
  const r2 = asScalarExpr(radius2);
  const he = asScalarExpr(height);
  let h = startHash('Cone');
  h = mix(mix(mix(h, r1), r2), he);
  return {
    kind: 'Cone',
    radius1: r1,
    radius2: r2,
    height: he,
    structuralHash: h,
    freeParams: depsOf(r1, r2, he),
  };
}

export function torus(majorRadius: ScalarInput, minorRadius: ScalarInput): TorusNode {
  const ma = asScalarExpr(majorRadius);
  const mi = asScalarExpr(minorRadius);
  const h = mix(mix(startHash('Torus'), ma), mi);
  return {
    kind: 'Torus',
    majorRadius: ma,
    minorRadius: mi,
    structuralHash: h,
    freeParams: depsOf(ma, mi),
  };
}

export function polygon(points: ReadonlyArray<Vec3Input>): PolygonNode {
  const pts = points.map(asVec3Expr);
  let h = fnvMixInt32(startHash('Polygon'), pts.length);
  for (const p of pts) h = mix(h, p);
  return { kind: 'Polygon', points: pts, structuralHash: h, freeParams: depsOf(...pts) };
}

export function circle(radius: ScalarInput): CircleNode {
  const re = asScalarExpr(radius);
  const h = mix(startHash('Circle'), re);
  return { kind: 'Circle', radius: re, structuralHash: h, freeParams: re.freeParams };
}

export function line(from: Vec3Input, to: Vec3Input): LineNode {
  const fe = asVec3Expr(from);
  const te = asVec3Expr(to);
  const h = mix(mix(startHash('Line'), fe), te);
  return { kind: 'Line', from: fe, to: te, structuralHash: h, freeParams: depsOf(fe, te) };
}

export function vertex(point: Vec3Input): VertexLitNode {
  const pe = asVec3Expr(point);
  const h = mix(startHash('Vertex'), pe);
  return { kind: 'Vertex', point: pe, structuralHash: h, freeParams: pe.freeParams };
}

// ---------------------------------------------------------------------------
// Empty / identity nodes
// ---------------------------------------------------------------------------

function emptyOf(output: EmptyOutputKind): EmptyNode {
  const h = fnvMixString(startHash('Empty'), output);
  return { kind: 'Empty', output, structuralHash: h, freeParams: EMPTY_DEPS };
}

export function emptySolid(): EmptyNode {
  return emptyOf('Solid');
}

export function emptyFace(): EmptyNode {
  return emptyOf('Face');
}

export function emptyWire(): EmptyNode {
  return emptyOf('Wire');
}

// ---------------------------------------------------------------------------
// Booleans
// ---------------------------------------------------------------------------

function binaryBoolHash(tag: string, a: IRNode, b: IRNode, tol: number | undefined): bigint {
  const h = mix(mix(startHash(tag), a), b);
  return mixOptNumber(h, tol);
}

export function fuse(a: SolidNode, b: SolidNode, tolerance?: number): FuseNode {
  return {
    kind: 'Fuse',
    a,
    b,
    tolerance,
    structuralHash: binaryBoolHash('Fuse', a, b, tolerance),
    freeParams: depsOf(a, b),
  };
}

export function cut(a: SolidNode, b: SolidNode, tolerance?: number): CutNode {
  return {
    kind: 'Cut',
    a,
    b,
    tolerance,
    structuralHash: binaryBoolHash('Cut', a, b, tolerance),
    freeParams: depsOf(a, b),
  };
}

export function intersect(a: SolidNode, b: SolidNode, tolerance?: number): IntersectNode {
  return {
    kind: 'Intersect',
    a,
    b,
    tolerance,
    structuralHash: binaryBoolHash('Intersect', a, b, tolerance),
    freeParams: depsOf(a, b),
  };
}

// N-ary builders copy their input arrays so later caller mutation can't
// desync the children from the pre-computed structuralHash (same contract
// as `instance` and `loft`).
export function fuseAll(shapes: ReadonlyArray<SolidNode>, tolerance?: number): FuseAllNode {
  const copied = [...shapes];
  let h = fnvMixInt32(startHash('FuseAll'), copied.length);
  for (const s of copied) h = mix(h, s);
  h = mixOptNumber(h, tolerance);
  return {
    kind: 'FuseAll',
    shapes: copied,
    tolerance,
    structuralHash: h,
    freeParams: depsOf(...copied),
  };
}

export function cutAll(
  base: SolidNode,
  tools: ReadonlyArray<SolidNode>,
  tolerance?: number
): CutAllNode {
  const copied = [...tools];
  let h = mix(startHash('CutAll'), base);
  h = fnvMixInt32(h, copied.length);
  for (const t of copied) h = mix(h, t);
  h = mixOptNumber(h, tolerance);
  return {
    kind: 'CutAll',
    base,
    tools: copied,
    tolerance,
    structuralHash: h,
    freeParams: depsOf(base, ...copied),
  };
}

// ---------------------------------------------------------------------------
// Transforms (preserve output kind via simple union)
// ---------------------------------------------------------------------------

function optVec3(v: Vec3Input | undefined): Expr | undefined {
  return v !== undefined ? asVec3Expr(v) : undefined;
}

export function translate(target: IRNode, vector: Vec3Input): TranslateNode {
  const ve = asVec3Expr(vector);
  const h = mix(mix(startHash('Translate'), target), ve);
  return {
    kind: 'Translate',
    target,
    vector: ve,
    structuralHash: h,
    freeParams: depsOf(target, ve),
  };
}

export interface RotateOptions {
  readonly axis?: Vec3Input | undefined;
  readonly at?: Vec3Input | undefined;
}

export function rotate(target: IRNode, angle: ScalarInput, options?: RotateOptions): RotateNode {
  const ae = asScalarExpr(angle);
  const axisE = optVec3(options?.axis);
  const atE = optVec3(options?.at);
  let h = mix(mix(startHash('Rotate'), target), ae);
  h = mixOptExpr(h, axisE);
  h = mixOptExpr(h, atE);
  return {
    kind: 'Rotate',
    target,
    angle: ae,
    axis: axisE,
    at: atE,
    structuralHash: h,
    freeParams: depsOf(target, ae, axisE, atE),
  };
}

export interface ScaleOptions {
  readonly center?: Vec3Input | undefined;
}

export function scale(target: IRNode, factor: ScalarInput, options?: ScaleOptions): ScaleNode {
  const fe = asScalarExpr(factor);
  const cE = optVec3(options?.center);
  let h = mix(mix(startHash('Scale'), target), fe);
  h = mixOptExpr(h, cE);
  return {
    kind: 'Scale',
    target,
    factor: fe,
    center: cE,
    structuralHash: h,
    freeParams: depsOf(target, fe, cE),
  };
}

export interface MirrorOptions {
  readonly normal?: Vec3Input | undefined;
  readonly at?: Vec3Input | undefined;
}

export function mirror(target: IRNode, options?: MirrorOptions): MirrorNode {
  const nE = optVec3(options?.normal);
  const atE = optVec3(options?.at);
  let h = mix(startHash('Mirror'), target);
  h = mixOptExpr(h, nE);
  h = mixOptExpr(h, atE);
  return {
    kind: 'Mirror',
    target,
    normal: nE,
    at: atE,
    structuralHash: h,
    freeParams: depsOf(target, nE, atE),
  };
}

// ---------------------------------------------------------------------------
// Feature nodes
// ---------------------------------------------------------------------------

export function extrude(profile: FaceNode, vector: Vec3Input): ExtrudeNode {
  const ve = asVec3Expr(vector);
  const h = mix(mix(startHash('Extrude'), profile), ve);
  return {
    kind: 'Extrude',
    profile,
    vector: ve,
    structuralHash: h,
    freeParams: depsOf(profile, ve),
  };
}

function hashEdgeRef(h0: bigint, ref: EdgeRef): bigint {
  let h = fnvMixString(h0, ref.origin);
  h = fnvMixString(h, ref.faceRoles[0]);
  h = fnvMixString(h, ref.faceRoles[1]);
  const hint = ref.hint;
  h = fnvMixBool(h, hint.length !== undefined);
  if (hint.length !== undefined) h = fnvMixNumber(h, hint.length);
  h = fnvMixBool(h, hint.midpoint !== undefined);
  if (hint.midpoint) {
    for (const c of hint.midpoint) h = fnvMixNumber(h, c);
  }
  return h;
}

/** Fillet the edge named by a lineage ref on the evaluated target. The ref is
 *  serializable node data (the cache key stays purely structural); it
 *  resolves against the materialized target at evaluation, so an upstream
 *  parameter edit re-targets the same edge by its face roles. */
// Deep-copy so later caller mutation can't desync the ref from the
// pre-computed structuralHash (same contract as the n-ary builders).
function copyEdgeRef(ref: EdgeRef): EdgeRef {
  return {
    origin: ref.origin,
    faceRoles: [ref.faceRoles[0], ref.faceRoles[1]],
    hint: {
      entityType: 'edge',
      length: ref.hint.length,
      midpoint: ref.hint.midpoint ? [...ref.hint.midpoint] : undefined,
    },
  };
}

export function fillet(target: IRNode, ref: EdgeRef, radius: ScalarInput): FilletNode {
  const copied = copyEdgeRef(ref);
  const re = asScalarExpr(radius);
  let h = mix(startHash('Fillet'), target);
  h = hashEdgeRef(h, copied);
  h = mix(h, re);
  return {
    kind: 'Fillet',
    target,
    ref: copied,
    radius: re,
    structuralHash: h,
    freeParams: depsOf(target, re),
  };
}

/** Chamfer the edge named by a lineage ref on the evaluated target. Same
 *  contract as `fillet`: the ref is deep-copied, serializable node data. */
export function chamfer(target: IRNode, ref: EdgeRef, distance: ScalarInput): ChamferNode {
  const copied = copyEdgeRef(ref);
  const de = asScalarExpr(distance);
  let h = mix(startHash('Chamfer'), target);
  h = hashEdgeRef(h, copied);
  h = mix(h, de);
  return {
    kind: 'Chamfer',
    target,
    ref: copied,
    distance: de,
    structuralHash: h,
    freeParams: depsOf(target, de),
  };
}

function hashShapeRef(h0: bigint, ref: ShapeRef): bigint {
  let h = fnvMixString(h0, ref.origin);
  h = fnvMixString(h, ref.role);
  const hint = ref.hint;
  h = fnvMixBool(h, hint.surfaceType !== undefined);
  if (hint.surfaceType !== undefined) h = fnvMixString(h, hint.surfaceType);
  h = fnvMixBool(h, hint.normal !== undefined);
  if (hint.normal) for (const c of hint.normal) h = fnvMixNumber(h, c);
  h = fnvMixBool(h, hint.centroid !== undefined);
  if (hint.centroid) for (const c of hint.centroid) h = fnvMixNumber(h, c);
  h = fnvMixBool(h, hint.area !== undefined);
  if (hint.area !== undefined) h = fnvMixNumber(h, hint.area);
  return h;
}

// Deep-copy so later caller mutation can't desync the ref from the
// pre-computed structuralHash (same contract as `copyEdgeRef`).
function copyShapeRef(ref: ShapeRef): ShapeRef {
  const hint = ref.hint;
  return {
    origin: ref.origin,
    role: ref.role,
    hint: {
      entityType: 'face',
      ...(hint.surfaceType !== undefined ? { surfaceType: hint.surfaceType } : {}),
      ...(hint.normal ? { normal: [...hint.normal] as [number, number, number] } : {}),
      ...(hint.centroid ? { centroid: [...hint.centroid] as [number, number, number] } : {}),
      ...(hint.area !== undefined ? { area: hint.area } : {}),
    },
  };
}

/** Hollow the evaluated target to walls of `thickness`, leaving the faces
 *  named by `refs` open. Refs are serializable node data (the cache key stays
 *  purely structural); they resolve against the materialized target at
 *  evaluation, so an upstream parameter edit re-targets the same faces by
 *  role. Ref order is content-significant. */
export function shell(
  target: IRNode,
  refs: ReadonlyArray<ShapeRef>,
  thickness: ScalarInput
): ShellNode {
  const copied = refs.map(copyShapeRef);
  const te = asScalarExpr(thickness);
  let h = fnvMixInt32(startHash('Shell'), copied.length);
  h = mix(h, target);
  for (const ref of copied) h = hashShapeRef(h, ref);
  h = mix(h, te);
  return {
    kind: 'Shell',
    target,
    refs: copied,
    thickness: te,
    structuralHash: h,
    freeParams: depsOf(target, te),
  };
}

/** Attach a color (hex string or RGB/RGBA tuple, canonicalized to RGBA) to
 *  the evaluated result of `target`. Metadata rides beside the geometry: the
 *  evaluator re-tags the shared target materialization with an independent
 *  handle before coloring, so plain consumers of the same subtree stay
 *  metadata-free.
 *
 * @throws TypeError if `input` is not a hex string or a tuple of finite numbers.
 */
export function color(target: IRNode, input: ColorInput): ColorNode {
  const parsed = parseColor(input);
  // Canonical form is clamped RGBA: out-of-range tuple components would
  // otherwise serialize verbatim and fail the fromJSON range check.
  const rgba = parsed.map((c) => Math.min(1, Math.max(0, c))) as [number, number, number, number];
  let h = mix(startHash('Color'), target);
  for (const c of rgba) h = fnvMixNumber(h, c);
  return {
    kind: 'Color',
    target,
    color: rgba,
    structuralHash: h,
    freeParams: target.freeParams,
  };
}

/** Planar face from a closed outline contour with optional first-class holes.
 *  Contours auto-close at evaluation when the final segment does not return
 *  to the start point. */
export function profile(outline: Contour, holes: ReadonlyArray<Contour> = []): ProfileNode {
  const copiedHoles = [...holes];
  let h = hashContour(startHash('Profile'), outline);
  h = fnvMixInt32(h, copiedHoles.length);
  for (const hole of copiedHoles) h = hashContour(h, hole);
  return {
    kind: 'Profile',
    outline,
    holes: copiedHoles,
    structuralHash: h,
    freeParams: depsOf(
      ...contourFreeParams(outline),
      ...copiedHoles.flatMap((hole) => contourFreeParams(hole))
    ),
  };
}

export interface SweepNodeOptions {
  readonly frenet?: boolean | undefined;
}

/** Sweep a face-producing profile along a Wire/Edge-producing spine.
 *  `frenet` is canonicalized (default false) so the default and explicit
 *  forms share one content address. */
export function sweep(profile: FaceNode, spine: IRNode, options?: SweepNodeOptions): SweepNode {
  const frenet = options?.frenet ?? false;
  let h = mix(mix(startHash('Sweep'), profile), spine);
  h = fnvMixBool(h, frenet);
  return {
    kind: 'Sweep',
    profile,
    spine,
    frenet,
    structuralHash: h,
    freeParams: depsOf(profile, spine),
  };
}

/** Open (or incidentally closed) planar path in the XY plane at z = 0,
 *  producing a Wire. Segments come from `lineTo`/`arcTo`/`bezierTo`/
 *  `ellipseArcTo`. */
export function path(start: Vec2Input, segments: ReadonlyArray<Segment2D>): PathNode {
  const se = asVec2Expr(start);
  const copied = [...segments];
  let h = mix(startHash('Path'), se);
  h = hashSegments(h, copied);
  return {
    kind: 'Path',
    start: se,
    segments: copied,
    structuralHash: h,
    freeParams: depsOf(se, ...segmentFreeParams(copied)),
  };
}

export interface LoftOptions {
  readonly ruled?: boolean | undefined;
}

/** Loft through two or more face-producing sections (default ruled). */
export function loft(sections: ReadonlyArray<FaceNode>, options?: LoftOptions): LoftNode {
  // Copy so later caller mutation can't desync the children from the
  // pre-computed structuralHash (same contract as `instance`).
  const copied = [...sections];
  const ruled = options?.ruled ?? true;
  let h = fnvMixInt32(startHash('Loft'), copied.length);
  for (const s of copied) h = mix(h, s);
  h = fnvMixBool(h, ruled);
  return {
    kind: 'Loft',
    sections: copied,
    ruled,
    structuralHash: h,
    freeParams: depsOf(...copied),
  };
}

export interface RevolveOptions {
  readonly axis?: Vec3Input | undefined;
  readonly at?: Vec3Input | undefined;
}

/** Angle is in degrees (matching `rotate`); defaults to a full revolution
 *  around the Z axis at the origin. Evaluation clamps angles above 360 to one
 *  revolution (kernels diverge past 2*pi) and rejects non-positive angles. */
export function revolve(
  profile: FaceNode,
  angle: ScalarInput = 360,
  options?: RevolveOptions
): RevolveNode {
  const ae = asScalarExpr(angle);
  const axisE = optVec3(options?.axis);
  const atE = optVec3(options?.at);
  let h = mix(mix(startHash('Revolve'), profile), ae);
  h = mixOptExpr(h, axisE);
  h = mixOptExpr(h, atE);
  return {
    kind: 'Revolve',
    profile,
    angle: ae,
    axis: axisE,
    at: atE,
    structuralHash: h,
    freeParams: depsOf(profile, ae, axisE, atE),
  };
}

// ---------------------------------------------------------------------------
// Compound
// ---------------------------------------------------------------------------

export function compound(children: ReadonlyArray<IRNode>): CompoundNode {
  const copied = [...children];
  let h = fnvMixInt32(startHash('Compound'), copied.length);
  for (const c of copied) h = mix(h, c);
  return {
    kind: 'Compound',
    children: copied,
    structuralHash: h,
    freeParams: depsOf(...copied),
  };
}

export function instance(
  source: IRNode,
  placements: ReadonlyArray<Matrix4x4>,
  fuse = false
): InstanceNode {
  // Copy matrices so later caller mutation can't desync geometry from the
  // pre-computed structuralHash.
  const copied = placements.map((m) => m.map((row) => [...row]) as Matrix4x4);
  let h = fnvMixInt32(fnvMixBool(mix(startHash('Instance'), source), fuse), copied.length);
  for (const m of copied) {
    for (const v of m.flat()) h = fnvMixNumber(h, v);
  }
  return {
    kind: 'Instance',
    source,
    placements: copied,
    fuse,
    structuralHash: h,
    freeParams: depsOf(source),
  };
}

// ---------------------------------------------------------------------------
// Extension
// ---------------------------------------------------------------------------

export interface ExtensionOptions {
  readonly children?: ReadonlyArray<IRNode> | undefined;
  readonly params?: Readonly<Record<string, ScalarInput>> | undefined;
  /** Must be JSON-safe; defaults to `null`. */
  readonly data?: JsonValue | undefined;
}

function isExpr(v: unknown): v is Expr {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as { structuralHash?: unknown }).structuralHash === 'bigint'
  );
}

// Sorted entries: the hash walks them in this order, independent of how the
// caller (or JS integer-key enumeration) orders the record.
function extensionParams(
  name: string,
  input: Readonly<Record<string, ScalarInput>>
): [string, Expr][] {
  const entries: [string, Expr][] = [];
  for (const key of Object.keys(input).sort()) {
    const v: unknown = input[key];
    if (typeof v !== 'number' && !isExpr(v)) {
      throw new TypeError(`csg.extension(${name}): params.${key} must be a number or an Expr`);
    }
    entries.push([key, asScalarExpr(v)]);
  }
  return entries;
}

/** A caller-defined operation, materialized at evaluation by the
 *  `ExtensionEvaluator` registered under `name` in
 *  `EvaluatorOptions.extensions`. Unlike the other builders this one validates
 *  eagerly and throws a TypeError: a node whose data cannot be hashed
 *  canonically has no content address. */
export function extension(
  name: string,
  output: OutputKind,
  options?: ExtensionOptions
): ExtensionNode {
  if (typeof name !== 'string' || name.length === 0) {
    throw new TypeError('csg.extension: name must be a non-empty string');
  }
  if (!isOutputKind(output)) {
    throw new TypeError(`csg.extension(${name}): unknown output kind ${String(output)}`);
  }
  const data = canonicalJson(options?.data ?? null, 'data');
  if (!data.ok) throw new TypeError(`csg.extension(${name}): ${data.error}`);
  const children = [...(options?.children ?? [])];
  const params = extensionParams(name, options?.params ?? {});
  let h = fnvMixText(startHash('Extension'), name);
  h = fnvMixText(h, output);
  h = fnvMixInt32(h, children.length);
  for (const c of children) h = mix(h, c);
  h = fnvMixInt32(h, params.length);
  for (const [key, e] of params) h = mix(fnvMixText(h, key), e);
  h = hashJson(h, data.value);
  return {
    kind: 'Extension',
    name,
    output,
    children,
    // fromEntries defines own properties, so a `__proto__` key stays data.
    params: Object.fromEntries(params),
    data: data.value,
    structuralHash: h,
    freeParams: depsOf(...children, ...params.map(([, e]) => e)),
  };
}

// Re-export type aliases for downstream callers.
export type { FaceNode, EdgeNode, VertexNode, SolidNode };
