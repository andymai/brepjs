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

/** Two edges with a smaller sine between them are parallel. This is the noise of the numbers only. */
const PARALLEL = 1e-12;

/** The start of an edge on the wavefront. It moves by (vx, vy) for each unit of height. */
interface Corner extends SkPoint2D {
  readonly edge: number;
  readonly vx: number;
  readonly vy: number;
  readonly reflex: boolean;
  /** For a new corner of two edges with opposite directions: the sine between them. Else infinite. */
  readonly spread: number;
}

interface WavefrontEvent {
  /** The height from now to the event. */
  readonly rise: number;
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

/** Steps of the height keep the position of a fast corner accurate. An absolute height does not. */
function moved(c: Corner, rise: number): Corner {
  if (rise === 0) return c;
  return { ...c, x: c.x + c.vx * rise, y: c.y + c.vy * rise, spread: Infinity };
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
    const parallel = Math.abs(sin) < PARALLEL;
    // Both formulas give the same value. Each branch uses the one that keeps its precision.
    const slide = cos > 0 ? -sin / (1 + cos) : (cos - 1) / (parallel ? PARALLEL : sin);
    return {
      x: p.x,
      y: p.y,
      edge,
      vx: slide * a.x - a.y,
      vy: slide * a.y + a.x,
      reflex: sin < -PARALLEL,
      // On the polygon itself, a narrow angle is a real part of the outline.
      spread: cos < 0 && (h > 0 || parallel) ? Math.abs(sin) : Infinity,
    };
  }

  /** The index of the node at p. Events at the same place share one node. */
  private node(p: SkPoint2D, height: number): number {
    const found = this.nodes.findIndex((n) => distance(n, p) <= this.tolerance);
    return found < 0 ? this.nodes.push({ x: p.x, y: p.y, height }) - 1 : found;
  }

  /** Moves a loop up from the height h until nothing is left of it. */
  private raise(loop: readonly Corner[], h: number): Chains {
    // Only a split is recursive. With a level for each edge that ends, a circle fills the memory.
    const joins: Array<{ before: number; gone: number; next: number; node: number }> = [];
    let offset = 0;
    while (loop.length > 2) {
      const event = this.nextEvent(loop);
      const risen = loop.map((c) => moved(c, event.rise));
      loop = [...risen.slice(event.index), ...risen.slice(0, event.index)];
      h += event.rise;
      offset = event.offset;
      if (offset) break;
      // The first edge has no length left, so its two neighbors meet.
      const before = cyclic(loop, -1).edge;
      const gone = cyclic(loop, 0);
      const next = cyclic(loop, 1);
      // The slower corner has the more accurate position.
      const p = Math.hypot(gone.vx, gone.vy) < Math.hypot(next.vx, next.vy) ? gone : next;
      joins.push({ before, gone: gone.edge, next: next.edge, node: this.node(p, h) });
      loop = [this.corner(before, next.edge, p, h), ...loop.slice(2)];
    }
    const chains = offset ? this.split(loop, h, offset) : this.close(loop, h);
    for (const { before, gone, next, node } of joins.reverse()) {
      chainOf(chains, before).unshift(node);
      chainOf(chains, next).push(node);
      chains.set(gone, [node]);
    }
    return chains;
  }

  /** Ends a loop that has only two edges left. */
  private close(loop: readonly Corner[], h: number): Chains {
    // Two edges with opposite directions leave a ridge between two new corners. In all other cases
    // the two corners are one point, and a new corner is more accurate than one that moved.
    const fresh = loop.filter((c) => c.spread < Infinity);
    const nodes = loop.map((c) => this.node(fresh.length === 1 ? cyclic(fresh, 0) : c, h));
    return new Map(loop.map((c, i) => [c.edge, [cyclic(nodes, i + 1), cyclic(nodes, i)]]));
  }

  /** The first corner of the loop is reflex and meets an edge, which cuts the loop in two. */
  private split(loop: readonly Corner[], h: number, offset: number): Chains {
    const p = cyclic(loop, 0);
    const before = cyclic(loop, -1).edge;
    const hit = cyclic(loop, offset).edge;
    const node = this.node(p, h);
    const first = this.raise([this.corner(hit, p.edge, p, h), ...loop.slice(1, offset + 1)], h);
    const second = this.raise([this.corner(before, hit, p, h), ...loop.slice(offset + 1)], h);
    chainOf(first, p.edge).push(node);
    chainOf(second, before).unshift(node);
    const chain = [...chainOf(second, hit), node, ...chainOf(first, hit)];
    return new Map([...first, ...second, [hit, chain]]);
  }

  private nextEvent(loop: readonly Corner[]): WavefrontEvent {
    const lengths = loop.map((c, i) => along(cyclic(this.dirs, c.edge), c, cyclic(loop, i + 1)));
    // The edges of a spike have no space between them, so the shorter one ends now. Where more than
    // one edge ends, the shortest is first: only the others can have a spike at both ends.
    const spikes = loop.map(
      ({ spread }, i) =>
        spread * Math.min(cyclic(lengths, i - 1), cyclic(lengths, i)) <= this.tolerance
    );
    const ending = lengths.map((length, i) =>
      length <= this.tolerance ||
      (spikes[i] && length <= cyclic(lengths, i - 1)) ||
      (cyclic(spikes, i + 1) && length <= cyclic(lengths, i + 1))
        ? length
        : Infinity
    );
    const shortest = Math.min(...ending);
    if (shortest < Infinity) return { rise: 0, index: ending.indexOf(shortest), offset: 0 };

    let event: WavefrontEvent = { rise: Infinity, index: 0, offset: 0 };
    loop.forEach((c, index) => {
      const next = cyclic(loop, index + 1);
      const d = cyclic(this.dirs, c.edge);
      const shrink = d.x * (c.vx - next.vx) + d.y * (c.vy - next.vy);
      const rise = shrink > 0 ? cyclic(lengths, index) / shrink : Infinity;
      if (rise < event.rise) event = { rise, index, offset: 0 };
      for (let offset = 2; c.reflex && offset < loop.length - 2; offset++) {
        const start = cyclic(loop, index + offset);
        const splitRise = this.splitRise(c, start, cyclic(loop, index + offset + 1));
        if (splitRise < event.rise) event = { rise: splitRise, index, offset };
      }
    });
    if (event.rise === Infinity) throw new Error('The wavefront does not close');
    return event;
  }

  /** The height from now to the point where a reflex corner meets an edge, or Infinity. */
  private splitRise(c: Corner, start: Corner, end: Corner): number {
    const d = cyclic(this.dirs, start.edge);
    const inward = { x: -d.y, y: d.x };
    const gap = along(inward, start, c);
    const closing = 1 - inward.x * c.vx - inward.y * c.vy;
    if (gap < -this.tolerance || closing < PARALLEL) return Infinity;
    const rise = Math.max(0, gap / closing);
    const p = moved(c, rise);
    const inside =
      along(d, moved(start, rise), p) >= -this.tolerance &&
      along(d, p, moved(end, rise)) >= -this.tolerance;
    return inside ? rise : Infinity;
  }
}

// ---------------------------------------------------------------------------
// Main algorithm
// ---------------------------------------------------------------------------

/**
 * Compute the straight skeleton of a simple polygon.
 * The polygon vertices must define a simple (non-self-intersecting) polygon.
 * They will be reordered to CCW if necessary.
 * Returns an error if the areas of the faces do not add up to the area of the polygon.
 */
export function computeStraightSkeleton(polygon: SkPoint2D[]): Result<StraightSkeleton> {
  if (polygon.length < 3) {
    return ok({ nodes: [], faces: [] });
  }

  try {
    return ok(skeletonOf(polygon));
  } catch (e: unknown) {
    // Each split is one more level of recursion, so a long outline can fill the stack.
    const tooLong = e instanceof RangeError && 'The polygon has too many corners';
    return err(
      computationError(
        BrepErrorCode.STRAIGHT_SKELETON_FAILED,
        tooLong || (e instanceof Error ? e.message : String(e)),
        e
      )
    );
  }
}

function skeletonOf(polygon: SkPoint2D[]): StraightSkeleton {
  const area = signedArea(polygon);
  const size = Math.max(...polygon.map((p) => distance(p, cyclic(polygon, 0))));
  // The kernel sews a gap of up to 1e-6 and accepts a face that is up to 1e-7 out of its plane. Both
  // limits are absolute, so the distance at which nodes join does not increase with the size.
  const tolerance = Math.max(Math.min(3e-7, 1e-6 * size), 1e-11 * size);
  const poly = (area < 0 ? [...polygon].reverse() : polygon).filter(
    (p, i, all) => distance(p, cyclic(all, i + 1)) > tolerance
  );
  const wavefront = new Wavefront(poly, tolerance);
  const faces = wavefront.run();
  // The signed areas always add up to the area of the polygon. A face that is inside out shows
  // only in the absolute areas.
  const covered = faces.reduce((sum, face) => sum + Math.abs(signedArea(face.vertices)), 0);
  if (!(Math.abs(covered - Math.abs(area)) < 1e-6 * Math.abs(area))) {
    throw new Error('The areas of the skeleton faces do not add up to the polygon');
  }
  return { nodes: wavefront.nodes, faces };
}
