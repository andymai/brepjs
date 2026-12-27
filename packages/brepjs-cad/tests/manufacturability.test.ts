import { describe, it, expect, beforeAll } from 'vitest';
import * as brep from 'brepjs';
import type { Drawing, Edge, Sketch } from 'brepjs';
import {
  init,
  box,
  cylinder,
  cut,
  draw,
  drawCircle,
  extrude,
  fillet,
  fuse,
  intersect,
  edgeFinder,
  sketchFace,
  unwrap,
  compound,
} from 'brepjs';
import { runChecks } from '@/verify/checks.js';
import { emptyReport } from '@/verify/report.js';
import { digestMetrics, formatDigest } from '../bench/metrics.js';
import { formatScorecard, type Scorecard } from '../bench/score.js';
import { missingFeatures, type Verdict } from '../bench/judge.js';

beforeAll(async () => {
  await init();
}, 30000);

function faceOf(drawing: Drawing, ...at: Parameters<Drawing['sketchOnPlane']>) {
  const sketch = drawing.sketchOnPlane(...at) as Sketch;
  const face = sketchFace(sketch);
  sketch.delete();
  drawing.delete();
  return face;
}

describe('manufacturability metrics (runChecks --metrics)', () => {
  it('classifies interfering vs separate body pairs and measures the overlap', () => {
    using a = box(10, 10, 10); // spans [0,10]^3
    using b = box(10, 10, 10, { at: [8, 5, 5] }); // x [3,13] → shares a 7×10×10 block with a
    using c = box(10, 10, 10, { at: [40, 0, 0] }); // far from both
    using assembly = compound([a, b, c]);
    const r = runChecks(brep, assembly, { metrics: true });

    expect(r.bodies?.length).toBe(3);
    expect(r.bodies?.every((bd) => bd.valid && bd.volume > 0)).toBe(true);
    const find = (i: number, j: number) => r.bodyRelations?.find((x) => x.a === i && x.b === j);
    expect(find(0, 1)?.relation).toBe('interfering');
    expect(find(0, 1)?.interferenceVolume).toBeCloseTo(700, 3);
    expect(find(0, 2)?.relation).toBe('separate');
    expect(find(1, 2)?.relation).toBe('separate');
    expect(r.manufacturability?.violations).toEqual([]);
  });

  it('tells coplanar-touching bodies apart from overlapping ones (the loose-compound signal)', () => {
    using a = box(10, 10, 10); // x [0,10]
    using b = box(10, 10, 10, { at: [15, 5, 5] }); // x [10,20] — shares the x=10 face
    using assembly = compound([a, b]);
    const r = runChecks(brep, assembly, { metrics: true });
    const rel = r.bodyRelations?.find((x) => x.a === 0 && x.b === 1);
    expect(rel?.relation).toBe('touching');
    expect(rel?.interferenceVolume).toBeUndefined();
  });

  it('marks a body that lies wholly inside another as nested', () => {
    using outer = box(20, 20, 20); // [0,20]^3
    using inner = box(4, 4, 4, { at: [10, 10, 10] }); // [8,12]^3, inside outer
    using assembly = compound([outer, inner]);
    const r = runChecks(brep, assembly, { metrics: true });
    const rel = r.bodyRelations?.find((x) => x.a === 0 && x.b === 1);
    expect(rel?.relation).toBe('nested');
    expect(rel?.interferenceVolume).toBeCloseTo(64, 3);
  });

  it('omits all metric fields when not requested (author --check hot path)', () => {
    const r = runChecks(brep, box(10, 10, 10));
    expect(r.bodies).toBeUndefined();
    expect(r.bodyRelations).toBeUndefined();
    expect(r.manufacturability).toBeUndefined();
  });

  it('a single solid gets manufacturability but no bodies/relations', () => {
    const r = runChecks(brep, box(10, 10, 10), { metrics: true });
    expect(r.manufacturability).toBeDefined();
    expect(r.manufacturability?.violations).toEqual([]);
    expect(r.bodies).toBeUndefined();
    expect(r.bodyRelations).toBeUndefined();
    expect(digestMetrics(r)?.bodyCount).toBe(1);
  });

  it('counts no body in a part that is only a face', () => {
    using circle = faceOf(drawCircle(4), 'XY');
    const r = runChecks(brep, circle, { metrics: true });
    expect(digestMetrics(r)?.bodyCount).toBe(0);
  });

  it('counts no body in an empty intersection', () => {
    using a = box(10, 10, 10);
    using b = box(10, 10, 10, { at: [40, 0, 0] });
    using empty = unwrap(intersect(a, b));
    const r = runChecks(brep, empty, { metrics: true });
    expect(digestMetrics(r)?.bodyCount).toBe(0);
  });
});

describe('bore detection (--metrics)', () => {
  it('detects a drilled bore: count, radius, and an axis', () => {
    const blank = box(40, 40, 30, { centered: true });
    const bored = unwrap(cut(blank, cylinder(4, 40, { at: [0, 0, -20] })));
    const m = runChecks(brep, bored, { metrics: true }).manufacturability;
    expect(m?.bores?.length).toBe(1);
    expect(m?.minRadius).toBeCloseTo(4, 1);
    expect(m?.bores?.[0]?.radius).toBeCloseTo(4, 1);
    // bore runs along Z → axis direction is ~(0,0,±1)
    expect(Math.abs(m?.bores?.[0]?.axisDir?.[2] ?? 0)).toBeCloseTo(1, 2);
  });

  it('excludes convex edge fillets — not counted as bores, not in minRadius', () => {
    const b = box(40, 30, 20, { centered: true });
    const filleted = unwrap(fillet(b, edgeFinder().inDirection('Z').findAll(b), 3));
    const m = runChecks(brep, filleted, { metrics: true }).manufacturability;
    expect(m?.bores).toBeUndefined();
    expect(m?.minRadius).toBeUndefined();
  });

  it('an external shaft sets minRadius but is not an internal bore', () => {
    const m = runChecks(brep, cylinder(5, 20), { metrics: true }).manufacturability;
    expect(m?.minRadius).toBeCloseTo(5, 1);
    expect(m?.bores).toBeUndefined();
  });

  // Recall regression (#1551): the centroid-based radial was degenerate for a full cylinder
  // (centroid on the axis) so the bore/shaft sign was random — these genuine through-holes
  // were undercounted. The drilled-bracket playground example reported bores: 0.
  it('detects the drilled-bracket through-hole even after a corner fillet', () => {
    const drilled = unwrap(cut(box(30, 20, 10), cylinder(5, 15, { at: [15, 10, -2] })));
    const part = unwrap(fillet(drilled, edgeFinder().inDirection('Z').findAll(drilled), 1.5));
    const m = runChecks(brep, part, { metrics: true }).manufacturability;
    expect(m?.bores?.length).toBe(1);
    expect(m?.bores?.[0]?.radius).toBeCloseTo(5, 1);
  });

  it('detects all four corner mount holes (nema-stepper recall)', () => {
    let plate: brep.AnyShape = box(40, 40, 8, { centered: true });
    const corners: Array<[number, number]> = [
      [15, 15],
      [-15, 15],
      [15, -15],
      [-15, -15],
    ];
    for (const [x, y] of corners) {
      plate = unwrap(cut(plate, cylinder(2, 12, { at: [x, y, -6] })));
    }
    const m = runChecks(brep, plate, { metrics: true }).manufacturability;
    expect(m?.bores?.length).toBe(4);
    expect(m?.minRadius).toBeCloseTo(2, 1);
  });

  it('counts a hole drawn as two arcs as one bore', () => {
    using blank = box(40, 40, 10);
    using circle = faceOf(drawCircle(4), 'XY', [20, 20, 0]);
    using tool = unwrap(extrude(circle, 10));
    using part = unwrap(cut(blank, tool));
    const m = runChecks(brep, part, { metrics: true }).manufacturability;
    expect(m?.bores?.length).toBe(1);
    expect(m?.bores?.[0]?.radius).toBeCloseTo(4, 3);
  });

  it('frees the edges that it reads to join the arcs of a hole', () => {
    const read: Edge[] = [];
    const sharedEdges: typeof brep.sharedEdges = (a, b) => {
      const edges = brep.sharedEdges(a, b);
      read.push(...(edges as Edge[]));
      return edges;
    };
    using blank = box(40, 40, 10);
    using circle = faceOf(drawCircle(4), 'XY', [20, 20, 0]);
    using tool = unwrap(extrude(circle, 10));
    using part = unwrap(cut(blank, tool));
    runChecks({ ...brep, sharedEdges }, part, { metrics: true });
    expect(read.length).toBeGreaterThan(0);
    expect(read.filter((edge) => !edge.disposed)).toEqual([]);
  });

  it('keeps aligned holes in two separate walls as two bores', () => {
    using blank = box(40, 40, 30);
    using slot = box(20, 40, 30, { at: [20, 20, 20] });
    using bracket = unwrap(cut(blank, slot));
    using pin = cylinder(4, 40, { at: [0, 20, 20], axis: [1, 0, 0] });
    using part = unwrap(cut(bracket, pin));
    const m = runChecks(brep, part, { metrics: true }).manufacturability;
    expect(m?.bores?.length).toBe(2);
  });

  it('keeps aligned holes in two slanted walls as two bores', () => {
    const slantedWall = (x: number) =>
      faceOf(
        draw([x, 0])
          .lineTo([x + 2, 0])
          .lineTo([x + 32, 30])
          .lineTo([x + 30, 30])
          .close(),
        'XZ'
      );
    using leftFace = slantedWall(0);
    using rightFace = slantedWall(5);
    using left = unwrap(extrude(leftFace, [0, 30, 0]));
    using right = unwrap(extrude(rightFace, [0, 30, 0]));
    using floor = box(40, 30, 2, { at: [0, 0, -2] });
    using onFloor = unwrap(fuse(floor, left));
    using walls = unwrap(fuse(onFloor, right));
    using pin = cylinder(4, 40, { at: [18, 15, 1] });
    using part = unwrap(cut(walls, pin));
    const m = runChecks(brep, part, { metrics: true }).manufacturability;
    expect(m?.bores?.length).toBe(2);
  });

  it.each([3, 4])('counts a hole drawn as %i arcs as one bore', (count) => {
    const at = (angle: number): [number, number] => [
      20 + 4 * Math.cos(angle),
      20 + 4 * Math.sin(angle),
    ];
    const step = (2 * Math.PI) / count;
    let pen = draw(at(0));
    for (let i = 0; i < count; i += 1) {
      pen = pen.threePointsArcTo(at((i + 1) * step), at((i + 0.5) * step));
    }
    using blank = box(40, 40, 10);
    using circle = faceOf(pen.close(), 'XY');
    using tool = unwrap(extrude(circle, 10));
    using part = unwrap(cut(blank, tool));
    const m = runChecks(brep, part, { metrics: true }).manufacturability;
    expect(m?.bores?.length).toBe(1);
    expect(m?.bores?.[0]?.radius).toBeCloseTo(4, 3);
    expect(m?.minRadius).toBeCloseTo(4, 3);
  });

  it('keeps the two radii of a counterbore as two bores', () => {
    using blank = box(40, 40, 10);
    using hole = cylinder(3, 10, { at: [20, 20, 0] });
    using recess = cylinder(6, 4, { at: [20, 20, 6] });
    using drilled = unwrap(cut(blank, hole));
    using part = unwrap(cut(drilled, recess));
    const m = runChecks(brep, part, { metrics: true }).manufacturability;
    expect(m?.bores?.map((b) => Math.round(b.radius)).sort()).toEqual([3, 6]);
  });
});

describe('digestMetrics (pure)', () => {
  it('returns undefined when metrics were not computed', () => {
    expect(digestMetrics(emptyReport())).toBeUndefined();
  });

  it('lists interfering pairs but only counts separate pairs (no O(n²) wall)', () => {
    const report = emptyReport();
    report.bodies = [
      { index: 0, volume: 1000, valid: true },
      { index: 1, volume: 1000, valid: true },
      { index: 2, volume: 1000, valid: true },
    ];
    report.bodyRelations = [
      { a: 0, b: 1, relation: 'interfering', clearance: 0 },
      { a: 0, b: 2, relation: 'separate', clearance: 5 },
      { a: 1, b: 2, relation: 'separate' },
    ];
    report.manufacturability = { violations: [] };
    const d = digestMetrics(report);
    if (!d) throw new Error('expected a digest');
    expect(d.bodyCount).toBe(3);
    expect(d.interferences).toEqual(['bodies 0&1: interfering (clearance 0.00mm)']);
    expect(d.separatePairCount).toBe(2);
    const block = formatDigest(d);
    expect(block).toContain('distinct bodies: 3');
    expect(block).toContain('bodies 0&1: interfering');
    expect(block).toContain('2 other body pair(s) sit apart');
    expect(block).not.toContain('bodies 0&2'); // separate pairs are summarized, not listed
  });

  it('reports overlap volume and lists bodies that touch nothing', () => {
    const report = emptyReport();
    report.bodies = [0, 1, 2, 3].map((index) => ({ index, volume: 1000, valid: true }));
    report.bodyRelations = [
      { a: 0, b: 1, relation: 'interfering', clearance: 0, interferenceVolume: 12.5 },
      { a: 0, b: 2, relation: 'touching', clearance: 0 },
      { a: 0, b: 3, relation: 'separate', clearance: 4 },
      { a: 1, b: 2, relation: 'separate' },
      { a: 1, b: 3, relation: 'separate' },
      { a: 2, b: 3, relation: 'separate' },
    ];
    report.manufacturability = { violations: [] };
    const d = digestMetrics(report);
    if (!d) throw new Error('expected a digest');
    expect(d.interferences).toEqual([
      'bodies 0&1: interfering (overlap 12.50mm³)',
      'bodies 0&2: touching (clearance 0.00mm)',
    ]);
    expect(d.isolatedBodies).toEqual([3]);
    expect(formatDigest(d)).toContain('bodies touching no other body (floating): 3');
  });

  it('does not call a body floating when one of its pairs was not measured', () => {
    const report = emptyReport();
    report.bodies = [0, 1, 2].map((index) => ({ index, volume: 1000, valid: true }));
    // body 2 sits apart from body 1, and its pair with body 0 is missing (a failed check)
    report.bodyRelations = [
      { a: 0, b: 1, relation: 'touching', clearance: 0 },
      { a: 1, b: 2, relation: 'separate', clearance: 3 },
    ];
    report.manufacturability = { violations: [] };
    expect(digestMetrics(report)?.isolatedBodies).toBeUndefined();
  });

  it('does not call a body floating when the relation matrix was truncated', () => {
    const report = emptyReport();
    report.bodies = [0, 1].map((index) => ({ index, volume: 1000, valid: true }));
    report.bodyRelations = [];
    report.manufacturability = { violations: [], relationsTruncated: true };
    expect(digestMetrics(report)?.isolatedBodies).toBeUndefined();
  });

  it('surfaces bore count + smallest radius in the digest', () => {
    const report = emptyReport();
    report.manufacturability = {
      violations: [],
      minRadius: 1.6,
      bores: [
        { radius: 3, axisOrigin: [10, 0, 0], axisDir: [0, 0, 1] },
        { radius: 1.6, axisOrigin: [0, 0, 0], axisDir: [0, 0, 1] },
      ],
    };
    const d = digestMetrics(report);
    if (!d) throw new Error('expected a digest');
    expect(d.internalBores).toBe(2);
    // smallest *bore* radius (1.6), not the global minRadius — derived from bores[]
    expect(d.minBoreRadius).toBe(1.6);
    expect(formatDigest(d)).toContain('internal bores: 2, smallest bore radius 1.60mm');
  });
});

describe('formatScorecard manufacturability axis', () => {
  it('flags mfg:⚠ per result and prints a manufacturable tally', () => {
    const card: Scorecard = {
      model: 'm',
      brepjsVersion: '0.0.0',
      date: '2026-06-20',
      results: [
        {
          id: 'good',
          category: 'mechanical',
          auto: { pass: true, failures: [] },
          judgePass: true,
          manufacturable: true,
        },
        {
          id: 'risky',
          category: 'mechanical',
          auto: { pass: true, failures: [] },
          judgePass: true,
          manufacturable: false,
        },
      ],
    };
    const out = formatScorecard(card);
    expect(out).toContain('risky');
    expect(out).toContain('mfg:⚠');
    expect(out).toContain('manufacturable 50%');
  });
});

describe('missingFeatures (decomposed rubric)', () => {
  const verdict = (features: Verdict['features']): Verdict => ({
    features,
    pass: false,
    quality: null,
    manufacturable: true,
    usedMetrics: false,
    reason: 'x',
  });

  it('lists features that are absent or incorrect', () => {
    const v = verdict([
      { name: 'motor bore', present: true, correct: true },
      { name: 'twisted blades', present: true, correct: false }, // wrong form
      { name: 'mounting holes', present: false, correct: false }, // absent
    ]);
    expect(missingFeatures(v)).toEqual(['twisted blades', 'mounting holes']);
  });

  it('returns empty when every feature is present and correct', () => {
    const v = verdict([{ name: 'hub', present: true, correct: true }]);
    expect(missingFeatures(v)).toEqual([]);
  });
});
