/**
 * Pure TypeScript straight skeleton algorithm for simple polygons.
 * No kernel dependency — operates on 2D point arrays.
 */

import type { Result } from '@/core/result.js';
import { ok, err } from '@/core/result.js';
import { computationError, BrepErrorCode } from '@/core/errors.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SkPoint2D {
  readonly x: number;
  readonly y: number;
}

export interface SkeletonNode {
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

export interface SkeletonFace {
  readonly vertices: SkPoint2D[];
  readonly heights: number[];
}

export interface StraightSkeleton {
  readonly nodes: SkeletonNode[];
  readonly faces: SkeletonFace[];
}

// ---------------------------------------------------------------------------
// Wavefront
// ---------------------------------------------------------------------------

/** Two edges with a smaller sine between them count as parallel. */
const PARALLEL = 1e-9;

/** The start of an edge on the wavefront. The point (x, y) at the height h moves with (vx, vy). */
interface Corner extends SkPoint2D {
  readonly edge: number;
  readonly h: number;
  readonly vx: number;
  readonly vy: number;
  /** Infinite for a spike: the two edges are in one line and go in opposite directions. */
  readonly speed: number;
  readonly reflex: boolean;
}

interface WavefrontEvent {
  readonly h: number;
  /** The index of the edge that ends or, for a split, of the reflex corner. */
  readonly index: number;
  /** For a split, how many edges after the reflex corner the edge is that it meets. */
  readonly offset: number;
}

/** For each edge of a loop: the skeleton nodes above it, from the end of the edge to its start. */
type Chains = Map<number, number[]>;

/** Array access with a cyclic index. */
function cyclic<T>(items: readonly T[], i: number): T {
  const item = items[(i + items.length) % items.length];
  if (item === undefined) throw new Error(`No item ${i} in a list of ${items.length}`);
  return item;
}

function chainOf(chains: Chains, edge: number): number[] {
  const chain = chains.get(edge);
  if (!chain) throw new Error(`Edge ${edge} is not in the wavefront`);
  return chain;
}

function cross(a: SkPoint2D, b: SkPoint2D): number {
  return a.x * b.y - a.y * b.x;
}

function distance(a: SkPoint2D, b: SkPoint2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Measured from the first point, because far from the origin the products lose their precision. */
function signedArea(poly: readonly SkPoint2D[]): number {
  const o = cyclic(poly, 0);
  const local = poly.map((p) => ({ x: p.x - o.x, y: p.y - o.y }));
  return local.reduce((sum, p, i) => sum + cross(p, cyclic(local, i + 1)), 0) / 2;
}

function positionAt(c: Corner, h: number): SkPoint2D {
  return { x: c.x + c.vx * (h - c.h), y: c.y + c.vy * (h - c.h) };
}

/** The distance from a to b along the unit direction d. */
function along(d: SkPoint2D, a: SkPoint2D, b: SkPoint2D): number {
  return d.x * (b.x - a.x) + d.y * (b.y - a.y);
}

/**
 * Moves the edges of a polygon inward at the same speed and records where they meet. The polygon
 * must be counterclockwise.
 */
class Wavefront {
  readonly nodes: SkeletonNode[] = [];
  private readonly dirs: SkPoint2D[];

  constructor(
    private readonly poly: readonly SkPoint2D[],
    private readonly tolerance: number
  ) {
    this.dirs = poly.map((p, i) => {
      const q = cyclic(poly, i + 1);
      const length = distance(p, q);
      return { x: (q.x - p.x) / length, y: (q.y - p.y) / length };
    });
  }

  run(): SkeletonFace[] {
    const chains = this.raise(
      this.poly.map((p, i) => this.corner(i - 1, i, p, 0)),
      0
    );
    return this.poly.map((p, i) => {
      const chain = chainOf(chains, i).filter((node, k, all) => node !== all[k - 1]);
      const tops = chain.map((node) => cyclic(this.nodes, node));
      return {
        vertices: [p, cyclic(this.poly, i + 1), ...tops.map(({ x, y }) => ({ x, y }))],
        heights: [0, 0, ...tops.map((node) => node.height)],
      };
    });
  }

  private corner(before: number, edge: number, p: SkPoint2D, h: number): Corner {
    const a = cyclic(this.dirs, before);
    const b = cyclic(this.dirs, edge);
    const sin = cross(a, b);
    const cos = a.x * b.x + a.y * b.y;
    const spike = cos < 0 && Math.abs(sin) < PARALLEL;
    // Both formulas give the same value. Each branch uses the one that keeps its precision.
    const slide = spike ? 0 : cos > 0 ? -sin / (1 + cos) : (cos - 1) / sin;
    const vx = slide * a.x - a.y;
    const vy = slide * a.y + a.x;
    const speed = spike ? Infinity : Math.hypot(vx, vy);
    return { x: p.x, y: p.y, h, edge, vx, vy, speed, reflex: sin < -PARALLEL };
  }

  /** The index of the node at p. Events at the same place share one node. */
  private node(p: SkPoint2D, height: number): number {
    const found = this.nodes.findIndex((n) => distance(n, p) <= this.tolerance);
    return found < 0 ? this.nodes.push({ x: p.x, y: p.y, height }) - 1 : found;
  }

  /** Moves a loop up from the height h until nothing is left of it. */
  private raise(loop: readonly Corner[], h: number): Chains {
    if (loop.length < 3) {
      // Two edges that meet: a ridge between the two corners, or a point.
      const nodes = loop.map((c) => this.node(positionAt(c, h), h));
      return new Map(loop.map((c, i) => [c.edge, [cyclic(nodes, i + 1), cyclic(nodes, i)]]));
    }
    const event = this.nextEvent(loop, h);
    return event.offset ? this.split(loop, event) : this.collapse(loop, event);
  }

  /** An edge has no length left, so its two neighbors meet. */
  private collapse(loop: readonly Corner[], { h, index }: WavefrontEvent): Chains {
    const gone = cyclic(loop, index);
    const next = cyclic(loop, index + 1);
    const before = cyclic(loop, index - 1).edge;
    const p = positionAt(gone.speed < next.speed ? gone : next, h);
    const node = this.node(p, h);
    const joined = this.corner(before, next.edge, p, h);
    const chains = this.raise(
      loop.filter((c) => c !== gone).map((c) => (c === next ? joined : c)),
      h
    );
    chainOf(chains, before).unshift(node);
    chainOf(chains, next.edge).push(node);
    return chains.set(gone.edge, [node]);
  }

  /** A reflex corner meets an edge, which cuts the loop in two. */
  private split(loop: readonly Corner[], { h, index, offset }: WavefrontEvent): Chains {
    const turned = [...loop.slice(index), ...loop.slice(0, index)];
    const edge = cyclic(turned, 0).edge;
    const before = cyclic(turned, -1).edge;
    const hit = cyclic(turned, offset).edge;
    const p = positionAt(cyclic(turned, 0), h);
    const node = this.node(p, h);
    const first = this.raise([this.corner(hit, edge, p, h), ...turned.slice(1, offset + 1)], h);
    const second = this.raise([this.corner(before, hit, p, h), ...turned.slice(offset + 1)], h);
    chainOf(first, edge).push(node);
    chainOf(second, before).unshift(node);
    const chain = [...chainOf(second, hit), node, ...chainOf(first, hit)];
    return new Map([...first, ...second, [hit, chain]]);
  }

  private nextEvent(loop: readonly Corner[], h: number): WavefrontEvent {
    const points = loop.map((c) => positionAt(c, h));
    const lengths = loop.map((c, i) =>
      along(cyclic(this.dirs, c.edge), cyclic(points, i), cyclic(points, i + 1))
    );
    // The edges of a spike have no space between them, so the shorter one ends now. Where more than
    // one edge ends, the shortest is first: only the others can have a spike at both ends.
    let shortest = Infinity;
    let event: WavefrontEvent = { h: Infinity, index: 0, offset: 0 };
    loop.forEach((c, index) => {
      const length = cyclic(lengths, index);
      const ends =
        length <= this.tolerance ||
        (c.speed === Infinity && length <= cyclic(lengths, index - 1)) ||
        (cyclic(loop, index + 1).speed === Infinity && length <= cyclic(lengths, index + 1));
      if (ends && length < shortest) {
        shortest = length;
        event = { h, index, offset: 0 };
      }
    });
    if (event.h === h) return event;

    loop.forEach((c, index) => {
      const next = cyclic(loop, index + 1);
      const d = cyclic(this.dirs, c.edge);
      const shrink = d.x * (c.vx - next.vx) + d.y * (c.vy - next.vy);
      const at = shrink > 0 ? h + cyclic(lengths, index) / shrink : Infinity;
      if (at < event.h) event = { h: at, index, offset: 0 };
      for (let offset = 2; c.reflex && offset < loop.length - 2; offset++) {
        const splitAt = this.splitHeight(loop, index, offset, h);
        if (splitAt < event.h) event = { h: splitAt, index, offset };
      }
    });
    if (event.h === Infinity) throw new Error('The wavefront does not close');
    return event;
  }

  /** The height where a reflex corner meets an edge, or Infinity. */
  private splitHeight(loop: readonly Corner[], index: number, offset: number, h: number): number {
    const c = cyclic(loop, index);
    const start = cyclic(loop, index + offset);
    const end = cyclic(loop, index + offset + 1);
    const d = cyclic(this.dirs, start.edge);
    const inward = { x: -d.y, y: d.x };
    const gap = along(inward, positionAt(start, h), positionAt(c, h));
    const closing = 1 - inward.x * c.vx - inward.y * c.vy;
    if (gap < -this.tolerance || closing < PARALLEL) return Infinity;
    const at = h + Math.max(0, gap / closing);
    const p = positionAt(c, at);
    const inside =
      along(d, positionAt(start, at), p) >= -this.tolerance &&
      along(d, p, positionAt(end, at)) >= -this.tolerance;
    return inside ? at : Infinity;
  }
}

// ---------------------------------------------------------------------------
// Main algorithm
// ---------------------------------------------------------------------------

/**
 * Compute the straight skeleton of a simple polygon.
 * The polygon vertices must define a simple (non-self-intersecting) polygon.
 * They will be reordered to CCW if necessary.
 *
 * @returns The skeleton, or an error if its faces do not cover the polygon exactly once.
 */
export function computeStraightSkeleton(polygon: SkPoint2D[]): Result<StraightSkeleton> {
  if (polygon.length < 3) {
    return ok({ nodes: [], faces: [] });
  }

  try {
    return ok(skeletonOf(polygon));
  } catch (e: unknown) {
    return err(
      computationError(
        BrepErrorCode.STRAIGHT_SKELETON_FAILED,
        e instanceof Error ? e.message : String(e),
        e
      )
    );
  }
}

function skeletonOf(polygon: SkPoint2D[]): StraightSkeleton {
  const area = signedArea(polygon);
  const size = Math.max(...polygon.map((p) => distance(p, cyclic(polygon, 0))));
  const tolerance = 1e-7 * size;
  const poly = (area < 0 ? [...polygon].reverse() : polygon).filter(
    (p, i, all) => distance(p, cyclic(all, i + 1)) > tolerance
  );
  const wavefront = new Wavefront(poly, tolerance);
  const faces = wavefront.run();
  // The signed areas always add up to the area of the polygon. A face that is inside out shows
  // only in the absolute areas.
  const covered = faces.reduce((sum, face) => sum + Math.abs(signedArea(face.vertices)), 0);
  if (!(Math.abs(covered - Math.abs(area)) < 1e-6 * Math.abs(area))) {
    throw new Error('The skeleton faces do not cover the polygon exactly once');
  }
  return { nodes: wavefront.nodes, faces };
}
