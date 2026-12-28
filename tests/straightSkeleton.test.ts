import { describe, expect, it } from 'vitest';
import { computeStraightSkeleton } from '@/operations/straightSkeleton.js';
import { unwrap } from '@/index.js';

const points = (text: string) =>
  text.split(' ').map((pair) => {
    const [x = NaN, y = NaN] = pair.split(',').map(Number);
    return { x, y };
  });

describe('computeStraightSkeleton', () => {
  it.each<[string, string, Array<[number, number, number]>]>([
    ['square', '0,0 10,0 10,10 0,10', [[5, 5, 5]]],
    // prettier-ignore
    ['rectangle', '0,0 20,0 20,10 0,10', [[5, 5, 5], [15, 5, 5]]],
    // prettier-ignore
    ['L shape', '0,0 12,0 12,4 4,4 4,12 0,12', [[2, 2, 2], [2, 10, 2], [10, 2, 2]]],
    // prettier-ignore
    ['split', '0,0 16,0 16,10.5 8,4.5 0,10.5', [[3.5, 3.5, 3.5], [8, 2, 2], [12.5, 3.5, 3.5]]],
  ])('puts each node at its correct height: %s', (_name, text, expected) => {
    for (const polygon of [points(text), points(text).reverse()]) {
      const { nodes, faces } = unwrap(computeStraightSkeleton(polygon));
      const found = [...nodes].sort((a, b) => a.x - b.x || a.y - b.y);
      expect(faces).toHaveLength(polygon.length);
      expect(found).toHaveLength(expected.length);
      expected.forEach(([x, y, height], i) => {
        expect(found[i]?.x).toBeCloseTo(x, 9);
        expect(found[i]?.y).toBeCloseTo(y, 9);
        expect(found[i]?.height).toBeCloseTo(height, 9);
      });
    }
  });

  it.each(['0,0 10,10 10,0 0,6', '0,0 5,0 10,0'])('returns an error for %s', (text) => {
    const result = computeStraightSkeleton(points(text));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('STRAIGHT_SKELETON_FAILED');
  });

  it('gives a correct skeleton far from the origin', () => {
    const polygon = points('0,0 4,0 0,3').map(({ x, y }) => ({ x: x + 1e7, y: y - 1e7 }));
    const [node] = unwrap(computeStraightSkeleton(polygon)).nodes;
    expect(node?.height).toBeCloseTo(1, 6);
  });

  it('computes skeleton for a square', () => {
    const polygon = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    const skeleton = unwrap(computeStraightSkeleton(polygon));
    expect(skeleton.nodes.length).toBeGreaterThanOrEqual(1);
    const center = skeleton.nodes.find((n) => Math.abs(n.x - 5) < 0.1 && Math.abs(n.y - 5) < 0.1);
    expect(center).toBeDefined();
    expect(skeleton.faces.length).toBe(4);
  });

  it('computes skeleton for an L-shape', () => {
    const polygon = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 10 },
      { x: 0, y: 10 },
    ];
    const skeleton = unwrap(computeStraightSkeleton(polygon));
    expect(skeleton.faces.length).toBe(6);
  });

  it('computes skeleton for a rectangle (non-square)', () => {
    const polygon = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
      { x: 0, y: 10 },
    ];
    const skeleton = unwrap(computeStraightSkeleton(polygon));
    expect(skeleton.faces.length).toBe(4);
    // Rectangle produces 2 ridge nodes (not 1 center like a square)
    expect(skeleton.nodes.length).toBeGreaterThanOrEqual(1);
  });

  it('handles degenerate input (fewer than 3 vertices)', () => {
    expect(unwrap(computeStraightSkeleton([])).faces.length).toBe(0);
    expect(unwrap(computeStraightSkeleton([{ x: 0, y: 0 }])).faces.length).toBe(0);
    expect(
      unwrap(
        computeStraightSkeleton([
          { x: 0, y: 0 },
          { x: 1, y: 0 },
        ])
      ).faces.length
    ).toBe(0);
  });

  it('handles CW polygon (auto-reverses to CCW)', () => {
    // CW square (reversed winding)
    const polygon = [
      { x: 0, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
      { x: 0, y: 0 },
    ];
    const skeleton = unwrap(computeStraightSkeleton(polygon));
    expect(skeleton.faces.length).toBe(4);
    expect(skeleton.nodes.length).toBeGreaterThanOrEqual(1);
  });

  it('computes skeleton for a triangle', () => {
    const polygon = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: 8.66 },
    ];
    const skeleton = unwrap(computeStraightSkeleton(polygon));
    expect(skeleton.faces.length).toBe(3);
    expect(skeleton.nodes.length).toBe(1);
  });

  it('computes skeleton for a cross/plus shape (triggers split events)', () => {
    // Plus sign shape — concave vertices create reflex angles that trigger split events
    const polygon = [
      { x: 3, y: 0 },
      { x: 7, y: 0 },
      { x: 7, y: 3 },
      { x: 10, y: 3 },
      { x: 10, y: 7 },
      { x: 7, y: 7 },
      { x: 7, y: 10 },
      { x: 3, y: 10 },
      { x: 3, y: 7 },
      { x: 0, y: 7 },
      { x: 0, y: 3 },
      { x: 3, y: 3 },
    ];
    const skeleton = unwrap(computeStraightSkeleton(polygon));
    expect(skeleton.faces.length).toBe(12);
    expect(skeleton.nodes.length).toBeGreaterThanOrEqual(1);
  });

  it('computes skeleton for a pentagon', () => {
    const polygon = [
      { x: 5, y: 0 },
      { x: 10, y: 3.5 },
      { x: 8, y: 9 },
      { x: 2, y: 9 },
      { x: 0, y: 3.5 },
    ];
    const skeleton = unwrap(computeStraightSkeleton(polygon));
    expect(skeleton.faces.length).toBe(5);
    expect(skeleton.nodes.length).toBeGreaterThanOrEqual(1);
  });

  it('computes skeleton for arrow shape (reflex vertex)', () => {
    // Arrow pointing right — has one reflex vertex
    const polygon = [
      { x: 0, y: 2 },
      { x: 6, y: 2 },
      { x: 6, y: 0 },
      { x: 10, y: 4 },
      { x: 6, y: 8 },
      { x: 6, y: 6 },
      { x: 0, y: 6 },
    ];
    const skeleton = unwrap(computeStraightSkeleton(polygon));
    expect(skeleton.faces.length).toBe(7);
    expect(skeleton.nodes.length).toBeGreaterThanOrEqual(1);
  });
});
