import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import {
  addHoles,
  box,
  compound,
  cut,
  draw,
  drawRoundedRectangle,
  exportSTL,
  flipFaceOrientation,
  fromBREP,
  fuse,
  getFaces,
  getHashCode,
  getKernel,
  measureArea,
  measureVolume,
  mesh,
  normalAt,
  roof,
  sketchCircle,
  sketchRectangle,
  sphere,
  unwrap,
  vecCross,
  vecLength,
  vecSub,
  type AnyShape,
  type Face,
  type ShapeMesh,
  type Sketch,
  type ValidSolid,
} from '@/index.js';
import { addMissingFlatFaces } from '@/kernel/occtWasm/flatFaceMesh.js';
import { unwrap as unwrapId } from '@/kernel/occtWasm/helpers.js';
import type { OcctKernelWasm, OcctWasmModule } from '@/kernel/occtWasm/occtWasmTypes.js';
import { completeFlat, triangulateFlat } from '@/kernel/occtWasm/triangulateFlat.js';
import type { MeshOptions } from '@/kernel/types.js';
import type { Vec3 } from '@/utils/vec3.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

type Parts = { k: OcctKernelWasm; Module: OcctWasmModule };

const corner = (points: ArrayLike<number>, i: number): Vec3 => [
  points[i * 3] ?? NaN,
  points[i * 3 + 1] ?? NaN,
  points[i * 3 + 2] ?? NaN,
];

function volumeOf({ vertices, triangles }: ShapeMesh): number {
  let volume = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => corner(vertices, triangles[i + j] ?? NaN));
    if (!a || !b || !c) continue;
    volume += a[0] * (b[1] * c[2] - b[2] * c[1]);
    volume += a[1] * (b[2] * c[0] - b[0] * c[2]);
    volume += a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return volume / 6;
}

function areaOf({ vertices, triangles }: Pick<ShapeMesh, 'vertices' | 'triangles'>): number {
  let area = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => corner(vertices, triangles[i + j] ?? NaN));
    if (a && b && c) area += vecLength(vecCross(vecSub(b, a), vecSub(c, a))) / 2;
  }
  return area;
}

/** The edges of the triangles without a triangle on their other side. */
function openEdgesOf({ vertices, triangles }: Pick<ShapeMesh, 'vertices' | 'triangles'>): string[] {
  const open = new Set<string>();
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => String(corner(vertices, triangles[i + j] ?? NaN)));
    for (const [from, to] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      if (!open.delete(`${to} ${from}`)) open.add(`${from} ${to}`);
    }
  }
  return [...open];
}

/**
 * A loft that gets wider with its height, and a straight rim on it. The rim starts below the top of
 * the loft, so it is a little wider, and its bottom is a narrow flat face with two almost equal arcs.
 */
function loftWithRim(side: number, height: number, drop: number, sections: number) {
  const inset = (z: number) => side * (1 - Math.sqrt(1 - (1 - z / height) ** 2));
  const section = (z: number, x: number) =>
    drawRoundedRectangle(41.5 + side - x, 41.5, 3.75)
      .translate((x - side) / 2, 0)
      .sketchOnPlane('XY', z) as Sketch;
  const levels = Array.from({ length: sections + 1 }, (_, i) => (height * i) / sections);
  const [first, ...rest] = levels.map((z) => section(z, inset(z)));
  if (!first) throw new Error('expected a section');
  using loft = first.loftWith(rest, { ruled: true });
  using rim = section(height - drop, 0).extrude(drop + 2);
  return unwrap(fuse(loft as ValidSolid, rim as ValidSolid));
}

/** A roof on a star. The rounded corners give its tip some edges of about 1e-6. */
function starRoof(corners: number, radius: number, inner: number, turn: number) {
  const round = (x: number) => Number(x.toFixed(6));
  const at = (i: number): [number, number] => {
    const angle = turn + (i * 2 * Math.PI) / corners;
    const reach = i % 2 ? radius : radius * inner;
    return [round(reach * Math.cos(angle)), round(reach * Math.sin(angle))];
  };
  let pen = draw(at(0));
  for (let i = 1; i < corners; i++) pen = pen.lineTo(at(i));
  using wire = (pen.close().sketchOnPlane('XY') as Sketch).wire;
  return unwrap(roof(wire));
}

/** Add the flat faces to a mesh that has no face at all. */
function meshOfFlatFaces(
  shape: AnyShape,
  options: Partial<MeshOptions> = {},
  kernel?: OcctKernelWasm
) {
  const { k, Module } = getKernel() as unknown as Parts;
  const empty = {
    vertices: new Float32Array(0),
    normals: new Float32Array(0),
    triangles: new Uint32Array(0),
    uvs: new Float32Array(0),
    faceGroups: [],
  };
  const all = { tolerance: 0.01, angularTolerance: 0.5, ...options };
  return addMissingFlatFaces(kernel ?? k, Module, unwrapId(shape.wrapped), all, empty);
}

const plate = () => addHoles(sketchRectangle(20, 20).face(), [sketchCircle(3).wire]);

describe.skipIf(currentKernel !== 'occt-wasm')(
  'a flat face that the kernel gives no triangles',
  () => {
    it.each([
      [18, 25, 0.8, 0.2],
      [28, 10, 0.8, 0.1],
      [36, 20, 0.75, 0.5],
    ])('is in the mesh of a roof with %i corners', (corners, radius, inner, turn) => {
      using solid = starRoof(corners, radius, inner, turn);
      const result = mesh(solid, { tolerance: 0.05, includeUVs: true, cache: false });

      const faces = getFaces(solid).filter((f) => unwrap(measureArea(f)) > 1e-9);
      const faceIds = faces.map((f) => getHashCode(f));
      expect(result.faceGroups.map((g) => g.faceId)).toEqual(expect.arrayContaining(faceIds));
      expect(volumeOf(result) / unwrap(measureVolume(solid))).toBeCloseTo(1, 5);

      expect(result.normals).toHaveLength(result.vertices.length);
      expect(result.uvs).toHaveLength((result.vertices.length / 3) * 2);
      let end = 0;
      for (const { start, count } of result.faceGroups) {
        expect(start).toBe(end);
        end += count;
      }
      expect(end).toBe(result.triangles.length);
    });

    it('is in the mesh of a compound that has the solid two times', () => {
      using solid = starRoof(18, 25, 0.8, 0.2);
      using pair = compound([solid, solid]);
      const result = mesh(pair, { tolerance: 0.05, cache: false });
      const faces = getFaces(solid).filter((f) => unwrap(measureArea(f)) > 1e-9);
      expect(result.faceGroups.map((g) => g.faceId)).toEqual(
        expect.arrayContaining(faces.map((f) => getHashCode(f)))
      );
    });

    it.each(['vertexPosition', 'wireframe', 'uvFromPoint'])(
      'frees the buffer and the shapes when the read of %s fails',
      (name) => {
        const { k } = getKernel() as unknown as Parts;
        const fail = () => {
          throw new Error('read failed');
        };
        const buffer = { size: () => 3, get: fail, getPointsPtr: fail, delete: vi.fn() };
        const failing = new Proxy(k, {
          get(target, key) {
            const value: unknown = Reflect.get(target, key);
            if (key === name) return () => buffer;
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
        using part = plate();
        const before = k.getShapeCount();
        expect(() => meshOfFlatFaces(part, { includeUVs: true }, failing)).toThrow('read failed');
        expect(buffer.delete).toHaveBeenCalledOnce();
        expect(k.getShapeCount()).toBe(before);
      }
    );

    it.each([1, 0.1, 0.01])('is in the mesh of a face alone, at the tolerance %d', (tolerance) => {
      using face = unwrap(fromBREP(readFileSync('tests/fixtures/roof-face.brep', 'utf8')));
      expect(areaOf(mesh(face, { tolerance, cache: false }))).toBeCloseTo(388.008, 3);
      expect(unwrap(measureArea(face as Face))).toBeCloseTo(388.008, 3);
    });

    it('has the round holes, and normals out of the material', () => {
      using up = plate();
      using down = flipFaceOrientation(up);
      for (const [face, z] of [
        [up, normalAt(up)[2]],
        [down, normalAt(down)[2]],
      ] as const) {
        const result = meshOfFlatFaces(face, { includeUVs: true });
        expect(areaOf(result)).toBeCloseTo(400 - 9 * Math.PI, 0);
        expect(areaOf(result)).toBeGreaterThan(400 - 9 * Math.PI);
        expect(new Set(result.normals.filter((_, i) => i % 3 === 2))).toEqual(new Set([z]));
        const [a, b, c] = [0, 1, 2].map((i) => corner(result.vertices, result.triangles[i] ?? NaN));
        if (!a || !b || !c) throw new Error('expected a triangle');
        const turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        expect(Math.sign(turn)).toBe(Math.sign(z));
      }
    });

    it('has no normals and no UV coordinates when the caller wants none', () => {
      using part = plate();
      const result = meshOfFlatFaces(part, { skipNormals: true, includeUVs: false });
      expect(result.triangles.length).toBeGreaterThan(0);
      expect(result.normals).toHaveLength(0);
      expect(result.uvs).toHaveLength(0);
    });

    it('does not change the mesh when the face is not flat', () => {
      using ball = sphere(1);
      expect(meshOfFlatFaces(ball).faceGroups).toHaveLength(0);
    });

    it.each([
      ['a part of the triangles', 5, 30, 1.5, 7],
      ['no triangles', 10, 35, 0.94, 14],
    ])('is closed when the kernel gives %s of a narrow face', (_, side, height, drop, sections) => {
      using solid = loftWithRim(side, height, drop, sections);
      const exact = unwrap(measureVolume(solid));
      for (const options of [
        { tolerance: 0.01, angularTolerance: 0.3 },
        { tolerance: 0.1, angularTolerance: 0.5 },
      ]) {
        const result = mesh(solid, { ...options, cache: false });
        expect(openEdgesOf(result)).toEqual([]);
        expect(volumeOf(result) / exact).toBeCloseTo(1, 3);
      }
    });

    it('is in the mesh two times when a compound has the solid two times', () => {
      using solid = loftWithRim(5, 30, 1.5, 7);
      using pair = compound([solid, solid]);
      const options = { tolerance: 0.01, angularTolerance: 0.3, cache: false };
      const [one, two] = [mesh(solid, options), mesh(pair, options)];
      expect(two.faceGroups).toHaveLength(2 * one.faceGroups.length);
      expect(two.triangles).toHaveLength(2 * one.triangles.length);
      expect(volumeOf(two) / volumeOf(one)).toBeCloseTo(2, 6);
    });

    it('has the other direction in a second solid that shares the face', () => {
      using part = loftWithRim(5, 30, 1.5, 7);
      using block = box(60, 60, 50, { at: [0, 0, 15], centered: true });
      using around = unwrap(cut(block, part));
      using pair = compound([part, around]);
      const options = { tolerance: 0.01, angularTolerance: 0.3, cache: false };
      const result = mesh(pair, options);
      expect(openEdgesOf(result)).toEqual([]);
      expect(volumeOf(result)).toBeCloseTo(60 * 60 * 50, 1);
    });

    it('is in the STL file', () => {
      using solid = starRoof(18, 25, 0.8, 0.2);
      const options = { tolerance: 0.05, angularTolerance: 0.5 };
      const file = unwrap(exportSTL(solid, { ...options, binary: true }));
      const result = mesh(solid, options);
      expect(file.size).toBe(84 + 50 * (result.triangles.length / 3));
      expect(volumeOf(result) / unwrap(measureVolume(solid))).toBeCloseTo(1, 5);
    });

    it('leaves no shape in the arena', () => {
      using solid = starRoof(18, 25, 0.8, 0.2);
      const { k } = getKernel() as unknown as Parts;
      const before = k.getShapeCount();
      mesh(solid, { tolerance: 0.05, cache: false });
      expect(k.getShapeCount()).toBe(before);
    });
  }
);

describe('triangulateFlat', () => {
  const square = (x: number, y: number, size: number): Vec3[] => [
    [x, y, 0],
    [x + size, y, 0],
    [x + size, y + size, 0],
    [x, y + size, 0],
  ];
  const flatArea = (outlines: Vec3[][], triangles: number[]) => {
    const points = outlines.flat();
    let area = 0;
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = triangles.slice(i, i + 3).map((k) => points[k]);
      if (!a || !b || !c) throw new Error('an index has no point');
      const part = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      expect(part).toBeGreaterThan(0);
      area += part / 2;
    }
    return area;
  };

  it('leaves the holes open', () => {
    const holes = [1, 4, 7].flatMap((x) => [1, 4, 7].map((y) => square(x, y, 2).reverse()));
    const outlines = [square(0, 0, 10), ...holes];
    const result = triangulateFlat(outlines);
    expect(result?.normal).toEqual([0, 0, 1]);
    expect(flatArea(outlines, result?.triangles ?? [])).toBeCloseTo(100 - 9 * 4, 9);
  });

  it('finds a way to each hole when many edges are on one line', () => {
    const outer = [0, 0, 4, 0, 4, 0.25, 3.75, 0.25, 3.75, 0.75, 4, 0.75, 4, 4, 0, 4];
    const holes = [
      [0.25, 1.25, 0.75, 1.75, 0.75, 1.25],
      [1.25, 0.75, 1.75, 0.75, 1.75, 0.25],
      [1.25, 1.75, 1.75, 1.75, 1.75, 1.25],
      [1.25, 2.25, 1.75, 2.75, 1.75, 2.25],
      [2.25, 2.25, 2.75, 2.75, 2.75, 2.25],
    ];
    const outlines = [outer, ...holes].map((ring) =>
      ring.flatMap((x, i): Vec3[] => (i % 2 ? [] : [[x, ring[i + 1] ?? NaN, 0]]))
    );
    const result = triangulateFlat(outlines);
    expect(flatArea(outlines, result?.triangles ?? [])).toBeCloseTo(15.875 - 5 * 0.125, 9);
  });

  it('keeps a hole that is as small as the edges that it leaves out', () => {
    // The two short edges cross, so only the second try works.
    const outer: Vec3[] = [
      [0, 0, 0],
      [1000, 0, 0],
      [1000, 1000, 0],
      [500, 1000, 0],
      [500.000001, 1000.000001, 0],
      [500.000001, 999.999999, 0],
      [499.999999, 1000.000001, 0],
      [0, 1000, 0],
    ];
    const outlines = [outer, square(300, 300, 0.01).reverse()];
    const used = new Set(triangulateFlat(outlines)?.triangles);
    expect([8, 9, 10, 11].every((i) => used.has(i))).toBe(true);
  });

  it('uses each corner of an outline that turns inward', () => {
    const outline: Vec3[] = [
      [0, 0, 0],
      [10, 0, 0],
      [10, 10, 0],
      [5, 1, 0],
      [0, 10, 0],
    ];
    const result = triangulateFlat([outline]);
    expect(flatArea([outline], result?.triangles ?? [])).toBeCloseTo(55, 9);
    expect(new Set(result?.triangles).size).toBe(5);
  });

  it('completes a narrow area whose two sides cross', () => {
    // The point at 3.3 of the lower side is above the upper side.
    const below = [0, 1.1, 2.2, 3.3, 4.4, 5].map((x): Vec3 => [x, x === 3.3 ? 0.012 : 0, 0]);
    const above = [5, 4, 3, 2, 1, 0].map((x): Vec3 => [x, 0.01, 0]);
    const outline = [...below, ...above];
    expect(triangulateFlat([outline])).toBeNull();
    const own = [0, 1, 11, 1, 10, 11].map((i) => outline[i] ?? outline[0]) as Vec3[];
    for (const kept of [own, []]) {
      const triangles = completeFlat([outline], kept)?.triangles ?? [];
      expect(triangles.slice(0, kept.length)).toEqual(kept.map((p) => outline.indexOf(p)));
      expect(triangles).toHaveLength((outline.length - 2) * 3);
      const result = {
        vertices: Float32Array.from(outline.flat()),
        triangles: Uint32Array.from(triangles),
      };
      // Only the edges of the outline have no triangle on their other side.
      const at = (i: number) => String(corner(result.vertices, i % outline.length));
      const sides = outline.map((_, i) => `${at(i)} ${at(i + 1)}`);
      expect(openEdgesOf(result).sort()).toEqual(sides.sort());
      expect(areaOf(result)).toBeLessThan(0.06);
    }
  });

  it('completes an area of 0', () => {
    const line: Vec3[] = [
      [0, 0, 0],
      [0.1, 0, 0],
      [0.4, 0, 0],
      [0.2, 0, 0],
    ];
    expect(completeFlat([line], [])?.triangles).toHaveLength(6);
  });

  it('gives null when the part without triangles goes around a hole', () => {
    const outlines = [square(0, 0, 10), square(4, 4, 1).reverse()];
    expect(completeFlat(outlines, [])).toBeNull();
    const below = [0, 1, 3].map((i) => outlines[0]?.[i] ?? [NaN, NaN, NaN]);
    expect(completeFlat(outlines, below as Vec3[])).toBeNull();
  });

  it('gives null when a triangle has a point that is not on an outline', () => {
    const inside: Vec3[] = [
      [0, 0, 0],
      [1, 0, 0],
      [0.5, 0.5, 0],
    ];
    expect(completeFlat([square(0, 0, 1)], inside)).toBeNull();
  });

  it('gives null for outlines without one outer outline', () => {
    expect(triangulateFlat([])).toBeNull();
    expect(triangulateFlat([square(0, 0, 1), square(5, 0, 1)])).toBeNull();
  });
});
