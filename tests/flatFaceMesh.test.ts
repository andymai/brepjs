import { beforeAll, describe, expect, it, vi } from 'vitest';
import { currentKernel, initKernel } from './setup.js';
import {
  compound,
  cylinder,
  draw,
  exportSTL,
  getFaces,
  getHashCode,
  getKernel,
  measureArea,
  measureVolume,
  mesh,
  roof,
  unwrap,
  type ShapeMesh,
  type Sketch,
} from '@/index.js';
import { addMissingFlatFaces } from '@/kernel/occtWasm/flatFaceMesh.js';
import { unwrap as unwrapId } from '@/kernel/occtWasm/helpers.js';
import type { OcctKernelWasm, OcctWasmModule } from '@/kernel/occtWasm/occtWasmTypes.js';
import { triangulateFlat } from '@/kernel/occtWasm/triangulateFlat.js';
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
  return unwrap(roof((pen.close().sketchOnPlane('XY') as Sketch).wire));
}

describe.skipIf(currentKernel !== 'occt-wasm')(
  'a flat face that the kernel gives no triangles',
  () => {
    it.each([
      [18, 25, 0.8, 0.2],
      [28, 10, 0.8, 0.1],
      [36, 20, 0.75, 0.5],
    ])('is in the mesh of a roof with %i corners', (corners, radius, inner, turn) => {
      const solid = starRoof(corners, radius, inner, turn);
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
      const solid = starRoof(18, 25, 0.8, 0.2);
      const result = mesh(compound([solid, solid]), { tolerance: 0.05, cache: false });
      const faces = getFaces(solid).filter((f) => unwrap(measureArea(f)) > 1e-9);
      expect(result.faceGroups.map((g) => g.faceId)).toEqual(
        expect.arrayContaining(faces.map((f) => getHashCode(f)))
      );
    });

    it.each(['vertexPosition', 'wireframe', 'uvFromPoint'])(
      'frees the buffer and the shapes when the read of %s fails',
      (name) => {
        const { k, Module } = getKernel() as unknown as Parts;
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
        using part = cylinder(1, 1);
        const empty = {
          vertices: new Float32Array(0),
          normals: new Float32Array(0),
          triangles: new Uint32Array(0),
          uvs: new Float32Array(0),
          faceGroups: [],
        };
        const options = { tolerance: 0.05, angularTolerance: 0.5, includeUVs: true };
        const before = k.getShapeCount();
        expect(() =>
          addMissingFlatFaces(failing, Module, unwrapId(part.wrapped), options, empty)
        ).toThrow('read failed');
        expect(buffer.delete).toHaveBeenCalledOnce();
        expect(k.getShapeCount()).toBe(before);
      }
    );

    it('is in the STL file', () => {
      const solid = starRoof(18, 25, 0.8, 0.2);
      const options = { tolerance: 0.05, angularTolerance: 0.5 };
      const file = unwrap(exportSTL(solid, { ...options, binary: true }));
      const result = mesh(solid, options);
      expect(file.size).toBe(84 + 50 * (result.triangles.length / 3));
      expect(volumeOf(result) / unwrap(measureVolume(solid))).toBeCloseTo(1, 5);
    });

    it('leaves no shape in the arena', () => {
      const solid = starRoof(18, 25, 0.8, 0.2);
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
  const areaOf = (outlines: Vec3[][], triangles: number[]) => {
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
    expect(areaOf(outlines, result?.triangles ?? [])).toBeCloseTo(100 - 9 * 4, 9);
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
    expect(areaOf([outline], result?.triangles ?? [])).toBeCloseTo(55, 9);
    expect(new Set(result?.triangles).size).toBe(5);
  });

  it('gives null for outlines without one outer outline', () => {
    expect(triangulateFlat([])).toBeNull();
    expect(triangulateFlat([square(0, 0, 1), square(5, 0, 1)])).toBeNull();
  });
});
