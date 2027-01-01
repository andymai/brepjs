/**
 * BrepkitAdapter unit tests — validates adapter logic with a mock BrepKernel.
 *
 * These tests verify:
 * - Handle wrapping/unwrapping
 * - Method delegation to the underlying kernel
 * - Matrix computation for transforms
 * - Mesh assembly with per-face groups
 * - Error handling for unimplemented methods
 *
 * The mock kernel simulates brepkit's WASM API without requiring actual WASM.
 */

import { describe, expect, it, vi } from 'vitest';
import { BrepkitAdapter } from '@/kernel/brepkit/brepkitAdapter.js';
import {
  type BrepkitHandle,
  compoundHandle,
  edgeHandle,
  handle,
  nextSyntheticId,
  solidHandle,
  syntheticCompounds,
} from '@/kernel/brepkit/helpers.js';
import type { BrepkitKernel } from '@/kernel/brepkit/brepkitWasmTypes.js';
import { registerKernel, getKernel, withKernel } from '@/kernel/index.js';
import { isUnsupportedKernelOperationError } from '@/kernel/unsupported.js';

// ---------------------------------------------------------------------------
// Mock BrepKernel
// ---------------------------------------------------------------------------

function createMockBrepKernel() {
  let nextId = 0;
  const allocId = () => nextId++;

  return {
    // Primitives
    makeBox: vi.fn((_w: number, _h: number, _d: number) => allocId()),
    makeCylinder: vi.fn((_r: number, _h: number) => allocId()),
    makeSphere: vi.fn((_r: number, _seg: number) => allocId()),
    makeCone: vi.fn((_br: number, _tr: number, _h: number) => allocId()),
    makeTorus: vi.fn((_major: number, _minor: number, _seg: number) => allocId()),

    // Booleans
    fuse: vi.fn((_a: number, _b: number) => allocId()),
    fuseWithOptions: vi.fn((_a: number, _b: number, _simplify: boolean) => allocId()),
    cutWithOptions: vi.fn((_a: number, _b: number, _simplify: boolean) => allocId()),
    intersectWithOptions: vi.fn((_a: number, _b: number, _simplify: boolean) => allocId()),
    cut: vi.fn((_a: number, _b: number) => allocId()),
    compoundCut: vi.fn((_target: number, _toolIds: Uint32Array | number[]) => allocId()),
    intersect: vi.fn((_a: number, _b: number) => allocId()),
    section: vi.fn(() => [allocId()]),
    fuseWithEvolution: vi.fn((_a: number, _b: number) =>
      JSON.stringify({
        solid: allocId(),
        evolution: {
          modified: {},
          generated: { 100: [100], 101: [101], 102: [102] },
          deleted: [10, 11],
        },
      })
    ),

    // Operations
    extrude: vi.fn(() => allocId()),
    revolve: vi.fn(() => allocId()),
    loft: vi.fn(() => allocId()),
    fillet: vi.fn(() => allocId()),
    filletVariable: vi.fn((_solid: number, _json: string) => allocId()),
    chamfer: vi.fn(() => allocId()),
    shell: vi.fn(() => allocId()),

    // Transform
    copySolid: vi.fn((_id: number) => allocId()),
    transformSolid: vi.fn<BrepkitKernel['transformSolid']>(),
    mirror: vi.fn(() => allocId()),

    // Tessellation
    tessellateFace: vi.fn((_face: number, _defl: number) => ({
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
      normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
      indices: [0, 1, 2],
    })),
    tessellateSolid: vi.fn(() => ({
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
      normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
      indices: [0, 1, 2],
    })),
    tessellateSolidGrouped: vi.fn((_solid: number, _defl: number) =>
      JSON.stringify({
        positions: [
          0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 0, 0, 2, 1, 0, 1, 1, 0, 3, 0, 0, 3, 1, 0, 2, 1, 0,
        ],
        normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
        indices: [0, 1, 2, 3, 4, 5, 6, 7, 8],
        faceOffsets: [0, 3, 6, 9],
      })
    ),

    // Topology
    getSolidFaces: vi.fn((_id: number) => [100, 101, 102]),
    getSolidEdges: vi.fn((_id: number) => [200, 201]),
    getSolidVertices: vi.fn((_id: number) => [300, 301, 302, 303]),
    getEdgeVertices: vi.fn(() => [0, 0, 0, 1, 1, 1]),
    getVertexPosition: vi.fn((id: number) => [id * 0.1, id * 0.2, id * 0.3]),
    getFaceNormal: vi.fn(() => [0, 0, 1]),
    getEntityCounts: vi.fn(() => [6, 12, 8]),

    // Measurement
    boundingBox: vi.fn(() => [-1, -1, -1, 1, 1, 1]),
    volume: vi.fn(() => 8.0),
    surfaceArea: vi.fn(() => 24.0),
    faceArea: vi.fn(() => 4.0),
    centerOfMass: vi.fn(() => [0, 0, 0]),
    edgeLength: vi.fn(() => 2.0),
    facePerimeter: vi.fn(() => 8.0),

    // Distance
    solidToSolidDistance: vi.fn(() => new Float64Array([5.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0])),
    pointToSolidDistance: vi.fn(() => [3.0, 1.0, 2.0, 3.0]),

    // Classification
    classifyPoint: vi.fn(() => 'inside'),
    validateSolid: vi.fn(() => 0),
    validateSolidRelaxed: vi.fn(() => 0),

    // I/O
    exportStep: vi.fn(() => new TextEncoder().encode('ISO-10303;')),
    importStep: vi.fn(() => [allocId()]),
    exportStl: vi.fn(() => new Uint8Array([83, 84, 76])),
    importStl: vi.fn(() => allocId()),
    exportIges: vi.fn(() => new TextEncoder().encode('IGES;')),
    importIges: vi.fn(() => [allocId()]),

    // Sew
    sewFaces: vi.fn(() => allocId()),

    // Split
    split: vi.fn(() => [allocId(), allocId()]),

    // Pattern (returns compound id)
    linearPattern: vi.fn(() => allocId()),

    // Shape construction (Phase 2)
    makeVertex: vi.fn((_x: number, _y: number, _z: number) => allocId()),
    makeLineEdge: vi.fn(() => allocId()),
    makeNurbsEdge: vi.fn<BrepkitKernel['makeNurbsEdge']>(() => allocId()),
    makeCircleEdgeWithRef: vi.fn(() => allocId()),
    makeCircleArc3d: vi.fn(() => allocId()),
    makeWire: vi.fn((_edges: number[], _closed: boolean) => allocId()),
    makeFaceFromWire: vi.fn((_wire: number) => allocId()),
    solidFromShell: vi.fn((_shell: number) => allocId()),
    makeCompound: vi.fn((_solids: number[]) => allocId()),

    // Geometry queries (Phase 2)
    getSurfaceType: vi.fn(() => 'plane'),
    getEdgeCurveType: vi.fn(() => 'line'),
    getEdgeCurveParameters: vi.fn(() => [0.0, 2.0]),
    evaluateEdgeCurve: vi.fn(() => [0.5, 0.0, 0.0]),
    evaluateEdgeCurveD1: vi.fn(() => [0.5, 0.0, 0.0, 1.0, 0.0, 0.0]),
    evaluateSurfaceNormal: vi.fn(() => [0.0, 0.0, 1.0]),
    evaluateSurface: vi.fn(() => [1.0, 2.0, 3.0]),
    getFaceEdges: vi.fn(() => [200, 201, 202, 203]),
    getFaceVertices: vi.fn(() => [300, 301, 302, 303]),
    getFaceOuterWire: vi.fn(() => 400),
    healSolid: vi.fn(() => 0),

    // Phase 12-14 bindings
    getSurfaceDomain: vi.fn(() => [0.0, 1.0, 0.0, 1.0]),
    projectPointOnSurface: vi.fn(() => [0.5, 0.5, 1.0, 2.0, 3.0, 0.1]),
    addHolesToFace: vi.fn(() => allocId()),
    interpolatePoints: vi.fn(() => allocId()),
    sweepAlongEdges: vi.fn(() => allocId()),
    convexHull: vi.fn(() => allocId()),
    offsetSolid: vi.fn(() => allocId()),
    offsetSolidV2: vi.fn(() => allocId()),
    getEdgeNurbsData: vi.fn(() => null),
    tessellateEdge: vi.fn((_edge: number, numPoints: number) => {
      // Return numPoints evenly spaced along X axis
      const pts: number[] = [];
      for (let i = 0; i < numPoints; i++) {
        pts.push(i / (numPoints - 1), 0, 0);
      }
      return pts;
    }),
    isEdgeForwardInWire: vi.fn(() => true),

    // Promoted-to-required methods (brepkit-wasm 0.4.3)
    getCompoundSolids: vi.fn((): number[] => []),
    getShellFaces: vi.fn(() => []),
    getWireEdges: vi.fn((_wire: number) => [200, 201]),
    getShapeOrientation: vi.fn(() => 'forward'),
    reverseShape: vi.fn((_id: number) => allocId()),
    getEdgeVertexHandles: vi.fn(() => new Uint32Array([300, 301])),
    repairSolid: vi.fn(() => 0),
    gridPattern: vi.fn(() => allocId()),
    loftSmooth: vi.fn(() => allocId()),
    sweepSmooth: vi.fn(() => allocId()),
    meshEdges: vi.fn((_solid: number, _deflection: number) => ({
      positions: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0],
      offsets: [0, 6],
      edgeCount: 2,
    })),
    meshEdgesAll: vi.fn((_solid: number, _deflection: number, _angularTolerance?: number) => ({
      positions: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0],
      offsets: [0, 6],
      edgeCount: 2,
    })),
  };
}

function firstTransformMatrix(
  mock: ReturnType<typeof createMockBrepKernel>
): Float64Array | number[] {
  const matrix = mock.transformSolid.mock.calls[0]?.[1];
  if (!matrix) throw new Error('transformSolid was not called');
  return matrix;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('BrepkitAdapter', () => {
  describe('handle system', () => {
    it('wraps solid handles with correct type', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 3, 4);

      expect(box).toHaveProperty('__brepkit', true);
      expect(box).toHaveProperty('type', 'solid');
      expect(typeof (box as BrepkitHandle).id).toBe('number');
    });

    it('passes dimensions to underlying kernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      adapter.makeBox(10, 20, 30);

      expect(mock.makeBox).toHaveBeenCalledWith(10, 20, 30);
    });

    it('rejects non-brepkit shapes with clear error', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      expect(() => adapter.fuse({}, {})).toThrow('expected a BrepkitHandle');
    });

    it('rejects wrong shape type', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const faces = adapter.iterShapes(box, 'face');

      // Trying to fuse a face (not a solid) should fail
      expect(() => adapter.fuse(faces[0], box)).toThrow('requires a solid');
    });

    it('isNull returns true for non-handles', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      expect(adapter.isNull(null)).toBe(true);
      expect(adapter.isNull(undefined)).toBe(true);
      expect(adapter.isNull(42)).toBe(true);
      expect(adapter.isNull({})).toBe(true);
    });

    it('isNull returns false for valid handles', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      expect(adapter.isNull(box)).toBe(false);
    });

    it('copyShape copies a solid in the arena, since repairs change a solid in place', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1) as BrepkitHandle;
      const copy = adapter.copyShape(box) as BrepkitHandle;

      expect(mock.copySolid).toHaveBeenCalledWith(box.id);
      expect(copy.type).toBe('solid');
      expect(copy.id).not.toBe(box.id);
    });

    it('copyShape copies each solid of a compound', () => {
      const mock = createMockBrepKernel();
      mock.getCompoundSolids.mockReturnValueOnce([5, 6]);
      const adapter = new BrepkitAdapter(mock);
      const copy = adapter.copyShape(handle('compound', 4)) as BrepkitHandle;

      expect(mock.copySolid).toHaveBeenCalledTimes(2);
      expect(copy.type).toBe('compound');
      expect(copy.id).not.toBe(4);
    });

    it('copyShape copies a solid inside a synthetic compound', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const id = nextSyntheticId();
      syntheticCompounds.set(id, [solidHandle(3), edgeHandle(1)]);
      const source = compoundHandle(id);
      const copy = adapter.copyShape(source) as BrepkitHandle;
      const [solid, edge] = syntheticCompounds.get(copy.id) ?? [];

      expect(mock.copySolid).toHaveBeenCalledWith(3);
      expect(solid?.id).not.toBe(3);
      expect(edge?.id).toBe(1);
      copy.delete();
      source.delete();
    });

    it('copyShape gives any other shape its own wrapper over the same arena id', () => {
      const adapter = new BrepkitAdapter(createMockBrepKernel());
      const edge = edgeHandle(7);
      const copy = adapter.copyShape(edge) as BrepkitHandle;

      expect(copy).not.toBe(edge);
      expect(copy.type).toBe('edge');
      expect(copy.id).toBe(7);
    });

    it('copyShape gives a synthetic compound a child list of its own', () => {
      const adapter = new BrepkitAdapter(createMockBrepKernel());
      const id = nextSyntheticId();
      syntheticCompounds.set(id, [edgeHandle(1), edgeHandle(2)]);
      const source = compoundHandle(id);
      const copy = adapter.copyShape(source) as BrepkitHandle;

      expect(copy.id).not.toBe(id);
      copy.delete();
      expect(syntheticCompounds.has(copy.id)).toBe(false);
      expect(syntheticCompounds.get(id)).toHaveLength(2);
      source.delete();
    });
  });

  describe('primitives', () => {
    it('creates box at origin', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 3, 4);

      expect(mock.makeBox).toHaveBeenCalledWith(2, 3, 4);
      expect((box as BrepkitHandle).type).toBe('solid');
    });

    it('creates cylinder at origin', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      adapter.makeCylinder(5, 10);

      expect(mock.makeCylinder).toHaveBeenCalledWith(5, 10);
    });

    it('creates cylinder with offset center via transform', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      adapter.makeCylinder(5, 10, [1, 2, 3]);

      // Should have called copySolid + transformSolid for the translation
      expect(mock.makeCylinder).toHaveBeenCalledWith(5, 10);
      expect(mock.copySolid).toHaveBeenCalled();
      expect(mock.transformSolid).toHaveBeenCalled();
    });

    it('creates sphere with default segments', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      adapter.makeSphere(7);

      expect(mock.makeSphere).toHaveBeenCalledWith(7, 32); // DEFAULT_SEGMENTS
    });

    it('creates cone', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      adapter.makeCone(3, 1, 5);

      expect(mock.makeCone).toHaveBeenCalledWith(3, 1, 5);
    });

    it('creates torus with default segments', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      adapter.makeTorus(10, 3);

      expect(mock.makeTorus).toHaveBeenCalledWith(10, 3, 32);
    });

    it('makeBoxFromCorners translates to correct center', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      adapter.makeBoxFromCorners([1, 2, 3], [5, 6, 7]);

      expect(mock.makeBox).toHaveBeenCalledWith(4, 4, 4);
      // Should translate to midpoint (3, 4, 5)
      expect(mock.copySolid).toHaveBeenCalled();
      expect(mock.transformSolid).toHaveBeenCalled();
    });
  });

  describe('booleans', () => {
    it('fuse delegates to kernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(1, 1, 1);
      const b = adapter.makeBox(1, 1, 1);
      const result = adapter.fuse(a, b);

      expect(mock.fuse).toHaveBeenCalledWith((a as BrepkitHandle).id, (b as BrepkitHandle).id);
      expect((result as BrepkitHandle).type).toBe('solid');
    });

    it('fuse with simplify routes through fuseWithOptions', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(1, 1, 1);
      const b = adapter.makeBox(1, 1, 1);
      adapter.fuse(a, b, { simplify: true });

      expect(mock.fuseWithOptions).toHaveBeenCalledWith(
        (a as BrepkitHandle).id,
        (b as BrepkitHandle).id,
        true
      );
      expect(mock.fuse).not.toHaveBeenCalled();
    });

    it('fuse with simplify falls back to plain fuse on kernels without fuseWithOptions', () => {
      const mock = createMockBrepKernel();
      // Simulate an older brepkit-wasm without the options entry point.
      (mock as { fuseWithOptions?: unknown }).fuseWithOptions = undefined;
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(1, 1, 1);
      const b = adapter.makeBox(1, 1, 1);
      adapter.fuse(a, b, { simplify: true });

      expect(mock.fuse).toHaveBeenCalled();
    });

    it('cut delegates to kernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(2, 2, 2);
      const b = adapter.makeBox(1, 1, 1);
      adapter.cut(a, b);

      expect(mock.cut).toHaveBeenCalled();
    });

    it('intersect delegates to kernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(2, 2, 2);
      const b = adapter.makeBox(1, 1, 1);
      adapter.intersect(a, b);

      expect(mock.intersect).toHaveBeenCalled();
    });

    it('fuseAll chains multiple fuse calls', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const shapes = [adapter.makeBox(1, 1, 1), adapter.makeBox(1, 1, 1), adapter.makeBox(1, 1, 1)];
      adapter.fuseAll(shapes);

      // Should have called fuse twice (3 shapes → 2 fuse calls)
      expect(mock.fuse).toHaveBeenCalledTimes(2);
    });

    it('cutAll chains multiple cut calls', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const shape = adapter.makeBox(5, 5, 5);
      const tools = [adapter.makeBox(1, 1, 1), adapter.makeBox(1, 1, 1)];
      adapter.cutAll(shape, tools);

      expect(mock.compoundCut).toHaveBeenCalledTimes(1);
      const toolIds = Array.from(mock.compoundCut.mock.calls[0]?.[1] as ArrayLike<number>);
      expect(toolIds).toHaveLength(2);
    });

    it('cutAll accepts a compound base by cutting each child solid (brepkit#1499)', () => {
      const mock = createMockBrepKernel();
      mock.getCompoundSolids = vi.fn(() => [11, 12]);
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(2, 2, 2);
      const b = adapter.makeBox(2, 2, 2);
      const base = adapter.makeCompound([a, b]);
      const tools = [adapter.makeBox(1, 1, 1), adapter.makeBox(1, 1, 1)];

      const result = adapter.cutAll(base, tools);

      expect(mock.compoundCut).toHaveBeenCalledTimes(2);
      expect(mock.compoundCut.mock.calls.map((c) => c[0])).toEqual([11, 12]);
      expect((result as BrepkitHandle).type).toBe('compound');
    });

    it('cutAll drops a compound-base child fully consumed by the tools', () => {
      const mock = createMockBrepKernel();
      mock.getCompoundSolids = vi.fn(() => [11, 12]);
      mock.compoundCut = vi.fn((target: number) => {
        if (target === 11) throw new Error('empty result: Cut with target fully contained in tool');
        return 99;
      });
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(2, 2, 2);
      const b = adapter.makeBox(2, 2, 2);
      const base = adapter.makeCompound([a, b]);
      const tools = [adapter.makeBox(3, 3, 3), adapter.makeBox(1, 1, 1)];

      const result = adapter.cutAll(base, tools);

      expect((result as BrepkitHandle).type).toBe('compound');
      const survivors = mock.makeCompound.mock.calls.at(-1)?.[0] as number[];
      expect(Array.from(survivors)).toEqual([99]);
    });

    it('cutAll on a solid base returns an empty compound when the batch empties it', () => {
      const mock = createMockBrepKernel();
      mock.compoundCut = vi.fn(() => {
        throw new Error('empty result: Cut with target fully contained in tool');
      });
      const adapter = new BrepkitAdapter(mock);
      const base = adapter.makeBox(1, 1, 1);
      const tools = [adapter.makeBox(3, 3, 3), adapter.makeBox(3, 3, 3)];

      const result = adapter.cutAll(base, tools);

      expect((result as BrepkitHandle).type).toBe('compound');
    });
  });

  describe('transforms', () => {
    it('translate creates copy then transforms', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const translated = adapter.translate(box, 5, 0, 0);

      expect(mock.copySolid).toHaveBeenCalled();
      expect(mock.transformSolid).toHaveBeenCalled();
      expect((translated as BrepkitHandle).type).toBe('solid');
      // Verify the translation matrix
      const matrix = firstTransformMatrix(mock);
      expect(matrix[3]).toBe(5); // tx
      expect(matrix[7]).toBe(0); // ty
      expect(matrix[11]).toBe(0); // tz
    });

    it('rotate produces correct rotation matrix', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      adapter.rotate(box, Math.PI / 2, [0, 0, 1]);

      const matrix = firstTransformMatrix(mock);
      // π/2 rotation around Z: cos=0, sin=1
      expect(matrix[0]).toBeCloseTo(0); // cos
      expect(matrix[1]).toBeCloseTo(-1); // -sin
      expect(matrix[4]).toBeCloseTo(1); // sin
      expect(matrix[5]).toBeCloseTo(0); // cos
    });

    it('scale produces correct scale matrix', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      adapter.scale(box, [0, 0, 0], 3);

      const matrix = firstTransformMatrix(mock);
      expect(matrix[0]).toBe(3);
      expect(matrix[5]).toBe(3);
      expect(matrix[10]).toBe(3);
    });

    it('mirror delegates to kernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      adapter.mirror(box, [0, 0, 0], [1, 0, 0]);

      expect(mock.mirror).toHaveBeenCalledWith((box as BrepkitHandle).id, 0, 0, 0, 1, 0, 0);
    });
  });

  describe('meshing', () => {
    it('meshes a solid with per-face groups', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const result = adapter.mesh(box, { tolerance: 0.1, angularTolerance: 0.5 });

      // Mock grouped result: 3 faces, each with 1 triangle (3 indices)
      expect(result.faceGroups.length).toBe(3);
      expect(result.vertices).toBeInstanceOf(Float32Array);
      expect(result.normals).toBeInstanceOf(Float32Array);
      expect(result.triangles).toBeInstanceOf(Uint32Array);
      expect(result.uvs).toBeInstanceOf(Float32Array);

      // Grouped mock: 9 vertices × 3 coords = 27
      expect(result.vertices.length).toBe(27);
      // UVs stripped when includeUVs not set
      expect(result.uvs.length).toBe(0);
      // faceGroups count is index count (not triangle count)
      expect(result.faceGroups[0]?.count).toBe(3);
    });

    it('uses grouped tessellation as primary path', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      adapter.mesh(box, { tolerance: 0.1, angularTolerance: 0.5 });

      expect(mock.tessellateSolidGrouped).toHaveBeenCalled();
      expect(mock.tessellateFace).not.toHaveBeenCalled();
    });

    it('grouped tessellation faceHash matches face IDs from getSolidFaces', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const result = adapter.mesh(box, { tolerance: 0.1, angularTolerance: 0.5 });

      // Mock getSolidFaces returns [100, 101, 102]
      expect(result.faceGroups.map((g) => g.faceHash)).toEqual([100, 101, 102]);
    });

    it('falls back to per-face when grouped throws', () => {
      const mock = createMockBrepKernel();
      mock.tessellateSolidGrouped.mockImplementation(() => {
        throw new Error('grouped not supported');
      });
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const result = adapter.mesh(box, { tolerance: 0.1, angularTolerance: 0.5 });

      expect(mock.tessellateSolidGrouped).toHaveBeenCalled();
      expect(mock.tessellateFace).toHaveBeenCalled();
      // Still produces valid output via per-face fallback
      expect(result.faceGroups.length).toBe(3);
    });

    it('falls back when faceOffsets/faceIds counts diverge', () => {
      const mock = createMockBrepKernel();
      // Return 4 face groups but getSolidFaces returns 3 → mismatch
      mock.tessellateSolidGrouped.mockReturnValue(
        JSON.stringify({
          positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
          normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
          indices: [0, 1, 2],
          faceOffsets: [0, 3, 3, 3, 3],
        })
      );
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const result = adapter.mesh(box, { tolerance: 0.1, angularTolerance: 0.5 });

      // Should have fallen back to per-face
      expect(mock.tessellateFace).toHaveBeenCalled();
      expect(result.faceGroups.length).toBe(3);
    });

    it('skips degenerate faces with zero-count groups', () => {
      const mock = createMockBrepKernel();
      mock.tessellateSolidGrouped.mockReturnValue(
        JSON.stringify({
          positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
          normals: [0, 0, 1, 0, 0, 1, 0, 0, 1],
          indices: [0, 1, 2],
          // 3 faces but middle one has zero indices (degenerate)
          faceOffsets: [0, 3, 3, 3],
        })
      );
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const result = adapter.mesh(box, { tolerance: 0.1, angularTolerance: 0.5 });

      // Only first face has non-zero count
      expect(result.faceGroups.length).toBe(1);
      expect(result.faceGroups[0]?.faceHash).toBe(100);
    });

    it('a bare face carries its own id as faceHash, the same as hashCode', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[1];

      const result = adapter.mesh(face, { tolerance: 0.1, angularTolerance: 0.5 });

      expect(result.faceGroups.map((g) => g.faceHash)).toEqual([101]);
      expect(result.faceGroups[0]?.faceHash).toBe(adapter.hashCode(face, 2 ** 31 - 1));
    });

    it('meshEdges returns tessellated edge polylines', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const result = adapter.meshEdges(box, 0.1, 0.5);

      // Mock returns 2 edges, each tessellated with multiple points
      expect(result.edgeGroups.length).toBe(2);
      expect(result.lines.length).toBeGreaterThan(0);
    });
  });

  describe('topology', () => {
    it('iterShapes returns typed handles', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const faces = adapter.iterShapes(box, 'face');
      expect(faces.length).toBe(3); // mock returns 3 faces
      expect((faces[0] as BrepkitHandle).type).toBe('face');
      expect((faces[0] as BrepkitHandle).id).toBe(100);

      const edges = adapter.iterShapes(box, 'edge');
      expect(edges.length).toBe(2);
      expect((edges[0] as BrepkitHandle).type).toBe('edge');

      const verts = adapter.iterShapes(box, 'vertex');
      expect(verts.length).toBe(4);
      expect((verts[0] as BrepkitHandle).type).toBe('vertex');
    });

    it('shapeType returns correct type', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      expect(adapter.shapeType(box)).toBe('solid');
    });

    it('hashCode distributes across range', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const hash = adapter.hashCode(box, 1000);
      expect(hash).toBeGreaterThanOrEqual(0);
      expect(hash).toBeLessThan(1000);
    });

    it('isSame compares handle identity', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(1, 1, 1);
      const b = adapter.makeBox(1, 1, 1);

      expect(adapter.isSame(a, a)).toBe(true);
      expect(adapter.isSame(a, b)).toBe(false); // different IDs
    });

    it('vertexPosition delegates to kernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const verts = adapter.iterShapes(box, 'vertex');

      const pos = adapter.vertexPosition(verts[0]);
      expect(pos).toEqual([300 * 0.1, 300 * 0.2, 300 * 0.3]);
    });

    // A boolean can leave separate pieces in one kernel solid (brepkit#2167,
    // brepkit#2184); getSolidPieces (brepkit-wasm 4.6.0) splits them.
    it('iterShapes solid→solid returns one solid per piece the kernel finds', () => {
      const mock = Object.assign(createMockBrepKernel(), {
        getSolidPieces: vi.fn((_solid: number) => new Uint32Array([7, 8])),
      });
      const adapter = new BrepkitAdapter(mock);
      const cut = adapter.makeBox(1, 1, 1);

      const solids = adapter.iterShapes(cut, 'solid') as BrepkitHandle[];

      expect(mock.getSolidPieces).toHaveBeenCalledWith((cut as BrepkitHandle).id);
      expect(solids.map((s) => [s.type, s.id])).toEqual([
        ['solid', 7],
        ['solid', 8],
      ]);
    });

    it('iterShapes solid→shell returns the shells of each piece the kernel finds', () => {
      const mock = Object.assign(createMockBrepKernel(), {
        getSolidPieces: vi.fn((_solid: number) => new Uint32Array([7, 8])),
        getSolidShells: vi.fn((solid: number) => (solid === 7 ? [70] : [80, 81])),
      });
      const adapter = new BrepkitAdapter(mock);
      const cut = adapter.makeBox(1, 1, 1);

      const shells = adapter.iterShapes(cut, 'shell') as BrepkitHandle[];

      expect(shells.map((s) => [s.type, s.id])).toEqual([
        ['shell', 70],
        ['shell', 80],
        ['shell', 81],
      ]);
    });

    it('iterShapes solid→solid gives a new handle with the id of a solid in one piece', () => {
      const mock = Object.assign(createMockBrepKernel(), {
        getSolidPieces: vi.fn((_solid: number) => new Uint32Array([42])),
      });
      const adapter = new BrepkitAdapter(mock);
      const hollow = adapter.makeBox(1, 1, 1);

      const solids = adapter.iterShapes(hollow, 'solid') as BrepkitHandle[];

      expect(solids.map((s) => s.id)).toEqual([(hollow as BrepkitHandle).id]);
      expect(solids[0]).not.toBe(hollow);
    });

    it('iterShapes compound→solid splits each child solid into its pieces', () => {
      const mock = Object.assign(createMockBrepKernel(), {
        getSolidPieces: vi.fn((solid: number) =>
          solid === 11 ? new Uint32Array([21, 22]) : new Uint32Array([solid])
        ),
        getCompoundSolids: vi.fn((_compound: number) => [11, 12]),
      });
      const adapter = new BrepkitAdapter(mock);
      const both = adapter.makeCompound([adapter.makeBox(1, 1, 1), adapter.makeBox(1, 1, 1)]);

      const ids = (adapter.iterShapes(both, 'solid') as BrepkitHandle[]).map((s) => s.id);

      expect(ids).toEqual([21, 22, 12]);
    });

    it('iterShapes solid→solid returns the solid whole on a kernel without getSolidPieces', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const solids = adapter.iterShapes(box, 'solid') as BrepkitHandle[];

      expect(solids.map((s) => s.id)).toEqual([(box as BrepkitHandle).id]);
      expect(solids[0]).not.toBe(box);
    });
  });

  // getSolidPieces builds new solids and shells for a solid in several pieces on
  // every call, and the arena frees nothing one handle at a time.
  describe('solid pieces are split once', () => {
    const drawing = JSON.stringify({ visible: [], hidden: [] });
    const splittingMock = () => {
      let next = 70;
      return Object.assign(createMockBrepKernel(), {
        getSolidPieces: vi.fn((solid: number) =>
          solid === 11 ? new Uint32Array([next++, next++]) : new Uint32Array([solid])
        ),
        getCompoundSolids: vi.fn((_compound: number) => [11, 12]),
        getSolidShells: vi.fn((solid: number) => [solid + 100]),
        projectSolidsEdges: vi.fn(
          (_solids: Uint32Array | number[], ..._view: unknown[]) => drawing
        ),
        restore: vi.fn((_checkpoint: number) => {}),
        executeBatch: vi.fn((_json: string) => '[]'),
      });
    };
    const pieceIds = (adapter: BrepkitAdapter, shape: unknown) =>
      (adapter.iterShapes(shape, 'solid') as BrepkitHandle[]).map((s) => s.id);

    it('gives a solid the same pieces on every traversal', () => {
      const adapter = new BrepkitAdapter(splittingMock());
      const solid = solidHandle(11);

      const first = pieceIds(adapter, solid);

      expect(first).toEqual([70, 71]);
      expect(pieceIds(adapter, solid)).toEqual(first);
    });

    it('asks the kernel once per solid across solid, shell, volume and projection traversals', () => {
      const mock = splittingMock();
      const adapter = new BrepkitAdapter(mock);
      const both = adapter.makeCompound([adapter.makeBox(1, 1, 1), adapter.makeBox(1, 1, 1)]);

      const pieces = adapter.iterShapes(both, 'solid');
      adapter.iterShapes(both, 'solid');
      adapter.volume(both);
      adapter.projectEdges(both, [0, -100, 0], [0, 1, 0], [1, 0, 0]);
      adapter.iterShapes(solidHandle(11), 'shell');
      for (const piece of pieces) adapter.iterShapes(piece, 'shell');

      expect(mock.getSolidPieces.mock.calls.map((c) => c[0])).toEqual([11, 12]);
    });

    it("keeps each kernel's pieces apart", () => {
      const mocks = [splittingMock(), splittingMock()];
      const adapters = mocks.map((m) => new BrepkitAdapter(m));

      for (const adapter of adapters) {
        pieceIds(adapter, solidHandle(11));
        pieceIds(adapter, solidHandle(11));
      }

      for (const mock of mocks) expect(mock.getSolidPieces).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        'a checkpoint restore',
        (adapter: BrepkitAdapter) => {
          adapter.restoreCheckpoint(0);
        },
      ],
      ['a batch', (adapter: BrepkitAdapter) => void adapter.executeBatch('[]')],
      ['healing it in place', (adapter: BrepkitAdapter) => void adapter.healSolid(solidHandle(11))],
      ['fixing it in place', (adapter: BrepkitAdapter) => void adapter.fixShape(solidHandle(11))],
    ])('splits a solid again after %s', (_change, change) => {
      const mock = splittingMock();
      const adapter = new BrepkitAdapter(mock);
      pieceIds(adapter, solidHandle(11));
      pieceIds(adapter, solidHandle(11));
      expect(mock.getSolidPieces).toHaveBeenCalledTimes(1);

      change(adapter);

      expect(pieceIds(adapter, solidHandle(11))).toEqual([72, 73]);
      expect(mock.getSolidPieces).toHaveBeenCalledTimes(2);
    });
  });

  describe('measurement', () => {
    it('volume delegates to kernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);

      expect(adapter.volume(box)).toBe(8.0);
    });

    it('area for solid calls surfaceArea', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);

      expect(adapter.area(box)).toBe(24.0);
      expect(mock.surfaceArea).toHaveBeenCalled();
    });

    it('area for face calls faceArea', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];

      expect(adapter.area(face)).toBe(4.0);
      expect(mock.faceArea).toHaveBeenCalled();
    });

    it('length for edge calls edgeLength', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const edge = adapter.iterShapes(box, 'edge')[0];

      expect(adapter.length(edge)).toBe(2.0);
    });

    it('boundingBox returns min/max', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);

      const bb = adapter.boundingBox(box);
      expect(bb.min).toEqual([-1, -1, -1]);
      expect(bb.max).toEqual([1, 1, 1]);
    });

    it("boundingBox of an analytic arc reaches the circle's top inside its span", () => {
      const rad = (deg: number) => (deg * Math.PI) / 180;
      const at = (t: number): [number, number, number] => [10 * Math.cos(t), 10 * Math.sin(t), 0];
      // brepkit 4.5.10 on reports an arc's own span, not [0, 2π], as its parameters.
      const mock = Object.assign(createMockBrepKernel(), {
        getEdgeCurveType: vi.fn((_edge: number) => 'CIRCLE'),
        getEdgeCurveParameters: vi.fn((_edge: number) => [rad(20), rad(110)]),
        evaluateEdgeCurve: vi.fn((_edge: number, t: number) => at(t)),
        getEdgeVertices: vi.fn((_edge: number) => [...at(rad(20)), ...at(rad(110))]),
      });
      const adapter = new BrepkitAdapter(mock);
      const arc = adapter.iterShapes(adapter.makeBox(1, 1, 1), 'edge')[0];

      const bb = adapter.boundingBox(arc);

      expect(bb.max[1]).toBeCloseTo(10, 12);
      expect(bb.min[0]).toBeCloseTo(at(rad(110))[0], 12);
    });

    it('centerOfMass returns coordinates', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);

      expect(adapter.centerOfMass(box)).toEqual([0, 0, 0]);
    });
  });

  // A compound's own handle reached projectEdges as if it were a solid
  // (brepkit#2185); projectSolidsEdges (brepkit-wasm 4.6.7) takes its solids.
  describe('projectEdges', () => {
    const drawing = JSON.stringify({ visible: [[0, 0, 1, 0]], hidden: [[0, 1, 1, 1]] });
    const projectSolid = (_solid: number, ..._view: unknown[]) => drawing;
    const projectSolids = (_solids: Uint32Array | number[], ..._view: unknown[]) => drawing;
    const view = [
      [0, -100, 0],
      [0, 1, 0],
      [1, 0, 0],
    ] as const;

    it('projects every solid of a compound together, so each can hide the others', () => {
      const mock = Object.assign(createMockBrepKernel(), {
        getCompoundSolids: vi.fn((_compound: number) => [11, 12]),
        projectEdges: vi.fn(projectSolid),
        projectSolidsEdges: vi.fn(projectSolids),
      });
      const adapter = new BrepkitAdapter(mock);
      const both = adapter.makeCompound([adapter.makeBox(1, 1, 1), adapter.makeBox(1, 1, 1)]);

      const result = adapter.projectEdges(both, [...view[0]], [...view[1]], [...view[2]]);

      expect(mock.projectEdges).not.toHaveBeenCalled();
      expect(Array.from(mock.projectSolidsEdges.mock.calls[0]?.[0] ?? [])).toEqual([11, 12]);
      expect(adapter.iterShapes(result.hidden.outline, 'edge')).toHaveLength(1);
    });

    it('projects a lone solid through projectEdges', () => {
      const mock = Object.assign(createMockBrepKernel(), {
        projectEdges: vi.fn(projectSolid),
        projectSolidsEdges: vi.fn(projectSolids),
      });
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      adapter.projectEdges(box, [...view[0]], [...view[1]], [...view[2]]);

      expect(mock.projectEdges.mock.calls[0]?.[0]).toBe((box as BrepkitHandle).id);
      expect(mock.projectSolidsEdges).not.toHaveBeenCalled();
    });

    it('projects each solid of a compound in turn on a kernel without projectSolidsEdges', () => {
      const mock = Object.assign(createMockBrepKernel(), {
        getCompoundSolids: vi.fn((_compound: number) => [11, 12]),
        projectEdges: vi.fn(projectSolid),
      });
      const adapter = new BrepkitAdapter(mock);
      const both = adapter.makeCompound([adapter.makeBox(1, 1, 1), adapter.makeBox(1, 1, 1)]);

      const result = adapter.projectEdges(both, [...view[0]], [...view[1]], [...view[2]]);

      expect(mock.projectEdges.mock.calls.map((c) => c[0])).toEqual([11, 12]);
      expect(adapter.iterShapes(result.visible.outline, 'edge')).toHaveLength(2);
    });

    it.each(['{', 'null', '{}'])('draws no edge when the kernel answers %s', (answer) => {
      const mock = Object.assign(createMockBrepKernel(), { projectEdges: vi.fn(() => answer) });
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const result = adapter.projectEdges(box, [...view[0]], [...view[1]], [...view[2]]);

      expect(adapter.iterShapes(result.visible.outline, 'edge')).toEqual([]);
      expect(adapter.iterShapes(result.hidden.outline, 'edge')).toEqual([]);
    });

    it('refuses a shape that holds no solid', () => {
      const mock = Object.assign(createMockBrepKernel(), { projectEdges: vi.fn(projectSolid) });
      const adapter = new BrepkitAdapter(mock);
      const face = adapter.iterShapes(adapter.makeBox(1, 1, 1), 'face')[0];

      expect(() => adapter.projectEdges(face, [...view[0]], [...view[1]], [...view[2]])).toThrow(
        'needs a solid or a compound of solids'
      );
      expect(mock.projectEdges).not.toHaveBeenCalled();
    });
  });

  describe('NURBS queries', () => {
    it.each(['{', 'null', ''])('return null when the kernel answers "%s"', (answer) => {
      const mock = Object.assign(createMockBrepKernel(), {
        getNurbsCurveData: vi.fn(() => answer),
        getNurbsSurfaceDataParity: vi.fn(() => answer),
      });
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      expect(adapter.getNurbsCurveData?.(adapter.iterShapes(box, 'edge')[0])).toBeNull();
      expect(adapter.getNurbsSurfaceData?.(adapter.iterShapes(box, 'face')[0])).toBeNull();
    });
  });

  describe('I/O', () => {
    it('exportSTEP returns string', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const step = adapter.exportSTEP([box]);
      expect(typeof step).toBe('string');
      expect(step).toContain('ISO-10303');
    });

    it('importSTEP returns solid handles', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      const shapes = adapter.importSTEP('ISO-10303...');
      expect(shapes.length).toBeGreaterThan(0);
      expect((shapes[0] as BrepkitHandle).type).toBe('solid');
    });

    it('exportSTL binary returns ArrayBuffer', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const result = adapter.exportSTL(box, true);
      expect(result).toBeInstanceOf(ArrayBuffer);
    });

    it('importSTL returns solid handle', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      const shape = adapter.importSTL(new ArrayBuffer(10));
      expect((shape as BrepkitHandle).type).toBe('solid');
    });
  });

  describe('modification', () => {
    it('fillet delegates with uniform radius', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);
      const edges = adapter.iterShapes(box, 'edge');
      adapter.fillet(box, edges, 0.5);

      expect(mock.fillet).toHaveBeenCalledWith(
        (box as BrepkitHandle).id,
        edges.map((e) => (e as BrepkitHandle).id),
        0.5
      );
    });

    it('chamfer delegates with uniform distance', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);
      const edges = adapter.iterShapes(box, 'edge');
      adapter.chamfer(box, edges, 0.3);

      expect(mock.chamfer).toHaveBeenCalledWith(
        (box as BrepkitHandle).id,
        edges.map((e) => (e as BrepkitHandle).id),
        0.3
      );
    });

    it('chamfers two equal distances symmetrically', () => {
      const mock = { ...createMockBrepKernel(), chamferV2: vi.fn(() => 99) };
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);
      const edges = adapter.iterShapes(box, 'edge');
      adapter.chamfer(box, edges, [0.3, 0.3]);
      adapter.chamfer(box, edges, () => [0.3, 0.3]);

      expect(mock.chamfer).toHaveBeenCalledTimes(2);
      const calls: unknown[][] = mock.chamfer.mock.calls;
      for (const call of calls) expect(call[2]).toBe(0.3);
      expect(mock.chamferV2).not.toHaveBeenCalled();
    });

    it('delegates two different distances to chamferV2', () => {
      const mock = { ...createMockBrepKernel(), chamferV2: vi.fn(() => 99) };
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);
      const edges = adapter.iterShapes(box, 'edge');
      const near = edges[0];
      adapter.chamfer(box, edges, [0.2, 0.4]);
      adapter.chamfer(box, edges, () => [0.2, 0.4]);

      expect(mock.chamferV2).toHaveBeenNthCalledWith(
        1,
        (box as BrepkitHandle).id,
        edges.map((e) => (e as BrepkitHandle).id),
        0.2,
        0.4
      );
      expect(mock.chamferV2).toHaveBeenCalledTimes(2);

      let caught: unknown;
      try {
        adapter.chamfer(box, edges, (edge) => (edge === near ? [0.2, 0.4] : 0.3));
      } catch (e) {
        caught = e;
      }
      expect(isUnsupportedKernelOperationError(caught)).toBe(true);
      expect(mock.chamferV2).toHaveBeenCalledTimes(2);
      expect(mock.chamfer).not.toHaveBeenCalled();
    });

    it('chamferDistAngle delegates to chamferDistanceAngle with the angle in radians', () => {
      const mock = { ...createMockBrepKernel(), chamferDistanceAngle: vi.fn(() => 99) };
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);
      const edges = adapter.iterShapes(box, 'edge');
      adapter.chamferDistAngle(box, edges, 0.3, 45);

      expect(mock.chamferDistanceAngle).toHaveBeenCalledWith(
        (box as BrepkitHandle).id,
        edges.map((e) => (e as BrepkitHandle).id),
        0.3,
        expect.closeTo(Math.PI / 4, 12)
      );
      expect(mock.chamfer).not.toHaveBeenCalled();
    });

    it('shell delegates face handles', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(2, 2, 2);
      const faces = adapter.iterShapes(box, 'face');
      adapter.shell(box, [faces[0]], 0.2);

      expect(mock.shell).toHaveBeenCalledWith((box as BrepkitHandle).id, 0.2, [
        (faces[0] as BrepkitHandle).id,
      ]);
    });

    it('extrude delegates with direction and distance', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];
      adapter.extrude(face, [0, 0, 1], 5);

      expect(mock.extrude).toHaveBeenCalledWith((face as BrepkitHandle).id, 0, 0, 1, 5);
    });
  });

  // A shell from sew held the id of the solid the kernel wraps it in, so it
  // measured no area and meshed some other shell (brepkit#2196).
  describe('sewn shells', () => {
    const sewingMock = () =>
      Object.assign(createMockBrepKernel(), {
        weldShellsAndFaces: vi.fn((_faces: Uint32Array | number[], _tolerance: number) => 50),
        getSolidShells: vi.fn((_solid: number) => new Uint32Array([60])),
        getShellFaces: vi.fn((_shell: number) => [100, 101, 102]),
      });
    const sewBox = (adapter: BrepkitAdapter) =>
      adapter.sew(adapter.iterShapes(adapter.makeBox(1, 1, 1), 'face'));

    it('sew returns the sewn shell, not the solid the kernel wraps it in', () => {
      const mock = sewingMock();
      const adapter = new BrepkitAdapter(mock);

      const shell = sewBox(adapter) as BrepkitHandle;

      expect(mock.getSolidShells).toHaveBeenCalledWith(50);
      expect([shell.type, shell.id]).toEqual(['shell', 60]);
    });

    it('measures a shell as the sum of its faces', () => {
      const mock = sewingMock();
      const adapter = new BrepkitAdapter(mock);

      expect(adapter.area(sewBox(adapter))).toBe(12);
      expect(mock.getShellFaces).toHaveBeenCalledWith(60);
    });

    it("meshes a shell's own faces", () => {
      const mock = sewingMock();
      const adapter = new BrepkitAdapter(mock);

      const result = adapter.mesh(sewBox(adapter), { tolerance: 0.1, angularTolerance: 0.5 });

      expect(mock.getShellFaces).toHaveBeenCalledWith(60);
      expect(result.faceGroups.map((g) => g.faceHash)).toEqual([100, 101, 102]);
    });

    it('solidFromShell builds the solid on the shell it is given', () => {
      const mock = sewingMock();
      const adapter = new BrepkitAdapter(mock);

      const solid = adapter.solidFromShell(sewBox(adapter)) as BrepkitHandle;

      expect(mock.solidFromShell).toHaveBeenCalledWith(60);
      expect(solid.type).toBe('solid');
    });
  });

  describe('history tracking', () => {
    it('translateWithHistory returns 1:1 face mapping for transforms', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const result = adapter.translateWithHistory(box, 1, 0, 0, [10, 11, 12], 1000);

      expect(result.shape).toBeDefined();
      expect(result.evolution.modified).toBeInstanceOf(Map);
      // Transform: each input face maps to corresponding output face
      expect(result.evolution.modified.size).toBe(3); // 3 input hashes
      expect(result.evolution.deleted.size).toBe(0);
    });

    it('fuseWithHistory detects generated/deleted faces', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(1, 1, 1);
      const b = adapter.makeBox(1, 1, 1);

      const result = adapter.fuseWithHistory(a, b, [10, 11], 1000);
      expect(result.shape).toBeDefined();
      expect(result.evolution.modified).toBeInstanceOf(Map);
      expect(result.evolution.generated).toBeInstanceOf(Map);
      expect(result.evolution.deleted).toBeInstanceOf(Set);
      // The mock returns faces [100, 101, 102], hashes are 100, 101, 102
      // Input hashes [10, 11] don't match → they're "deleted"
      // All output hashes are new → they're "generated"
      expect(result.evolution.deleted.size).toBe(2); // input hashes not in output
    });

    it('cutWithHistory with no input face hashes meshes no face', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(1, 1, 1);
      const b = adapter.makeBox(1, 1, 1);

      const result = adapter.cutWithHistory(a, b, [], 1000);

      expect(result.shape).toBeDefined();
      expect(mock.tessellateFace).not.toHaveBeenCalled();
      expect(result.evolution.modified.size).toBe(0);
      expect(result.evolution.generated.size).toBe(0);
      expect(result.evolution.deleted.size).toBe(0);
    });
  });

  describe('faces that keep their id through a fillet', () => {
    it('matches the last input face to the output face that replaces it', () => {
      const normals = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ];
      const replacesFace6 = 10;
      const mock = createMockBrepKernel();
      mock.getFaceNormal.mockImplementation(
        ((id: number) => normals[(id === replacesFace6 ? 6 : id) - 1] ?? []) as () => number[]
      );
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      mock.getSolidFaces.mockImplementation((id) =>
        id === (box as BrepkitHandle).id ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, replacesFace6]
      );
      const edges = adapter.iterShapes(box, 'edge');

      const { evolution } = adapter.filletWithHistory(box, edges, 0.1, [1, 2, 3, 4, 5, 6], 1000);

      expect(evolution.modified.get(6)).toEqual([replacesFace6]);
      expect(evolution.generated.size).toBe(0);
      expect(evolution.deleted.size).toBe(0);
    });
  });

  describe('kernel registry', () => {
    it('can be registered and used via withKernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      registerKernel('brepkit-test', adapter);

      const result = withKernel('brepkit-test', () => {
        const k = getKernel();
        expect(k.kernelId).toBe('brepkit');
        return k.makeBox(1, 1, 1);
      });

      expect((result as BrepkitHandle).type).toBe('solid');
    });
  });

  describe('shape construction (Phase 2)', () => {
    it('makeVertex creates a vertex handle', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const v = adapter.makeVertex(1, 2, 3);

      expect((v as BrepkitHandle).type).toBe('vertex');
      expect(mock.makeVertex).toHaveBeenCalledWith(1, 2, 3);
    });

    it('makeLineEdge creates edge between two points', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const edge = adapter.makeLineEdge([0, 0, 0], [1, 0, 0]);

      expect((edge as BrepkitHandle).type).toBe('edge');
      expect(mock.makeLineEdge).toHaveBeenCalledWith(0, 0, 0, 1, 0, 0);
    });

    it('makeWire creates wire from edges', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const e1 = adapter.makeLineEdge([0, 0, 0], [1, 0, 0]);
      const e2 = adapter.makeLineEdge([1, 0, 0], [1, 1, 0]);
      const wire = adapter.makeWire([e1, e2]);

      expect((wire as BrepkitHandle).type).toBe('wire');
      expect(mock.makeWire).toHaveBeenCalled();
    });

    it('makeFace creates face from wire', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const e1 = adapter.makeLineEdge([0, 0, 0], [1, 0, 0]);
      const e2 = adapter.makeLineEdge([1, 0, 0], [1, 1, 0]);
      const e3 = adapter.makeLineEdge([1, 1, 0], [0, 0, 0]);
      const wire = adapter.makeWire([e1, e2, e3]);
      const face = adapter.makeFace(wire);

      expect((face as BrepkitHandle).type).toBe('face');
      expect(mock.makeFaceFromWire).toHaveBeenCalled();
    });

    it('makeCompound creates compound from solids', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(1, 1, 1);
      const b = adapter.makeBox(2, 2, 2);
      const compound = adapter.makeCompound([a, b]);

      expect((compound as BrepkitHandle).type).toBe('compound');
      expect(mock.makeCompound).toHaveBeenCalled();
    });
  });

  // brepkit-wasm 4.6.4 on refuses a face on a wire whose edges do not run end to
  // end, and its makeWire takes every edge as it runs.
  describe('wires whose edges run against the chain', () => {
    function chainMock(
      ends: Record<number, number[]>,
      {
        types = {},
        nurbs = {},
      }: { types?: Record<number, string>; nurbs?: Record<number, string> } = {}
    ) {
      let next = 500;
      // A rebuilt edge runs between the first six of its arguments.
      const rebuilt = (...args: unknown[]) => {
        const id = next++;
        ends[id] = args.slice(0, 6) as number[];
        return id;
      };
      return Object.assign(createMockBrepKernel(), {
        getEdgeVertices: vi.fn((edge: number) => ends[edge] ?? []),
        getEdgeCurveType: vi.fn((edge: number) => types[edge] ?? 'LINE'),
        getEdgeNurbsData: vi.fn((edge: number): string | null => nurbs[edge] ?? null),
        makeLineEdge: vi.fn(rebuilt),
        makeEllipseArc3d: vi.fn(rebuilt),
        makeNurbsEdge: vi.fn(rebuilt),
        makeWire: vi.fn((_edges: Uint32Array | number[], _closed: boolean) => 900),
      });
    }
    const edges = (...ids: number[]) => ids.map((id) => edgeHandle(id));

    it('turns a line that runs the other way and closes the chain', () => {
      const mock = chainMock({
        1: [0, 0, 0, 1, 0, 0],
        2: [1, 1, 0, 1, 0, 0],
        3: [1, 1, 0, 0, 0, 0],
      });
      const adapter = new BrepkitAdapter(mock);

      adapter.makeWireFromMixed(edges(1, 2, 3));

      expect(mock.makeLineEdge).toHaveBeenCalledWith(1, 0, 0, 1, 1, 0);
      expect(mock.makeWire).toHaveBeenCalledWith([1, 500, 3], true);
    });

    it("chains a mirrored half that leaves from the first half's start", () => {
      const mock = chainMock({
        1: [0, 0, 0, 1, 1, 0],
        2: [1, 1, 0, 2, 0, 0],
        3: [0, 0, 0, 1, -1, 0],
        4: [1, -1, 0, 2, 0, 0],
      });
      const adapter = new BrepkitAdapter(mock);

      adapter.makeWireFromMixed(edges(1, 2, 3, 4));

      expect(mock.makeWire).toHaveBeenCalledWith([1, 2, 500, 501], true);
      expect(mock.makeLineEdge.mock.calls).toEqual([
        [2, 0, 0, 1, -1, 0],
        [1, -1, 0, 0, 0, 0],
      ]);
    });

    it('turns a NURBS edge by reversing its poles, weights and knots', () => {
      const curve = {
        degree: 2,
        knots: [0, 0, 0, 0.25, 1, 1, 1],
        controlPoints: [0, 0, 0, 0.5, 1, 0, 1.5, 1, 0, 2, 0, 0],
        weights: [1, 0.5, 2, 1],
      };
      const mock = chainMock(
        { 1: [0, 0, 0, 2, 0, 0], 2: [0, 0, 0, 2, 0, 0] },
        { nurbs: { 2: JSON.stringify(curve) } }
      );
      const adapter = new BrepkitAdapter(mock);

      adapter.makeWireFromMixed(edges(1, 2));

      expect(mock.makeNurbsEdge).toHaveBeenCalledWith(
        2,
        0,
        0,
        0,
        0,
        0,
        2,
        [0, 0, 0, 0.75, 1, 1, 1],
        [2, 0, 0, 1.5, 1, 0, 0.5, 1, 0, 0, 0, 0],
        [1, 2, 0.5, 1]
      );
    });

    it('turns an elliptic arc about the opposite axis', () => {
      const mock = Object.assign(
        chainMock(
          { 1: [0, 0, 0, 0, 2, 0], 2: [3, 0, 0, 0, 2, 0], 3: [3, 0, 0, 0, 0, 0] },
          { types: { 2: 'ELLIPSE' } }
        ),
        {
          evaluateEdgeCurve: vi.fn((_edge: number, t: number) => [
            3 * Math.cos(t),
            2 * Math.sin(t),
            0,
          ]),
        }
      );
      const adapter = new BrepkitAdapter(mock);

      adapter.makeWireFromMixed(edges(1, 2, 3));

      const [args] = mock.makeEllipseArc3d.mock.calls;
      expect(args?.map((x) => Math.round(Number(x) * 1e9) / 1e9 + 0)).toEqual([
        0, 2, 0, 3, 0, 0, 0, 0, 0, 0, 0, -1, 1, 0, 0, 3, 2,
      ]);
      expect(mock.makeWire).toHaveBeenCalledWith([1, 500, 3], true);
    });

    it('leaves edges that make no single chain as given', () => {
      const mock = chainMock({ 1: [0, 0, 0, 1, 0, 0], 2: [5, 5, 0, 6, 5, 0] });
      const adapter = new BrepkitAdapter(mock);

      adapter.makeWireFromMixed(edges(1, 2));

      expect(mock.makeWire).toHaveBeenCalledWith([1, 2], false);
      expect(mock.makeLineEdge).not.toHaveBeenCalled();
    });
  });

  describe('geometry queries (Phase 2)', () => {
    it('surfaceType returns correct type', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];

      expect(adapter.surfaceType(face)).toBe('plane');
      expect(mock.getSurfaceType).toHaveBeenCalled();
    });

    it('surfaceNormal evaluates at (u,v)', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];

      const normal = adapter.surfaceNormal(face, 0.5, 0.5);
      expect(normal).toEqual([0, 0, 1]);
      expect(mock.evaluateSurfaceNormal).toHaveBeenCalled();
    });

    it('pointOnSurface evaluates at (u,v)', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];

      const point = adapter.pointOnSurface(face, 0.5, 0.5);
      expect(point).toEqual([1, 2, 3]);
    });

    it('outerWire returns wire handle', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];
      const wire = adapter.outerWire(face);

      expect((wire as BrepkitHandle).type).toBe('wire');
    });

    it('curveType returns correct type', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const edge = adapter.iterShapes(box, 'edge')[0];

      expect(adapter.curveType(edge)).toBe('line');
    });

    it('curveParameters returns domain', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const edge = adapter.iterShapes(box, 'edge')[0];

      const params = adapter.curveParameters(edge);
      expect(params).toEqual([0.0, 2.0]);
    });

    it('curvePointAtParam evaluates point', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const edge = adapter.iterShapes(box, 'edge')[0];

      const point = adapter.curvePointAtParam(edge, 1.0);
      expect(point).toEqual([0.5, 0, 0]);
    });

    it('curveTangent returns point and tangent', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const edge = adapter.iterShapes(box, 'edge')[0];

      const result = adapter.curveTangent(edge, 1.0);
      expect(result.point).toEqual([0.5, 0, 0]);
      expect(result.tangent).toEqual([1, 0, 0]);
    });

    it('iterShapes face→edge returns edges with their direction in the wire', () => {
      const mock = createMockBrepKernel();
      const wires: Record<number, number[]> = { 400: [200, 201, 200], 401: [202, 203] };
      const adapter = new BrepkitAdapter({
        ...mock,
        getFaceWires: () => Object.keys(wires).map(Number),
        getWireEdges: (wire: number) => wires[wire],
        isEdgeForwardInWire: (edge: number, wire: number) => edge !== 203 || wire !== 401,
      });
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];
      const edges = adapter.iterShapes(face, 'edge');

      expect(edges.map((edge) => (edge as BrepkitHandle).type)).toEqual(Array(4).fill('edge'));
      expect(edges.map((edge) => (edge as BrepkitHandle).id)).toEqual([200, 201, 202, 203]);
      const copies = edges.map((edge) => adapter.copyShape(edge));
      expect([...edges, ...copies].map((edge) => adapter.shapeOrientation(edge))).toEqual(
        Array(2).fill(['forward', 'forward', 'forward', 'reversed']).flat()
      );
    });

    it('iterShapes face→vertex returns vertices', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];
      const verts = adapter.iterShapes(face, 'vertex');

      expect(verts.length).toBe(4);
      expect((verts[0] as BrepkitHandle).type).toBe('vertex');
    });

    it('healSolid returns shape on success', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const healed = adapter.healSolid(box);
      expect(healed).toBe(box);
    });
  });

  describe('curve construction (Phase 3)', () => {
    it('makeCircleEdge creates NURBS circle', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const edge = adapter.makeCircleEdge([0, 0, 0], [0, 0, 1], 5);

      expect((edge as BrepkitHandle).type).toBe('edge');
      expect(mock.makeCircleEdgeWithRef).toHaveBeenCalled();
    });

    it('makeCircleArc creates partial arc', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const edge = adapter.makeCircleArc([0, 0, 0], [0, 0, 1], 5, 0, Math.PI);

      expect((edge as BrepkitHandle).type).toBe('edge');
    });

    it('makeBezierEdge creates NURBS from control points', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const edge = adapter.makeBezierEdge([
        [0, 0, 0],
        [1, 2, 0],
        [3, 0, 0],
      ]);

      expect((edge as BrepkitHandle).type).toBe('edge');
      expect(mock.makeNurbsEdge).toHaveBeenCalled();
      // Verify it's degree 2 (3 points - 1)
      const call = mock.makeNurbsEdge.mock.calls[0];
      expect(call?.[6]).toBe(2); // degree
    });

    it('makeBezierEdge rejects < 2 points', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      expect(() => adapter.makeBezierEdge([[0, 0, 0]])).toThrow('at least 2 points');
    });

    it('makeWireFromMixed creates wire from edges', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const e1 = adapter.makeLineEdge([0, 0, 0], [1, 0, 0]);
      const e2 = adapter.makeLineEdge([1, 0, 0], [1, 1, 0]);
      const wire = adapter.makeWireFromMixed([e1, e2]);

      expect((wire as BrepkitHandle).type).toBe('wire');
    });

    it('buildTriFace creates face from 3 points', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const face = adapter.buildTriFace([0, 0, 0], [1, 0, 0], [0, 1, 0]);

      expect(face).not.toBeNull();
      expect((face as BrepkitHandle).type).toBe('face');
    });

    it('buildTriFace returns null for degenerate triangle', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const face = adapter.buildTriFace([0, 0, 0], [1, 0, 0], [2, 0, 0]);

      expect(face).toBeNull();
    });

    it('interpolatePoints creates NURBS from 2 points', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const edge = adapter.interpolatePoints([
        [0, 0, 0],
        [5, 0, 0],
      ]);

      expect((edge as BrepkitHandle).type).toBe('edge');
      // 2 points → line edge
      expect(mock.makeLineEdge).toHaveBeenCalled();
    });

    it('interpolatePoints creates NURBS from 4+ points', () => {
      const mock = createMockBrepKernel();
      mock.interpolatePoints = vi.fn(() => 99);
      const adapter = new BrepkitAdapter(mock);
      const edge = adapter.interpolatePoints([
        [0, 0, 0],
        [1, 1, 0],
        [2, 0, 0],
        [3, 1, 0],
      ]);

      expect((edge as BrepkitHandle).type).toBe('edge');
      expect(mock.interpolatePoints).toHaveBeenCalled();
    });
  });

  describe('production-quality upgrades (Phase 12-14)', () => {
    it('uvBounds queries actual surface domain', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];
      const bounds = adapter.uvBounds(face);

      expect(bounds).toEqual({ uMin: 0, uMax: 1, vMin: 0, vMax: 1 });
      expect(mock.getSurfaceDomain).toHaveBeenCalled();
    });

    it('uvFromPoint returns UV coordinates via Newton projection', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];
      const uv = adapter.uvFromPoint(face, [1, 2, 3]);

      expect(uv).toEqual([0.5, 0.5]);
      expect(mock.projectPointOnSurface).toHaveBeenCalled();
    });

    it('projectPointOnFace returns closest 3D point', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];
      const point = adapter.projectPointOnFace(face, [5, 5, 5]);

      expect(point).toEqual([1, 2, 3]);
    });

    it('addHolesInFace creates face with inner wires', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(box, 'face')[0];
      const e1 = adapter.makeLineEdge([0.2, 0.2, 0], [0.4, 0.2, 0]);
      const e2 = adapter.makeLineEdge([0.4, 0.2, 0], [0.3, 0.4, 0]);
      const e3 = adapter.makeLineEdge([0.3, 0.4, 0], [0.2, 0.2, 0]);
      const hole = adapter.makeWire([e1, e2, e3]);
      const result = adapter.addHolesInFace(face, [hole]);

      expect((result as BrepkitHandle).type).toBe('face');
      expect(mock.addHolesToFace).toHaveBeenCalled();
    });

    it('offset delegates to WASM offsetSolid', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const result = adapter.offset(box, 0.5);

      expect((result as BrepkitHandle).type).toBe('solid');
      expect(mock.offsetSolidV2).toHaveBeenCalled();
    });

    it('hullFromPoints delegates to WASM convexHull', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const result = adapter.hullFromPoints(
        [
          { x: 0, y: 0, z: 0 },
          { x: 1, y: 0, z: 0 },
          { x: 0, y: 1, z: 0 },
          { x: 0, y: 0, z: 1 },
        ],
        0.01
      );

      expect((result as BrepkitHandle).type).toBe('solid');
      expect(mock.convexHull).toHaveBeenCalled();
    });
  });

  describe('native meshEdges (0.4.3)', () => {
    it('meshEdges delegates to native WASM meshEdges', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);
      const result = adapter.meshEdges(box, 0.1, 0.5);

      // Should call native meshEdgesAll (not per-edge tessellateEdge)
      expect(mock.meshEdgesAll).toHaveBeenCalled();
      expect(result.lines.length).toBeGreaterThan(0);
      expect(result.edgeGroups.length).toBe(2); // mock returns 2 edges
    });

    it('meshEdges passes tolerance to native method', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      adapter.meshEdges(box, 0.05, 0.5);

      expect(mock.meshEdgesAll).toHaveBeenCalledWith(expect.any(Number), 0.05, 0.5);
    });

    it('meshEdges prefers meshEdgesAll when available (1.0.8+)', () => {
      const mock = createMockBrepKernel();
      mock.meshEdgesAll = vi.fn((_solid: number, _deflection: number) => ({
        positions: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0],
        offsets: [0, 6],
        edgeCount: 2,
      }));
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      adapter.meshEdges(box, 0.1, 0.5);

      expect(mock.meshEdgesAll).toHaveBeenCalledWith(expect.any(Number), 0.1, 0.5);
      expect(mock.meshEdges).not.toHaveBeenCalled();
    });
  });

  describe('implementation coverage', () => {
    it('has no commonly-used methods throwing NotImplementedError', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      // Core operations should all work without throwing NotImplementedError
      const box = adapter.makeBox(1, 1, 1);
      expect(adapter.shapeType(box)).toBe('solid');
      expect(adapter.isNull(box)).toBe(false);
      expect(adapter.volume(box)).toBe(8.0);
      expect(adapter.kernelId).toBe('brepkit');
    });
  });

  describe('dispose', () => {
    it('is a no-op (arena-based memory)', () => {
      const adapter = new BrepkitAdapter(createMockBrepKernel());
      const del = vi.fn();
      adapter.dispose({ delete: del });
      expect(del).not.toHaveBeenCalled();
    });

    it("keeps a synthetic compound's child list, since an op can return its input", () => {
      const adapter = new BrepkitAdapter(createMockBrepKernel());
      const id = nextSyntheticId();
      syntheticCompounds.set(id, [edgeHandle(1)]);
      const source = compoundHandle(id);
      adapter.dispose(source);
      expect(syntheticCompounds.get(id)).toHaveLength(1);
      source.delete();
    });
  });

  describe('validation', () => {
    it('isValid returns true for valid solid', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      expect(adapter.isValid(box)).toBe(true);
      expect(mock.validateSolidRelaxed).toHaveBeenCalled();
    });

    it('isValid returns false for non-handle', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      expect(adapter.isValid(null)).toBe(false);
      expect(adapter.isValid({})).toBe(false);
    });
  });

  describe('distance', () => {
    it('solid-to-solid distance delegates to kernel', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const a = adapter.makeBox(1, 1, 1);
      const b = adapter.makeBox(1, 1, 1);

      const result = adapter.distance(a, b);
      expect(result.value).toBe(5.0);
      expect(mock.solidToSolidDistance).toHaveBeenCalled();
    });
  });

  describe('composed transforms', () => {
    it('composes translate + rotate into single matrix', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      const composed = adapter.composeTransform([
        { type: 'translate', x: 1, y: 0, z: 0 },
        { type: 'rotate', angle: 90, axis: [0, 0, 1] },
      ]);

      expect(composed.handle).toBeInstanceOf(Array);
      expect((composed.handle as number[]).length).toBe(16);

      // dispose is a no-op
      composed.dispose();
    });
  });

  describe('pattern generation', () => {
    it('linearPattern creates copies at correct offsets', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const pattern = adapter.linearPattern(box, [1, 0, 0], 5, 3);

      expect(pattern.length).toBe(3);
      expect(pattern[0]).toBe(box); // first is original
      // Others are copies
      expect(mock.copySolid).toHaveBeenCalledTimes(2);
    });

    it('circularPattern creates copies at correct angles', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);
      const box = adapter.makeBox(1, 1, 1);

      const pattern = adapter.circularPattern(box, [0, 0, 0], [0, 0, 1], 90, 4);

      expect(pattern.length).toBe(4);
      expect(pattern[0]).toBe(box);
      // 3 rotated copies
      expect(mock.copySolid).toHaveBeenCalledTimes(3);
    });
  });

  describe('loft along rails and under end conditions', () => {
    /**
     * A mock kernel whose `loftWithOptions` refuses a condition on a ruled loft
     * when `readsGuides`, as brepkit-wasm 4.11.0 does, and builds every loft it
     * is given when not, as the builds before it do.
     */
    function guideKernel(readsGuides: boolean) {
      let next = 500;
      return Object.assign(createMockBrepKernel(), {
        checkpoint: vi.fn(() => 7),
        restore: vi.fn((_checkpoint: number) => {}),
        discardCheckpoint: vi.fn((_checkpoint: number) => {}),
        makePolygon: vi.fn((_coords: number[]) => next++),
        loftWithOptions: vi.fn((_faces: number[], json: string) => {
          const options = JSON.parse(json) as { ruled?: boolean; start?: unknown };
          if (readsGuides && options.ruled === true && options.start !== undefined) {
            throw new Error('a ruled loft takes no end condition');
          }
          return next++;
        }),
      });
    }

    const profileOf = (adapter: BrepkitAdapter): ReturnType<BrepkitAdapter['makeFace']> =>
      adapter.makeFace(adapter.makeWire([adapter.makeLineEdge([0, 0, 0], [1, 0, 0])]));

    it('sends rails and end conditions to a brepkit-wasm that reads them, probing once', () => {
      const mock = guideKernel(true);
      const adapter = new BrepkitAdapter(mock);
      const profiles = [profileOf(adapter), profileOf(adapter)];
      const rail = adapter.makeLineEdge([0, 0, 0], [0, 0, 10]) as BrepkitHandle;
      const face = profiles[0] as BrepkitHandle;

      for (let i = 0; i < 2; i++) {
        adapter.loftGuided?.(profiles, {
          rails: [rail],
          start: { kind: 'tangent', face, weight: 2 },
          end: { kind: 'normal' },
        });
      }
      // One probe, then the two lofts.
      expect(mock.loftWithOptions).toHaveBeenCalledTimes(3);
      const [, json] = mock.loftWithOptions.mock.calls[2] ?? [];
      expect(JSON.parse(json ?? '{}')).toEqual({
        rails: [rail.id],
        railWires: [],
        start: { kind: 'tangent', face: face.id, weight: 2 },
        end: { kind: 'normal' },
      });
      expect(mock.restore).toHaveBeenCalledExactlyOnceWith(7);
      expect(mock.discardCheckpoint).toHaveBeenCalledExactlyOnceWith(7);
    });

    it('refuses them on a brepkit-wasm that drops the options, probing once', () => {
      const mock = guideKernel(false);
      const adapter = new BrepkitAdapter(mock);
      const profiles = [profileOf(adapter), profileOf(adapter)];

      for (let i = 0; i < 2; i++) {
        let caught: unknown;
        try {
          adapter.loftGuided?.(profiles, { start: { kind: 'normal' } });
        } catch (e) {
          caught = e;
        }
        expect(isUnsupportedKernelOperationError(caught)).toBe(true);
      }
      // The probe alone: no loft went to the kernel without its guides.
      expect(mock.loftWithOptions).toHaveBeenCalledOnce();
      expect(mock.restore).toHaveBeenCalledExactlyOnceWith(7);
      expect(mock.discardCheckpoint).toHaveBeenCalledExactlyOnceWith(7);
    });
  });

  // A loft to its sides alone returns a shell, which the adapter labelled a
  // solid, and a weld of a holed face to its hole's walls needs a kernel that
  // faces those walls into the hole (brepkit#2370).
  describe('a loft to its sides, welded to faces with holes', () => {
    /**
     * A mock kernel whose weld of the probe's plate reads `plateVolume`: 8 as
     * brepkit-wasm 4.11.19 gives, with the hole left out, and 10 as the
     * builds before it give, with the hole added.
     */
    function weldKernel(plateVolume: number, wiresPerFace: number) {
      let next = 500;
      return Object.assign(createMockBrepKernel(), {
        checkpoint: vi.fn(() => 7),
        restore: vi.fn((_checkpoint: number) => {}),
        discardCheckpoint: vi.fn((_checkpoint: number) => {}),
        makePolygon: vi.fn((_coords: number[]) => next++),
        makePolygonWire: vi.fn((_coords: number[]) => next++),
        makePlanarFaceFromWire: vi.fn((_wire: number) => next++),
        getFaceWires: vi.fn((_face: number) => new Uint32Array(wiresPerFace)),
        weldShellsAndFaces: vi.fn((_faces: Uint32Array | number[], _tolerance: number) => 50),
        getSolidShells: vi.fn((_solid: number) => new Uint32Array([60])),
        volume: vi.fn((_solid: number, _deflection: number) => plateVolume),
      });
    }
    const sewBox = (adapter: BrepkitAdapter) =>
      adapter.sew(adapter.iterShapes(adapter.makeBox(1, 1, 1), 'face'));

    it('labels the sides of a loft a shell, and a closed loft a solid', () => {
      const mock = Object.assign(createMockBrepKernel(), {
        loftWithOptions: vi.fn((_faces: number[], _json: string) => 77),
      });
      const adapter = new BrepkitAdapter(mock);
      const profiles = [0, 1].map(() =>
        adapter.makeFace(adapter.makeWire([adapter.makeLineEdge([0, 0, 0], [1, 0, 0])]))
      );

      const sides = adapter.loftAdvanced(profiles, { solid: false, ruled: true }) as BrepkitHandle;
      const closed = adapter.loftAdvanced(profiles, { ruled: true }) as BrepkitHandle;

      expect([sides.type, sides.id]).toEqual(['shell', 77]);
      expect([closed.type, closed.id]).toEqual(['solid', 77]);
    });

    it('welds holed faces on a brepkit-wasm that faces a hole wall in, probing once', () => {
      const mock = weldKernel(8, 2);
      const adapter = new BrepkitAdapter(mock);

      for (let i = 0; i < 2; i++) {
        const shell = sewBox(adapter) as BrepkitHandle;
        expect([shell.type, shell.id]).toEqual(['shell', 60]);
      }
      // One probe, then the two welds.
      expect(mock.weldShellsAndFaces).toHaveBeenCalledTimes(3);
      expect(mock.restore).toHaveBeenCalledExactlyOnceWith(7);
      expect(mock.discardCheckpoint).toHaveBeenCalledExactlyOnceWith(7);
    });

    it('refuses them on a brepkit-wasm that adds the hole, probing once', () => {
      const mock = weldKernel(10, 2);
      const adapter = new BrepkitAdapter(mock);

      for (let i = 0; i < 2; i++) {
        let caught: unknown;
        try {
          sewBox(adapter);
        } catch (e) {
          caught = e;
        }
        expect(isUnsupportedKernelOperationError(caught)).toBe(true);
      }
      // The probe alone: no weld of the caller's faces went to the kernel.
      expect(mock.weldShellsAndFaces).toHaveBeenCalledOnce();
      expect(mock.restore).toHaveBeenCalledExactlyOnceWith(7);
      expect(mock.discardCheckpoint).toHaveBeenCalledExactlyOnceWith(7);
    });

    it('welds faces with no hole on any brepkit-wasm, with no probe', () => {
      const mock = weldKernel(10, 1);
      const adapter = new BrepkitAdapter(mock);

      const shell = sewBox(adapter) as BrepkitHandle;

      expect([shell.type, shell.id]).toEqual(['shell', 60]);
      expect(mock.weldShellsAndFaces).toHaveBeenCalledOnce();
      expect(mock.checkpoint).not.toHaveBeenCalled();
    });
  });

  describe('blend, match and fair surfaces', () => {
    function surfaceKernel() {
      let next = 700;
      return Object.assign(createMockBrepKernel(), {
        blendSurface: vi.fn(
          (_a: number[], _fa: number, _b: number[], _fb: number, _options: string) => next++
        ),
        matchSurface: vi.fn((_f: number, _e: number, _t: number, _options: string) => next++),
        fairSurface: vi.fn((_f: number, _tolerance: number) => next++),
      });
    }
    const handles = (adapter: BrepkitAdapter) => {
      const edge = adapter.makeLineEdge([0, 0, 0], [1, 0, 0]) as BrepkitHandle;
      const other = adapter.makeLineEdge([0, 1, 0], [1, 1, 0]) as BrepkitHandle;
      const face = adapter.makeFace(adapter.makeWire([edge])) as BrepkitHandle;
      const target = adapter.makeFace(adapter.makeWire([other])) as BrepkitHandle;
      return { edge, other, face, target };
    };

    it('sends each operation its handles and options', () => {
      const mock = surfaceKernel();
      const adapter = new BrepkitAdapter(mock);
      const { edge, other, face, target } = handles(adapter);

      const blend = adapter.blendSurface?.([edge], face, [other], target, {
        continuity: 'g2',
        weights: [1, 1.5],
      }) as BrepkitHandle;
      expect(blend.type).toBe('face');
      expect(mock.blendSurface).toHaveBeenCalledExactlyOnceWith(
        [edge.id],
        face.id,
        [other.id],
        target.id,
        JSON.stringify({ continuity: 'g2', weights: [1, 1.5] })
      );

      adapter.matchSurface?.(face, edge, other, { continuity: 'g1', targetFace: target });
      expect(mock.matchSurface).toHaveBeenCalledExactlyOnceWith(
        face.id,
        edge.id,
        other.id,
        JSON.stringify({ continuity: 'g1', targetFace: target.id })
      );

      adapter.fairSurface?.(face, 0.05);
      expect(mock.fairSurface).toHaveBeenCalledExactlyOnceWith(face.id, 0.05);
    });

    it('refuses each on a brepkit-wasm without the bindings', () => {
      const adapter = new BrepkitAdapter(createMockBrepKernel());
      const { edge, other, face, target } = handles(adapter);
      const calls = [
        () => adapter.blendSurface?.([edge], face, [other], target, { continuity: 'g1' }),
        () => adapter.matchSurface?.(face, edge, other, { continuity: 'g1' }),
        () => adapter.fairSurface?.(face, 0.05),
      ];
      for (const call of calls) {
        let caught: unknown;
        try {
          call();
        } catch (e) {
          caught = e;
        }
        expect(isUnsupportedKernelOperationError(caught)).toBe(true);
      }
    });
  });

  describe('fillet corner options', () => {
    const cornerOf = (adapter: BrepkitAdapter) => {
      const solid = adapter.makeBox(10, 10, 10);
      const edges = (adapter.iterShapes(solid, 'edge') as BrepkitHandle[]).slice(0, 3);
      const vertex = adapter.makeVertex(0, 0, 0) as BrepkitHandle;
      return { solid, edges, vertex };
    };

    it('sends the corners to filletV2Corners as its JSON', () => {
      let next = 800;
      const mock = Object.assign(createMockBrepKernel(), {
        filletV2Corners: vi.fn(
          (_solid: number, _edges: number[], _radius: number, _corners: string) => next++
        ),
      });
      const adapter = new BrepkitAdapter(mock);
      const { solid, edges, vertex } = cornerOf(adapter);
      const [first] = edges;
      if (!first) throw new Error('the mock box has no edges');

      const result = adapter.filletCorners?.(solid, edges, 2, [
        { vertex, setbacks: [{ edge: first, distance: 3 }], corner: 'g2' },
        { vertex },
      ]) as BrepkitHandle;
      expect(result.type).toBe('solid');
      expect(mock.filletV2Corners).toHaveBeenCalledExactlyOnceWith(
        (solid as BrepkitHandle).id,
        edges.map((e) => e.id),
        2,
        JSON.stringify([
          { vertex: vertex.id, setbacks: [{ edge: first.id, distance: 3 }], corner: 'g2' },
          { vertex: vertex.id },
        ])
      );
    });

    it('refuses them on a brepkit-wasm without the binding', () => {
      const adapter = new BrepkitAdapter(createMockBrepKernel());
      const { solid, edges, vertex } = cornerOf(adapter);
      let caught: unknown;
      try {
        adapter.filletCorners?.(solid, edges, 2, [{ vertex }]);
      } catch (e) {
        caught = e;
      }
      expect(isUnsupportedKernelOperationError(caught)).toBe(true);
    });
  });

  describe('draft (angle callback)', () => {
    it('keeps the error that the angle callback throws', () => {
      const adapter = new BrepkitAdapter(createMockBrepKernel());
      const solid = adapter.makeBox(1, 1, 1);
      const face = adapter.iterShapes(solid, 'face')[0];
      if (!face) throw new Error('expected a face');
      const angle = () => {
        throw new Error('no angle for this face');
      };
      expect(() => adapter.draft(solid, [face], [0, 0, 1], [0, 0, 0], angle)).toThrow(
        'no angle for this face'
      );
    });
  });

  describe('fillet (variable radius)', () => {
    /**
     * A mock kernel whose probe fillet, a 10 mm cube edge rounded from 1 to 2,
     * leaves `probeVolume`: 995 reads as a round, 988.3 as a flat bevel.
     */
    function lawKernel(probeVolume = 995) {
      const mock = Object.assign(createMockBrepKernel(), {
        checkpoint: vi.fn(() => 7),
        restore: vi.fn((_checkpoint: number) => {}),
        discardCheckpoint: vi.fn((_checkpoint: number) => {}),
      });
      mock.volume.mockReturnValue(probeVolume);
      return mock;
    }

    /** The specs filletVariable got after the adapter's probe. */
    function lawSpecs(mock: ReturnType<typeof lawKernel>): unknown[] {
      return mock.filletVariable.mock.calls.slice(1).map(([, json]) => JSON.parse(json));
    }

    it('fillets a radius that varies along an edge along a linear law', () => {
      const mock = lawKernel();
      const adapter = new BrepkitAdapter(mock);

      const solid = adapter.makeBox(10, 10, 10);
      const edges = (adapter.iterShapes(solid, 'edge') as BrepkitHandle[]).slice(0, 2);
      const [near, far] = edges.map((edge) => edge.id);
      adapter.fillet(solid, edges, [1, 3]);
      adapter.fillet(solid, edges, (edge) => ((edge as BrepkitHandle).id === near ? 2 : [2, 4]));

      expect(mock.fillet).not.toHaveBeenCalled();
      expect(lawSpecs(mock)).toEqual([
        [
          { edge: near, law: 'linear', start: 1, end: 3 },
          { edge: far, law: 'linear', start: 1, end: 3 },
        ],
        [
          { edge: near, law: 'constant', start: 2, end: 2 },
          { edge: far, law: 'linear', start: 2, end: 4 },
        ],
      ]);
    });

    it('fillets one constant radius with fillet and different radii with filletVariable', () => {
      const mock = lawKernel();
      const adapter = new BrepkitAdapter(mock);

      const solid = adapter.makeBox(10, 10, 10);
      const edges = (adapter.iterShapes(solid, 'edge') as BrepkitHandle[]).slice(0, 2);
      const [near, far] = edges.map((edge) => edge.id);
      adapter.fillet(solid, edges, [3, 3]);
      adapter.fillet(solid, edges, () => [2, 2]);

      const calls: unknown[][] = mock.fillet.mock.calls;
      expect(calls.map((call) => call[2])).toEqual([3, 2]);
      expect(mock.filletVariable).not.toHaveBeenCalled();

      adapter.fillet(solid, edges, (edge) => ((edge as BrepkitHandle).id === near ? 1 : 2));
      expect(mock.fillet).toHaveBeenCalledTimes(2);
      expect(lawSpecs(mock)).toEqual([
        [
          { edge: near, law: 'constant', start: 1, end: 1 },
          { edge: far, law: 'constant', start: 2, end: 2 },
        ],
      ]);
    });

    it('filletVariable fillets a profile on the edge its hash names, two points at most', () => {
      const mock = lawKernel();
      const adapter = new BrepkitAdapter(mock);
      const solid = adapter.makeBox(10, 10, 10);
      const spec = (...radii: number[]) =>
        JSON.stringify({
          edge: 201,
          radii: radii.map((radius, i) => ({ param: i / (radii.length - 1 || 1), radius })),
        });

      adapter.filletVariable(solid, spec(2, 2));
      expect(mock.fillet).toHaveBeenCalledWith((solid as BrepkitHandle).id, [201], 2);

      adapter.filletVariable(solid, spec(2, 5));
      expect(mock.filletVariable).toHaveBeenLastCalledWith(
        (solid as BrepkitHandle).id,
        JSON.stringify([{ edge: 201, law: 'linear', start: 2, end: 5 }])
      );

      let caught: unknown;
      try {
        adapter.filletVariable(solid, spec(2, 4, 5));
      } catch (e) {
        caught = e;
      }
      expect(isUnsupportedKernelOperationError(caught)).toBe(true);
      expect(mock.filletVariable).toHaveBeenCalledTimes(2);
    });

    it('refuses a law on a brepkit-wasm that cuts a bevel along it, probing once', () => {
      const mock = lawKernel(1000 - 70 / 6);
      const adapter = new BrepkitAdapter(mock);
      const solid = adapter.makeBox(10, 10, 10);
      const edges = (adapter.iterShapes(solid, 'edge') as BrepkitHandle[]).slice(0, 1);

      for (let i = 0; i < 2; i++) {
        let caught: unknown;
        try {
          adapter.fillet(solid, edges, [1, 3]);
        } catch (e) {
          caught = e;
        }
        expect(isUnsupportedKernelOperationError(caught)).toBe(true);
      }
      expect(mock.filletVariable).toHaveBeenCalledOnce();
      expect(mock.restore).toHaveBeenCalledExactlyOnceWith(7);
      expect(mock.discardCheckpoint).toHaveBeenCalledExactlyOnceWith(7);
    });

    it('uses fast path for constant radius', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      const solid = adapter.makeBox(10, 10, 10);
      const edges = (adapter.iterShapes(solid, 'edge') as BrepkitHandle[]).slice(0, 1);
      adapter.fillet(solid, edges, 2);

      expect(mock.fillet).toHaveBeenCalledOnce();
      expect(mock.filletVariable).not.toHaveBeenCalled();
    });
  });

  describe('sweepPipeShell (auxiliary spine)', () => {
    it('refuses an arc spine or guide rather than sweeping along its chord', () => {
      let arcId = -1;
      const mock = Object.assign(createMockBrepKernel(), {
        guidedSweep: vi.fn((_face: number, ..._curves: unknown[]) => 99),
        getEdgeCurveType: vi.fn((edge: number) => (edge === arcId ? 'CIRCLE' : 'LINE')),
      });
      const adapter = new BrepkitAdapter(mock);
      const face = adapter.makeFace(adapter.makeWire([adapter.makeLineEdge([0, 0, 0], [1, 0, 0])]));
      const line = adapter.makeLineEdge([0, 0, 0], [0, 0, 10]);
      const arc = adapter.makeLineEdge([1, 0, 0], [0, 1, 10]);
      arcId = (arc as BrepkitHandle).id;

      for (const [spine, auxiliary] of [
        [line, arc],
        [arc, line],
      ]) {
        let caught: unknown;
        try {
          adapter.sweepPipeShell(face, spine, { auxiliary });
        } catch (e) {
          caught = e;
        }
        expect(isUnsupportedKernelOperationError(caught)).toBe(true);
      }
      expect(mock.guidedSweep).not.toHaveBeenCalled();

      adapter.sweepPipeShell(face, line, { auxiliary: line });
      expect(mock.guidedSweep).toHaveBeenCalledOnce();
    });
  });

  describe('reverseCurve2d', () => {
    const adapter = new BrepkitAdapter(createMockBrepKernel());

    it('reverses the multiplicities of a B-spline with its knots', () => {
      const curve = adapter.deserializeCurve2d(
        JSON.stringify({
          __bk2d: 'bspline',
          poles: [
            [0, 0],
            [1, 4],
            [3, 5],
            [6, 1],
            [8, 2],
            [9, 7],
            [12, 3],
          ],
          knots: [0, 1, 2, 4],
          multiplicities: [4, 2, 1, 4],
          degree: 3,
          isPeriodic: false,
        })
      );
      const samples = [0, 0.5, 1, 1.5, 2, 3, 4];
      const before = samples.map((t) => adapter.evaluateCurve2d(curve, 4 - t));

      adapter.reverseCurve2d(curve);

      expect(adapter.getCurve2dBSplineData(curve)?.multiplicities).toEqual([4, 1, 2, 4]);
      samples.forEach((t, i) => {
        const [x, y] = adapter.evaluateCurve2d(curve, t);
        expect(x).toBeCloseTo(before[i]?.[0] ?? NaN, 9);
        expect(y).toBeCloseTo(before[i]?.[1] ?? NaN, 9);
      });
    });
  });

  describe('transformCurve2dGeneral', () => {
    const adapter = new BrepkitAdapter(createMockBrepKernel());
    const transform = (scale: number, [a, b, c, d]: [number, number, number, number]) => ({
      a: a * scale,
      b: b * scale,
      c: c * scale,
      d: d * scale,
      tx: 0,
      ty: 0,
    });

    it('keeps the sense of a rotation whose determinant is below the number range', () => {
      const circle = adapter.makeCircle2d(0, 1e170, 1e169);
      const out = adapter.transformCurve2dGeneral(circle, transform(1e-170, [0, -1, 1, 0]));
      expect(adapter.getCurve2dCircleData(out)).toMatchObject({ isDirect: true });
      expect(adapter.getCurve2dCircleData(out)?.cx).toBeCloseTo(-1, 9);
      expect(adapter.getCurve2dCircleData(out)?.radius).toBeCloseTo(0.1, 9);
    });

    it('does not read a shear as a rotation when the products of its entries are 0', () => {
      const circle = adapter.makeCircle2d(0, 0, 1e170);
      const shear = transform(1e-170, [1, 0.5, 0, Math.sqrt(3) / 2]);
      expect(
        adapter.getCurve2dCircleData(adapter.transformCurve2dGeneral(circle, shear))
      ).toBeNull();
    });
  });

  describe('makeArc2dTangent', () => {
    it('produces a correct arc for a quarter-circle', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      // Quarter-circle: start=(1,0), tangent=(0,1), end=(0,1) → unit circle at origin.
      const arc = adapter.makeArc2dTangent(1, 0, 0, 1, 0, 1);

      expect(adapter.getCurve2dType(arc)).toBe('CIRCLE');
      const start = adapter.evaluateCurve2d(arc, 0);
      const end = adapter.evaluateCurve2d(arc, 1);
      expect(start[0]).toBeCloseTo(1, 6);
      expect(start[1]).toBeCloseTo(0, 6);
      expect(end[0]).toBeCloseTo(0, 6);
      expect(end[1]).toBeCloseTo(1, 6);
      // The swept arc rides the unit circle.
      const mid = adapter.evaluateCurve2d(arc, 0.5);
      expect(Math.hypot(mid[0], mid[1])).toBeCloseTo(1, 5);
    });

    it('falls back to a line for collinear tangent', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      // Start=(0,0), tangent=(1,0), end=(5,0) — tangent parallel to chord.
      const result = adapter.makeArc2dTangent(0, 0, 1, 0, 5, 0);
      expect(adapter.getCurve2dType(result)).toBe('LINE');
    });

    it('handles CW arc direction', () => {
      const mock = createMockBrepKernel();
      const adapter = new BrepkitAdapter(mock);

      // Start=(1,0), tangent=(0,-1) → CW, end=(0,-1) on the unit circle.
      const arc = adapter.makeArc2dTangent(1, 0, 0, -1, 0, -1);

      expect(adapter.getCurve2dType(arc)).toBe('CIRCLE');
      const start = adapter.evaluateCurve2d(arc, 0);
      const end = adapter.evaluateCurve2d(arc, 1);
      expect(start[0]).toBeCloseTo(1, 6);
      expect(start[1]).toBeCloseTo(0, 6);
      expect(end[0]).toBeCloseTo(0, 6);
      expect(end[1]).toBeCloseTo(-1, 6);
      // CW sweep passes through the positive-x, negative-y quadrant.
      const mid = adapter.evaluateCurve2d(arc, 0.5);
      expect(Math.hypot(mid[0], mid[1])).toBeCloseTo(1, 5);
      expect(mid[0]).toBeGreaterThan(0);
      expect(mid[1]).toBeLessThan(0);
    });
  });
});
