import { describe, expect, it, beforeAll } from 'vitest';
import { initKernel } from './setup.js';
import { importSVGPathD, importSVG } from '@/index.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

describe('importSVGPathD', () => {
  it('parses a simple rectangle', () => {
    const result = importSVGPathD('M 0 0 L 10 0 L 10 10 L 0 10 Z');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 4 line segments (3 L commands + 1 Z close)
    expect(result.value.curves).toHaveLength(4);
  });

  it('parses relative line commands', () => {
    const result = importSVGPathD('M 0 0 l 10 0 l 0 10 l -10 0 z');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(4);
  });

  it('parses H and V commands', () => {
    const result = importSVGPathD('M 0 0 H 10 V 10 H 0 Z');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(4);
  });

  it('parses relative h and v commands', () => {
    const result = importSVGPathD('M 0 0 h 10 v 10 h -10 z');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(4);
  });

  it('parses cubic bezier (C command)', () => {
    const result = importSVGPathD('M 0 0 C 10 0 10 10 0 10');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(1);
  });

  it('parses smooth cubic bezier (S command)', () => {
    const result = importSVGPathD('M 0 0 C 5 0 10 5 10 10 S 15 20 20 20');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(2);
  });

  it('parses quadratic bezier (Q command)', () => {
    const result = importSVGPathD('M 0 0 Q 10 5 20 0');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(1);
  });

  it('parses smooth quadratic bezier (T command)', () => {
    const result = importSVGPathD('M 0 0 Q 10 5 20 0 T 40 0');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(2);
  });

  it('parses arc command (A)', () => {
    const result = importSVGPathD('M 10 80 A 25 25 0 0 1 50 80');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(1);
  });

  describe('arc geometry matches the SVG spec', () => {
    function sampled(d: string): [number, number][] {
      const result = importSVGPathD(d);
      if (!result.ok) throw new Error(result.error.message);
      using blueprint = result.value;
      return blueprint.curves.flatMap((curve) => {
        const first = curve.firstParameter;
        const span = curve.lastParameter - first;
        return Array.from({ length: 256 }, (_, i) => curve.value(first + (span * i) / 256));
      });
    }

    function shoelaceArea(points: [number, number][]): number {
      let twice = 0;
      for (let i = 0; i < points.length; i++) {
        const [x0, y0] = points[i] ?? [NaN, NaN];
        const [x1, y1] = points[(i + 1) % points.length] ?? [NaN, NaN];
        twice += x0 * y1 - x1 * y0;
      }
      return Math.abs(twice) / 2;
    }

    // Each path is one closed shape, so the enclosed area is the browser's area.
    it.each([
      [
        'circle, sweep=1 quarter arcs',
        'M 20 10 A 10 10 0 0 1 30 20 A 10 10 0 0 1 20 30 A 10 10 0 0 1 10 20 A 10 10 0 0 1 20 10 Z',
        Math.PI * 100,
      ],
      [
        'circle, sweep=0 quarter arcs',
        'M 20 10 A 10 10 0 0 0 10 20 A 10 10 0 0 0 20 30 A 10 10 0 0 0 30 20 A 10 10 0 0 0 20 10 Z',
        Math.PI * 100,
      ],
      [
        'circle, 270° large arc and 90° arc',
        'M 30 20 A 10 10 0 1 1 20 10 A 10 10 0 0 1 30 20 Z',
        Math.PI * 100,
      ],
      [
        'ellipse 20×10, quarter arcs',
        'M 30 10 A 20 10 0 0 1 50 20 A 20 10 0 0 1 30 30 A 20 10 0 0 1 10 20 A 20 10 0 0 1 30 10 Z',
        Math.PI * 200,
      ],
      [
        'ellipse 20×10, large arc and small arc',
        'M 50 20 A 20 10 0 1 1 30 10 A 20 10 0 0 1 50 20 Z',
        Math.PI * 200,
      ],
      [
        'radii too small for the chord scale up to a half circle',
        'M 0 0 A 1 1 0 0 1 20 0 Z',
        (Math.PI * 100) / 2,
      ],
    ])('%s', (_name, d, expected) => {
      expect(shoelaceArea(sampled(d))).toBeCloseTo(expected, 0);
    });

    it('a sweep=1 half circle from (0,0) to (20,0) passes through (10,-10)', () => {
      // The import flips Y, so SVG (10,-10) is (10,10) in the blueprint.
      const points = sampled('M 0 0 A 10 10 0 0 1 20 0');
      const top = points.reduce((best, p) => (p[1] > best[1] ? p : best));
      expect(top[0]).toBeCloseTo(10, 1);
      expect(top[1]).toBeCloseTo(10, 1);
    });

    it('reads the x-axis rotation of an elliptical arc', () => {
      // Points on an ellipse with radii 20 and 10, rotated 30° in SVG coordinates.
      const phi = Math.PI / 6;
      const onEllipse = (t: number): [number, number] => [
        20 * Math.cos(t) * Math.cos(phi) - 10 * Math.sin(t) * Math.sin(phi),
        20 * Math.cos(t) * Math.sin(phi) + 10 * Math.sin(t) * Math.cos(phi),
      ];
      const [x0, y0] = onEllipse(0);
      const [x1, y1] = onEllipse(Math.PI / 2);
      const points = sampled(`M ${x0} ${y0} A 20 10 30 0 1 ${x1} ${y1}`);

      const first = points[0] ?? [NaN, NaN];
      expect(first[0]).toBeCloseTo(x0, 6);
      expect(first[1]).toBeCloseTo(-y0, 6);
      for (const [x, y] of points) {
        const sx = x;
        const sy = -y;
        const u = sx * Math.cos(phi) + sy * Math.sin(phi);
        const v = -sx * Math.sin(phi) + sy * Math.cos(phi);
        expect((u / 20) ** 2 + (v / 10) ** 2).toBeCloseTo(1, 6);
      }
      const [mx, my] = onEllipse(Math.PI / 4);
      const nearest = Math.min(...points.map(([x, y]) => Math.hypot(x - mx, y + my)));
      expect(nearest).toBeLessThan(0.2);
    });
  });

  it('handles degenerate arc (zero radius) as line', () => {
    const result = importSVGPathD('M 0 0 A 0 0 0 0 1 10 10');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(1);
  });

  it('parses implicit L after M', () => {
    // After first M pair, additional pairs are treated as L
    const result = importSVGPathD('M 0 0 10 0 10 10 0 10 Z');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.curves).toHaveLength(4);
  });

  it('returns error for empty path', () => {
    const result = importSVGPathD('');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('SVG_EMPTY_PATH');
  });

  it('flips Y axis (SVG Y-down to brepjs Y-up)', () => {
    const result = importSVGPathD('M 0 0 L 10 5');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The endpoint should have negated Y
    const curve = result.value.curves[0];
    expect(curve).toBeDefined();
    // First point: [0, 0] → [0, -0] = [0, 0]
    // End point: [10, 5] → [10, -5]
    const lastPoint = curve!.lastPoint; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    expect(lastPoint[0]).toBeCloseTo(10);
    expect(lastPoint[1]).toBeCloseTo(-5);
  });
});

describe('importSVG', () => {
  it('extracts paths from SVG string', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">
      <path d="M 0 0 L 10 0 L 10 10 Z" />
      <path d="M 20 20 L 30 20 L 30 30 Z" />
    </svg>`;
    const result = importSVG(svg);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(2);
  });

  it('finds paths whose tag name is followed by a newline or tab (Inkscape layout)', () => {
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg">',
      '  <path',
      '     id="path1"',
      '     d="M 0 0 L 10 0 L 10 10 Z" />',
      '  <path\td="M 0 0 L 5 0 L 5 5 L 0 5 Z"\tstyle="fill:none" />',
      '</svg>',
    ].join('\n');
    const result = importSVG(svg);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((bp) => bp.curves.length)).toEqual([3, 4]);
  });

  it('ignores attributes whose name merely ends in d', () => {
    const svg = '<svg><path data-d="M 0 0 L 1 0 Z" d="M 0 0 L 10 0 L 10 10 L 0 10 Z" /></svg>';
    const result = importSVG(svg);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0]?.curves).toHaveLength(4);
  });

  it('does not treat other elements starting with "path" as paths', () => {
    const svg = '<svg><pathology d="M 0 0 L 10 0 L 10 10 Z" /></svg>';
    const result = importSVG(svg);
    expect(result.ok).toBe(false);
  });

  it('handles single-quoted d attributes', () => {
    const svg = `<svg><path d='M 0 0 L 10 0 L 10 10 Z' /></svg>`;
    const result = importSVG(svg);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
  });

  it('returns error for SVG with no paths', () => {
    const svg = `<svg><rect width="10" height="10" /></svg>`;
    const result = importSVG(svg);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('SVG_NO_PATHS');
  });

  it('skips paths that produce no curves', () => {
    // One valid path, one invalid empty path
    const svg = `<svg>
      <path d="M 0 0 L 10 0 L 10 10 Z" />
      <path d="" />
    </svg>`;
    const result = importSVG(svg);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
  });
});
