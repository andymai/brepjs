/**
 * occt-wasm arena disposal — proves `using`/Symbol.dispose actually reclaims
 * arena slots on the occt-wasm kernel.
 *
 * occt-wasm shapes are arena-allocated: a handle's own `.delete()` is a no-op,
 * so a slot is only reclaimed via `kernel.dispose()` (→ `k.release(id)`).
 * `createHandle` routes disposal through the kernel, so a `using`-scoped shape
 * frees its slot. `getShapeCount()` is the ground-truth oracle — the JS-side
 * `getDisposalStats().liveHandles` is blind to orphaned pre-downcast slots.
 *
 * Gated to occt-wasm: no other kernel exposes the arena counter (brepkit is a
 * no-free arena; occt/manifold have different memory models).
 */
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { readFile, access } from 'node:fs/promises';
import { initKernel } from './setup.js';
import { withoutKernel } from './helpers/refusedSize.js';
import {
  box,
  solid,
  castResultShape,
  castShape,
  getBounds,
  removeFaces,
  measureDistance,
  cylinder,
  sphere,
  translate,
  clone,
  cut,
  fuse,
  intersect,
  fuseAll,
  cutAll,
  rectangularPattern,
  compound,
  fillet,
  chamfer,
  shell,
  offset,
  thicken,
  rotate,
  mirror,
  scale,
  applyMatrix,
  locate,
  polygon,
  line,
  wire,
  closedWire,
  extrude,
  revolve,
  loft,
  loftAll,
  sweep,
  guidedSweep,
  multiSectionSweep,
  thread,
  convexHull,
  hull,
  linearPattern,
  circularPattern,
  sketchCircle,
  sketchEllipse,
  sketchRectangle,
  Sketcher,
  CompoundSketch,
  drawRectangle,
  sketchExtrude,
  sketchRevolve,
  isShape3D,
  cone,
  torus,
  ellipsoid,
  drill,
  pocket,
  boss,
  mirrorJoin,
  complexExtrude,
  twistExtrude,
  supportExtrude,
  sketchRoundedRectangle,
  drawCircle,
  section,
  roof,
  surfaceFromGrid,
  createCamera,
  makeProjectedEdges,
  drawProjection,
  createAssemblyNode,
  addChild,
  addMate,
  solveAssembly,
  faceCenter,
  sketchText,
  loadFont,
  getWires,
  getFaces,
  faceGeomType,
  getEdges,
  variableFillet,
  getVertices,
  getShells,
  exportSTL,
  importSTL,
  importOBJ,
  fixShape,
  solidFromShell,
  autoHeal,
  edgesOfFace,
  verticesOfFace,
  facesOfEdge,
  wiresOfFace,
  verticesOfEdge,
  facesOfVertex,
  adjacentFaces,
  sharedEdges,
  measureArea,
  measureVolume,
  shape,
  measureLength,
  measureSurfaceProps,
  principalBoundingBox,
  registerKernel,
  withKernel,
  isOk,
  isErr,
  unwrapErr,
  unwrap,
  faceFinder,
  edgeFinder,
  sketchHelix,
  draft,
  chamferDistAngleShape,
  tagFaces,
  findFacesByTag,
  colorFaces,
  getFaceColor,
  exportSTEPConfigured,
  exportAssemblySTEP,
  instance,
  materialize,
  split,
  booleanPipeline,
  addHoles,
  assignRoles,
  composeTransforms,
  createDerivedFaceRef,
  createEdgeRef,
  createVertexRef,
  fill,
  innerWires,
  iterEdges,
  iterFaces,
  iterShells,
  iterSolids,
  iterVertices,
  iterWires,
  removeHolesFromFace,
  resolveEdgeRef,
  resolveVertexRef,
  sectionToFace,
  sketchFaceOffset,
  transformCopy,
  sewShells,
} from '@/index.js';
import * as csg from '@/csg/index.js';
import type { KernelShape } from '@/kernel/types.js';
import { fillet as filletFn } from '@/topology/modifierFns.js';
import {
  cutAllBisectWith,
  fuseAllBisectWith,
  type BisectKernelOps,
} from '@/topology/booleanBatchFns.js';
import type {
  AnyShape,
  ClosedWire,
  Dimension,
  Face,
  PlanarWire,
  Shape3D,
} from '@/core/shapeTypes.js';
import type { BooleanOptions, Result, Sketch, ValidSolid } from '@/index.js';
import { getKernel } from '@/kernel/index.js';
import { subShapeCount, subShapeHashes } from '@/topology/topologyQueryFns.js';
import { adjacentFaceHashes } from '@/topology/adjacencyFns.js';
import { collectInputFaceHashes } from '@/topology/metadata/metadataPropagation.js';
import { getFaceOrigins, setShapeOrigin } from '@/topology/metadata/originTrackingFns.js';
import { checkInterference, checkAllInterferences } from '@/measurement/interferenceFns.js';
import { DisposalScope } from '@/core/disposal.js';
import { makeExternalGear, makeInternalGear, makePlanetaryGear } from '@/gear/index.js';
import { makeFace } from '@/topology/surfaceBuilders.js';

const isOcctWasm = (process.env['TEST_KERNEL'] ?? 'occt') === 'occt-wasm';
let fontLoaded = false;

beforeAll(async () => {
  await initKernel();
  // Best-effort font load for the sketchText hole-glyph leak regression below.
  for (const p of [
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
    '/usr/share/fonts/dejavu-sans-mono-fonts/DejaVuSansMono.ttf',
    '/usr/share/fonts/adwaita-mono-fonts/AdwaitaMono-Regular.ttf',
    '/usr/share/fonts/TTF/DejaVuSansMono.ttf',
  ]) {
    try {
      await access(p);
      const buf = await readFile(p);
      fontLoaded = isOk(await loadFont(buf.buffer as ArrayBuffer, 'arena-test'));
      break;
    } catch {
      /* try next candidate */
    }
  }
}, 30000);

/** occt-wasm's live-shape arena counter, the ground-truth leak oracle. */
function arenaCount(): number {
  const adapter = getKernel() as unknown as {
    retainedKernelOwner?: { getRawKernel?: () => { getShapeCount?: () => number } };
  };
  const raw = adapter.retainedKernelOwner?.getRawKernel?.();
  const n = typeof raw?.getShapeCount === 'function' ? raw.getShapeCount() : undefined;
  if (typeof n !== 'number') throw new Error('arena counter unavailable');
  return n;
}

function disposeAll(arr: AnyShape<Dimension>[]): void {
  for (const h of arr) h[Symbol.dispose]();
}

type V3 = [number, number, number];

/** The triangles of a `size` cube at `at`, wound outward unless `inward`. */
function cubeTriangles(size: number, at: V3 = [0, 0, 0], inward = false): Array<[V3, V3, V3]> {
  const corner = (i: number): V3 => [
    at[0] + (i & 1 ? size : 0),
    at[1] + (i & 2 ? size : 0),
    at[2] + (i & 4 ? size : 0),
  ];
  const faces: V3[] = [
    [0, 2, 3],
    [0, 3, 1],
    [4, 5, 7],
    [4, 7, 6],
    [0, 1, 5],
    [0, 5, 4],
    [2, 6, 7],
    [2, 7, 3],
    [0, 4, 6],
    [0, 6, 2],
    [1, 3, 7],
    [1, 7, 5],
  ];
  return faces.map(([a, b, c]) =>
    inward ? [corner(a), corner(c), corner(b)] : [corner(a), corner(b), corner(c)]
  );
}

function textStl(triangles: Array<[V3, V3, V3]>): Blob {
  const lines = ['solid mesh'];
  for (const triangle of triangles) {
    lines.push('facet normal 0 0 0', 'outer loop');
    for (const [x, y, z] of triangle) lines.push(`vertex ${x} ${y} ${z}`);
    lines.push('endloop', 'endfacet');
  }
  lines.push('endsolid mesh', '');
  return new Blob([lines.join('\n')]);
}

/** Run `op` once to warm caches, then N times; return net arena growth per iteration. */
function perIterationLeak(op: () => void, iterations = 20): number {
  op();
  const before = arenaCount();
  for (let i = 0; i < iterations; i++) op();
  return (arenaCount() - before) / iterations;
}

const forceGc = (globalThis as { gc?: () => void }).gc;

/** Collects the garbage, also the shapes that only a lost shape held. */
async function drainGc(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    forceGc?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

describe.skipIf(!isOcctWasm || !forceGc)('occt-wasm shapes that a program loses', () => {
  const lostShapes: Array<[string, () => unknown]> = [
    ['box()', () => box(1, 2, 3)],
    ['fuse() of two boxes', () => unwrap(fuse(box(1, 2, 3), box(2, 1, 3)))],
    [
      'a chain of the wrapper',
      () =>
        shape(box(10, 10, 10))
          .cut(box(5, 5, 50))
          .fillet(0.5).val,
    ],
    ['getFaces()', () => getFaces(box(1, 2, 3))],
    ['getBounds()', () => getBounds(box(1, 2, 3))],
    ['an iterator after its first edge', () => iterEdges(box(1, 2, 3)).next()],
    ['an iterator after its first face', () => iterFaces(box(1, 2, 3)).next()],
  ];

  it.each(lostShapes)('garbage collection frees the shapes of %s', async (_name, make) => {
    make();
    await drainGc();
    const before = arenaCount();
    for (let i = 0; i < 20; i++) make();
    expect(arenaCount()).toBeGreaterThan(before);
    await vi.waitFor(async () => {
      await drainGc();
      expect(arenaCount()).toBe(before);
    }, 10_000);
  });

  it.each(['first', 'second'])('a second handle keeps the shape: lose the %s', async (lost) => {
    await drainGc();
    const before = arenaCount();
    const handles: Record<string, AnyShape<Dimension>> = {};
    const make = () => {
      handles['first'] = box(1, 2, 3);
      handles['second'] = castShape(handles['first'].wrapped);
    };
    const volumes = () => Object.values(handles).map((s) => unwrap(measureVolume(s as Shape3D)));
    make();
    expect(volumes()).toHaveLength(2);
    Reflect.deleteProperty(handles, lost);
    await drainGc();
    expect(arenaCount()).toBe(before + 1);
    expect(volumes().map((volume) => volume.toFixed(6))).toEqual(['6.000000']);
    for (const name of Object.keys(handles)) Reflect.deleteProperty(handles, name);
    await drainGc();
    expect(arenaCount()).toBe(before);
  });

  it('a face that a program found through its solid keeps the solid', async () => {
    let faces: Array<Face<Dimension>> = [];
    const findFaces = () => {
      const solid = box(1, 2, 3);
      const [edge] = getEdges(solid);
      const [face] = getFaces(solid);
      const [vertex] = getVertices(solid);
      if (!edge || !face || !vertex) throw new Error('a box has edges, faces and vertices');
      faces = [
        ...facesOfEdge(solid, edge),
        ...adjacentFaces(solid, face),
        ...facesOfVertex(solid, vertex),
      ];
    };
    const areas = () => faces.map((face) => Math.round(unwrap(measureArea(face))));
    await drainGc();
    const before = arenaCount();
    findFaces();
    await drainGc();
    expect(areas()).toHaveLength(9);
    expect(areas().filter((area) => ![2, 3, 6].includes(area))).toEqual([]);
    faces = [];
    await drainGc();
    expect(arenaCount()).toBe(before);
  });
});

describe.skipIf(!isOcctWasm)('occt-wasm arena disposal', () => {
  describe('using-scoped ops reclaim their arena slots', () => {
    it('primitives leak nothing', () => {
      expect(
        perIterationLeak(() => {
          using _b = box(10, 10, 10);
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using _c = cylinder(5, 10);
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using _s = sphere(5);
        })
      ).toBe(0);
    });

    it('castResultShape releases the raw result when the downcast throws', () => {
      using solid = box(10, 10, 10);
      // An open shell sews into a result typed as a solid whose downcast throws.
      const openShell = getFaces(solid)
        .slice(0, 5)
        .map((face) => face.wrapped);
      expect(
        perIterationLeak(() => {
          expect(() => castResultShape(getKernel().sewAndSolidify(openShell, 1e-6))).toThrow(
            /shape type mismatch/
          );
        })
      ).toBe(0);
    });

    it('transform leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _m = translate(b, [1, 0, 0]);
        })
      ).toBe(0);
    });

    it('mesh import sewing leaks nothing for closed, open, and multi-body meshes', async () => {
      const closed = (() => {
        using b = box(10, 10, 10);
        return unwrap(exportSTL(b));
      })();
      const twoBodies = (() => {
        using a = box(10, 10, 10);
        using unplaced = box(10, 10, 10);
        using b = translate(unplaced, [20, 0, 0]);
        using both = compound([a, b]);
        return unwrap(exportSTL(both));
      })();
      const open = new Blob([
        [
          'solid square',
          'facet normal 0 0 1',
          'outer loop',
          'vertex 0 0 0',
          'vertex 1 0 0',
          'vertex 1 1 0',
          'endloop',
          'endfacet',
          'endsolid square',
        ].join('\n'),
      ]);
      const tetra = ['v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1'];
      const tetraFaces = ['f -4 -2 -3', 'f -4 -3 -1', 'f -4 -1 -2', 'f -3 -2 -1'];
      const objClosed = new Blob([[...tetra, ...tetraFaces].join('\n')]);
      const objOpen = new Blob([[...tetra, 'f 1 2 3', 'f 1 3 4'].join('\n')]);
      const objTwoBodies = new Blob([
        [...tetra, ...tetraFaces, 'v 5 0 0', 'v 6 0 0', 'v 5 1 0', 'v 5 0 1', ...tetraFaces].join(
          '\n'
        ),
      ]);
      const hollow = await (async () => {
        using outer = box(20, 20, 20);
        using unplaced = box(10, 10, 10);
        using inner = translate(unplaced, [5, 5, 5]);
        const facets = async (shape: typeof outer, inward: boolean) => {
          const lines = (await unwrap(exportSTL(shape, { binary: false })).text()).split('\n');
          const body = lines.slice(
            1,
            lines.findIndex((l) => l.trim().startsWith('endsolid'))
          );
          if (!inward) return body;
          return body.map((line, i) => {
            // Swap the first and last vertex of each loop to turn the shell inward.
            if (body[i - 1]?.trim() === 'outer loop') return body[i + 2] ?? line;
            if (body[i - 3]?.trim() === 'outer loop') return body[i - 2] ?? line;
            return line;
          });
        };
        const text = [
          'solid hollow',
          ...(await facets(outer, false)),
          ...(await facets(inner, true)),
          'endsolid hollow',
        ];
        return new Blob([text.join('\n')]);
      })();
      const imports = [
        ...[closed, open, twoBodies, hollow].map((blob) => () => importSTL(blob)),
        ...[objClosed, objOpen, objTwoBodies].map((blob) => () => importOBJ(blob)),
      ];
      for (const load of imports) {
        const importOnce = async () => {
          using _s = unwrap(await load());
        };
        await importOnce();
        const before = arenaCount();
        for (let i = 0; i < 5; i++) await importOnce();
        expect(arenaCount() - before).toBe(0);
      }
    });

    it('mesh import fast path leaks nothing through its reversal, nesting, and fallback', async () => {
      const cube = cubeTriangles(10);
      const corners = [...new Set(cube.flat().map((v) => v.join(' ')))];
      const objCube = [
        ...corners.map((key) => `v ${key}`),
        ...cube.map((t) => `f ${t.map((v) => corners.indexOf(v.join(' ')) + 1).join(' ')}`),
      ].join('\n');
      const sheet: [V3, V3, V3] = [
        [0, 0, 50],
        [1, 0, 50],
        [1, 1, 50],
      ];
      // 5e-7 off the far corner: distinct to the analysis, merged by the sewing.
      const nudged = cube.map(
        (t, i) =>
          t.map((v) => (i === 2 && v.every((c) => c === 10) ? [10, 10, 10 + 5e-7] : v)) as [
            V3,
            V3,
            V3,
          ]
      );
      const cases = [
        { name: 'closed', repairs: false, blob: textStl(cube), load: importSTL },
        {
          name: 'inward',
          repairs: false,
          blob: textStl(cubeTriangles(10, [0, 0, 0], true)),
          load: importSTL,
        },
        {
          name: 'cavity and loose triangle',
          repairs: false,
          blob: textStl([...cubeTriangles(20), ...cubeTriangles(10, [5, 5, 5], true), sheet]),
          load: importSTL,
        },
        { name: 'open', repairs: false, blob: textStl(cube.slice(1)), load: importSTL },
        { name: 'OBJ closed', repairs: false, blob: new Blob([objCube]), load: importOBJ },
        { name: 'merged vertex', repairs: true, blob: textStl(nudged), load: importSTL },
      ];
      for (const { name, repairs, blob, load } of cases) {
        const spy = vi.spyOn(getKernel(), 'sewAndSolidify');
        try {
          const importOnce = async () => {
            using _s = unwrap(await load(blob));
          };
          await importOnce();
          expect(spy.mock.calls.length > 0, name).toBe(repairs);
          const before = arenaCount();
          for (let i = 0; i < 5; i++) await importOnce();
          expect(arenaCount() - before, name).toBe(0);
        } finally {
          spy.mockRestore();
        }
      }
    });

    it('sub-shape extraction (getFaces/getEdges) leaks nothing when disposed', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          for (const f of getFaces(b)) f[Symbol.dispose]();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          for (const e of getEdges(b)) e[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('measureDistance releases the vertices it samples for witness points', () => {
      // Each sampled vertex is a fresh slot from getSubShapes: 8 per box, so an
      // unreleased sample grew the arena by 16 per box-box call.
      using a = box(10, 10, 10);
      using b0 = box(10, 10, 10);
      using b = translate(b0, [15, 0, 0]);
      using c = cylinder(2, 5);
      expect(
        perIterationLeak(() => {
          measureDistance(a, b);
          measureDistance(a, c);
          const [fa] = getFaces(a);
          const [fb] = getFaces(b);
          if (fa && fb) measureDistance(fa, fb);
        })
      ).toBe(0);
    });

    it('checkInterference / checkAllInterferences leave no arena residue (checkpoint bulk-free)', () => {
      using a = box(10, 10, 10);
      using b0 = box(10, 10, 10);
      using b = translate(b0, [5, 0, 0]);
      expect(
        perIterationLeak(() => {
          checkInterference(a, b);
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          checkAllInterferences([a, b]);
        })
      ).toBe(0);
    });

    it('measuring solids and mixed compounds leaks nothing', () => {
      // Fresh shapes each iteration: a repeated call on one shape is a cache hit.
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          measureLength(b);
          measureSurfaceProps(b);
          using cyl = cylinder(2, 5);
          for (const f of getFaces(cyl)) measureLength(f);
          using s0 = sphere(2);
          using s = translate(s0, [0, 0, 20]);
          const loose = getFaces(s0)[0];
          if (!loose) throw new Error('sphere has no faces');
          using mixed = compound([b, s, loose]);
          measureVolume(mixed);
        })
      ).toBe(0);
    });

    it('principalBoundingBox frees its principal-frame copy', () => {
      // Fresh shapes each iteration: a repeated call on one shape is a cache hit.
      expect(
        perIterationLeak(() => {
          using b0 = box(600, 400, 18.5);
          using b = rotate(b0, 30, { axis: [0, 0, 1] });
          expect(isOk(principalBoundingBox(b))).toBe(true);
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using a = box(10, 10, 10);
          using c0 = box(10, 10, 10);
          using c = translate(c0, [30, 0, 0]);
          using pair = compound([a, c]);
          expect(isOk(principalBoundingBox(pair))).toBe(true);
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using a = box(10, 10, 10);
          using s0 = sphere(2);
          const loose = getFaces(s0)[0];
          if (!loose) throw new Error('sphere has no faces');
          using mixed = compound([a, loose]);
          expect(isOk(principalBoundingBox(mixed))).toBe(true);
        })
      ).toBe(0);
    });

    it('principalBoundingBox frees its principal-frame copy when bounds fail', () => {
      const base = getKernel();
      registerKernel(
        'arena-throwing-bounds',
        new Proxy(base, {
          get(target, prop) {
            if (prop === 'boundingBox') {
              return () => {
                throw new Error('bounds exploded');
              };
            }
            const value: unknown = Reflect.get(target, prop, target);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        })
      );
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          expect(isErr(withKernel('arena-throwing-bounds', () => principalBoundingBox(b)))).toBe(
            true
          );
        })
      ).toBe(0);
    });

    it('collectInputFaceHashes (metadata propagation) allocates no face handles', () => {
      // Runs on every WithHistory boolean/transform when inputs carry metadata.
      // Now backed by subShapeHashes, so it reads face hashes without a handle each.
      using b = box(10, 10, 10);
      setShapeOrigin(b, 1); // give it metadata so the collection actually iterates
      expect(
        perIterationLeak(() => {
          collectInputFaceHashes([b]);
        })
      ).toBe(0);
    });

    it('adjacentFaceHashes leaks nothing (native path disposes its owned results)', () => {
      // The native kernel.adjacentFaces returns owned fresh slots; adjacentFaceHashes
      // reads their hashes and disposes them, so nothing survives per call.
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const f0 = getFaces(b)[0];
          if (!f0) throw new Error('box must have a face');
          adjacentFaceHashes(b, f0);
        })
      ).toBe(0);
    });

    it('subShapeCount / subShapeHashes allocate no sub-shape handles', () => {
      // The whole point of the native fast path: read counts/hashes without
      // materialising a handle per sub-shape. Only the `using` box is allocated.
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          subShapeCount(b, 'face');
          subShapeCount(b, 'edge');
          subShapeHashes(b, 'face');
          subShapeHashes(b, 'vertex');
        })
      ).toBe(0);
    });

    it('clone leaks nothing when disposed', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = clone(b);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('booleans leak nothing when inputs and result are disposed', () => {
      // Every intermediate is `using`-disposed; the only survivor would be a
      // leak inside the boolean itself. (An undisposed intermediate here would
      // read as a false "+1" — the arena counter sees the whole arena.)
      expect(
        perIterationLeak(() => {
          using a = box(10, 10, 10);
          using inner = box(5, 5, 20);
          using tool = translate(inner, [3, 3, 0]);
          const r = cut(a, tool);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using a = box(10, 10, 10);
          using inner = box(5, 5, 20);
          using tool = translate(inner, [3, 3, 0]);
          const r = fuse(a, tool);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using a = box(10, 10, 10);
          using inner = box(5, 5, 20);
          using tool = translate(inner, [3, 3, 0]);
          const r = intersect(a, tool);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('N-way and multi-solid-tool booleans leak nothing', () => {
      expect(
        perIterationLeak(() => {
          using b1 = box(10, 10, 10);
          using i2 = box(10, 10, 10);
          using b2 = translate(i2, [5, 0, 0]);
          using i3 = box(10, 10, 10);
          using b3 = translate(i3, [10, 0, 0]);
          const r = fuseAll([b1, b2, b3]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using a = box(20, 20, 20);
          using i1 = box(3, 3, 30);
          using i2 = box(3, 3, 30);
          using pillar2 = translate(i2, [8, 0, 0]);
          using tool = compound([i1, pillar2]);
          const r = cut(a, tool);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('adjacency queries leak nothing per call (warm cache)', () => {
      // Shared parent with a warm adjacency cache: each query's per-call
      // allocation must return to baseline. The parent + borrowed sub-shape
      // handles are intentionally kept alive for the duration.
      const parent = box(10, 10, 10);
      const faces = getFaces(parent);
      const edges = getEdges(parent);
      const vertices = getVertices(parent);
      const f0 = faces[0];
      const f1 = faces[1];
      const e0 = edges[0];
      const v0 = vertices[0];
      if (!f0 || !f1 || !e0 || !v0) throw new Error('box must have faces, edges and vertices');

      expect(
        perIterationLeak(() => {
          disposeAll(edgesOfFace(f0));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          disposeAll(wiresOfFace(f0));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          disposeAll(verticesOfEdge(e0));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          disposeAll(facesOfVertex(parent, v0));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          disposeAll(verticesOfFace(f0));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          disposeAll(facesOfEdge(parent, e0));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          disposeAll(adjacentFaces(parent, f0));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          disposeAll(sharedEdges(f0, f1));
        })
      ).toBe(0);

      disposeAll(faces);
      disposeAll(edges);
      disposeAll(vertices);
      parent[Symbol.dispose]();
    });
  });

  describe('functions free the shapes that they do not return, and no others', () => {
    const must = <T>(value: T | undefined): T => {
      if (value === undefined) throw new Error('missing input');
      return value;
    };
    const square = (z: number) => {
      const corners: V3[] = [
        [0, 0, z],
        [10, 0, z],
        [10, 10, z],
        [0, 10, z],
      ];
      const sides = corners.map((from, i) => line(from, must(corners[(i + 1) % 4])));
      return unwrap(closedWire(unwrap(wire(sides))));
    };
    const makeInputs = () => {
      const block = box(20, 20, 20);
      const notched = unwrap(cut(box(20, 20, 10), box(4, 10, 5, { at: [10, 5, 7.5] })));
      const roles = new Map([['box', assignRoles(block, 'box')]]);
      const notchedRoles = new Map([['box', assignRoles(notched, 'box')]]);
      const edge = must(getEdges(block)[0]);
      // The notch opens the top and the front, so these two faces share two edges.
      const splitEdge = must(
        getEdges(notched).find((e) => {
          const { xMin, xMax, yMax, zMin } = getBounds(e);
          return xMin < 1e-6 && Math.abs(xMax - 8) < 1e-6 && yMax < 1e-6 && zMin > 9;
        })
      );
      const twoCircles = drawCircle(3)
        .fuse(drawCircle(3).translate([10, 0]))
        .sketchOnPlane('XY');
      if (!('faces' in twoCircles)) throw new Error('expected two sketches');
      const rod = mirror(cylinder(5, 10), { normal: [1, 0, 0] });
      return {
        shapes: {
          block,
          notched,
          rod,
          edge,
          holed: addHoles(sketchRectangle(20, 20).face(), [sketchCircle(3).wire]),
          pair: compound([box(1, 1, 1), box(2, 2, 2)]),
          profile: square(0),
          spine: unwrap(wire([line([0, 0, 0], [0, 0, 20])])),
          guide: unwrap(wire([line([10, 0, 0], [10, 0, 20])])),
          top: must(getFaces(block).find((f) => faceCenter(f)[2] > 19)),
          rodSide: must(getFaces(rod).find((f) => faceGeomType(f) === 'CYLINDRE')),
        },
        roles,
        notchedRoles,
        twoCircles,
        edgeRef: must(createEdgeRef('box', edge, block, roles)),
        splitEdgeRef: must(createEdgeRef('box', splitEdge, notched, notchedRoles)),
        vertexRef: must(createVertexRef('box', must(getVertices(block)[0]), block, roles)),
        move: composeTransforms([{ type: 'translate', v: [1, 2, 3] }]),
      };
    };
    type Inputs = ReturnType<typeof makeInputs>;
    type Op = (inputs: Inputs) => AnyShape<Dimension>[];
    let inputs: Inputs;
    beforeAll(() => {
      inputs = makeInputs();
    });

    const firstOf =
      (iterate: (shape: AnyShape<Dimension>) => Iterable<AnyShape<Dimension>>): Op =>
      ({ shapes }) => {
        for (const part of iterate(shapes.pair)) return [part];
        return [];
      };

    it.each<[string, Op]>([
      ['innerWires', ({ shapes }) => innerWires(shapes.holed)],
      ['removeHolesFromFace', ({ shapes }) => [removeHolesFromFace(shapes.holed)]],
      ['fill', ({ shapes }) => [unwrap(fill(shapes.holed))]],
      ['iterEdges, when the loop stops early', firstOf(iterEdges)],
      ['iterFaces, when the loop stops early', firstOf(iterFaces)],
      ['iterWires, when the loop stops early', firstOf(iterWires)],
      ['iterVertices, when the loop stops early', firstOf(iterVertices)],
      ['iterSolids, when the loop stops early', firstOf(iterSolids)],
      ['iterShells, when the loop stops early', firstOf(iterShells)],
      ['transformCopy', ({ shapes, move }) => [transformCopy(shapes.block, move)]],
      ['sectionToFace', ({ shapes }) => [unwrap(sectionToFace(shapes.block, 'XY'))]],
      [
        'closeWithMirror',
        () => [new Sketcher('XY').hLine(9).vLine(5).hLine(-9).closeWithMirror().wire],
      ],
      ['sketchFaceOffset', ({ shapes }) => [sketchFaceOffset(shapes.top, -1).wire]],
      ['Sketches.faces', ({ twoCircles }) => [twoCircles.faces()]],
      [
        'a sketch on a mirrored cylinder',
        ({ shapes }) => {
          const sketch = drawCircle(1).sketchOnFace(shapes.rodSide, 'original') as Sketch;
          return [sketch.wire, must(sketch.baseFace ?? undefined)];
        },
      ],
      [
        'a drawing with holes that leave no valid face on a cylinder',
        ({ shapes }) => {
          // The outline goes 1.5 times around the cylinder. isValid() is slow for more turns.
          const holes = drawCircle(0.1).translate(-0.4, 0).fuse(drawCircle(0.1).translate(0.4, 0));
          const outline = drawRectangle(1.5, 0.5).cut(holes);
          const sketch = outline.sketchOnFace(shapes.rodSide, 'bounds') as CompoundSketch;
          expect(() => sketch.face()).toThrow('valid face');
          sketch.delete();
          return [];
        },
      ],
      [
        'punchHole',
        ({ shapes }) => [
          drawCircle(3).punchHole(shapes.block, shapes.top, {
            height: 5,
            draftAngle: 10,
          }),
        ],
      ],
      [
        'punchHole, when the draft angle leaves no valid hole',
        ({ shapes }) => {
          expect(() =>
            drawRectangle(4, 4).punchHole(shapes.block, shapes.top, { height: 15, draftAngle: 10 })
          ).toThrow();
          return [];
        },
      ],
      [
        'loft with a start and an end point',
        ({ shapes }) => [
          unwrap(loft([shapes.profile], { startPoint: [5, 5, -5], endPoint: [5, 5, 5] })),
        ],
      ],
      [
        'guidedSweep to a shell',
        ({ shapes: { profile, spine, guide } }) => [
          unwrap(guidedSweep(profile, spine, [guide], { solid: false })),
        ],
      ],
      [
        'sweep to a shell',
        ({ shapes }) => {
          const swept = unwrap(sweep(shapes.profile, shapes.spine, {}, true));
          if (!Array.isArray(swept)) throw new Error('expected a shell and its end wires');
          return swept;
        },
      ],
      [
        'createEdgeRef',
        ({ shapes, roles }) => {
          createEdgeRef('box', shapes.edge, shapes.block, roles);
          return [];
        },
      ],
      [
        'createDerivedFaceRef',
        ({ shapes, roles }) => {
          createDerivedFaceRef('box', 'fillet', shapes.edge, shapes.block, roles);
          return [];
        },
      ],
      [
        'resolveEdgeRef, with one of two shared edges',
        ({ shapes, splitEdgeRef, notchedRoles }) => {
          const found = resolveEdgeRef(splitEdgeRef, notchedRoles, shapes.notched);
          if (!('edge' in found)) throw new Error(`edge not found: ${found.reason}`);
          expect(found.confidence).toBe('geometric-fallback');
          expect(getBounds(found.edge).xMax).toBeCloseTo(8, 6);
          return [found.edge];
        },
      ],
      [
        'resolveVertexRef',
        ({ shapes, vertexRef, roles }) => {
          const found = resolveVertexRef(vertexRef, roles, shapes.block);
          if (!('vertex' in found)) throw new Error(`vertex not found: ${found.reason}`);
          return [found.vertex];
        },
      ],
      [
        'a CSG fillet and chamfer',
        ({ edgeRef }) => {
          using evaluator = new csg.Evaluator();
          unwrap(evaluator.evaluate(csg.fillet(csg.box(20, 20, 20), edgeRef, 1)));
          unwrap(evaluator.evaluate(csg.chamfer(csg.box(20, 20, 20), edgeRef, 1)));
          return [];
        },
      ],
      [
        'a CSG shell with a reference to an edge',
        ({ edgeRef }) => {
          using evaluator = new csg.Evaluator();
          const node: object = { ...csg.shell(csg.box(20, 20, 20), [], 1), refs: [edgeRef] };
          const error = unwrapErr(evaluator.evaluate(node as csg.IRNode));
          expect(error.message).toContain('resolved to a non-face');
          return [];
        },
      ],
      [
        'the mesh of a CSG fillet that fails',
        ({ edgeRef }) => {
          using evaluator = new csg.Evaluator();
          const node = csg.fillet(csg.box(20, 20, 20), edgeRef, 100);
          const { metadata } = unwrapErr(evaluator.evaluateMesh(node));
          return metadata?.['failedEdges'] as AnyShape<Dimension>[];
        },
      ],
      [
        'sewShells, when the faces do not touch',
        ({ shapes }) => {
          using far = translate(shapes.top, [100, 0, 0]);
          expect(isErr(sewShells([shapes.top, far]))).toBe(true);
          return [];
        },
      ],
    ])('%s', (_name, op) => {
      expect(
        perIterationLeak(() => {
          disposeAll(op(inputs));
        })
      ).toBe(0);

      const kernel = getKernel();
      // The isValid() of brepjs keeps its first answer, also for a shape that is freed later.
      const works = (shape: AnyShape<Dimension>) => kernel.isValid(shape.wrapped);
      const kept = op(inputs);
      disposeAll(op(inputs));
      expect(kept.map(works)).toEqual(kept.map(() => true));
      disposeAll(kept);
      for (const [name, input] of Object.entries(inputs.shapes)) {
        expect(works(input), name).toBe(true);
      }
    });
  });

  describe('a query frees its shapes when the kernel stops in the middle of the list', () => {
    it.each<[string, (shape: AnyShape<Dimension>) => unknown]>([
      ['getEdges', getEdges],
      ['getFaces', getFaces],
      ['getWires', getWires],
      ['getVertices', getVertices],
      [
        'iterEdges',
        (solid) => {
          for (const edge of iterEdges(solid)) edge[Symbol.dispose]();
        },
      ],
    ])('%s', (_name, query) => {
      const kernel = getKernel();
      const downcast = kernel.downcast.bind(kernel);
      const spy = vi.spyOn(kernel, 'downcast');
      try {
        expect(
          perIterationLeak(() => {
            using solid = box(1, 2, 3);
            let entry = 0;
            spy.mockImplementation((...args) => {
              if (++entry === 4) throw new Error('kernel stopped');
              return downcast(...args);
            });
            expect(() => query(solid)).toThrow('kernel stopped');
            spy.mockImplementation(downcast);
          })
        ).toBe(0);
      } finally {
        spy.mockRestore();
      }
    });
  });

  it.each<[string, 'buildEdgeOnSurface' | 'liftCurve2dToPlane', (side: Face) => unknown]>([
    [
      'a round face',
      'buildEdgeOnSurface',
      (side) => drawRectangle(1, 1).sketchOnFace(side, 'original'),
    ],
    ['a plane', 'liftCurve2dToPlane', () => drawRectangle(1, 1).sketchOnPlane()],
  ])('a sketch on %s frees its edges when %s() stops at the third one', (_name, method, sketch) => {
    const kernel = getKernel();
    const makeEdge = kernel[method].bind(kernel) as (...args: unknown[]) => KernelShape;
    using tube = cylinder(5, 20);
    const side = getFaces(tube).find((f) => faceGeomType(f) === 'CYLINDRE');
    if (!side) throw new Error('expected a round face');
    const spy = vi.spyOn(kernel, method);
    try {
      expect(
        perIterationLeak(() => {
          let edges = 0;
          spy.mockImplementation((...args: unknown[]) => {
            if (++edges === 3) throw new Error('kernel stopped');
            return makeEdge(...args);
          });
          expect(() => sketch(side)).toThrow('kernel stopped');
        })
      ).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });

  describe('disposing a parent releases its cached topology', () => {
    it('a warm topology + adjacency cache is freed with the parent', () => {
      // No manual disposal of the borrowed sub-shape handles — the parent's
      // disposal must release the whole cache (extractors + adjacency maps).
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          getFaces(b);
          getEdges(b);
          getVertices(b);
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const es = getEdges(b);
          const fs = getFaces(b);
          const e0 = es[0];
          const f0 = fs[0];
          if (!e0 || !f0) throw new Error('box must have edges and faces');
          disposeAll(facesOfEdge(b, e0));
          disposeAll(adjacentFaces(b, f0));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const v0 = getVertices(b)[0];
          if (!v0) throw new Error('box must have vertices');
          disposeAll(facesOfVertex(b, v0));
        })
      ).toBe(0);
    });
  });

  describe('healing ops leak nothing', () => {
    it('fixShape / solidFromShell / autoHeal return the arena to baseline', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = fixShape(b);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const shells = getShells(b);
          const s0 = shells[0];
          if (s0) {
            const r = solidFromShell(s0);
            if (isOk(r)) unwrap(r)[Symbol.dispose]();
          }
          disposeAll(shells);
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = autoHeal(b);
          if (isOk(r)) r.value.shape[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it.each([
      ['the default options', {}],
      ['sewTolerance', { sewTolerance: 0.01 }],
      ['fixSelfIntersection', { fixSelfIntersection: true }],
    ])('autoHeal of an invalid shape leaks nothing with %s', (_name, options) => {
      const isValidSpy = vi.spyOn(getKernel(), 'isValid');
      const healInvalid = (invalid: AnyShape<Dimension>) => {
        isValidSpy.mockReturnValueOnce(false);
        const { shape, report } = unwrap(autoHeal(invalid, options));
        expect(report.alreadyValid).toBe(false);
        shape[Symbol.dispose]();
      };
      try {
        expect(
          perIterationLeak(() => {
            using b = box(10, 10, 10);
            healInvalid(b);
          })
        ).toBe(0);
        expect(
          perIterationLeak(() => {
            using edge = line([0, 0, 0], [10, 0, 0]);
            using w = unwrap(wire([edge]));
            healInvalid(w);
          })
        ).toBe(0);
      } finally {
        isValidSpy.mockRestore();
      }
    });
  });

  describe('modifier ops leak nothing when inputs and result are disposed', () => {
    // Modifiers return a fresh solid whose orphaned pre-downcast slot is released
    // by castResultShape/finalizeShape3D; the caller disposes the final result and
    // the source box. Any survivor is a leak inside the modifier itself.
    it('fillet leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = fillet(b, 1);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    const verticalEdges = (solid: Shape3D) =>
      getEdges(solid).filter((e) => getBounds(e).zMax - getBounds(e).zMin > 5);
    const bySide =
      <V>(near: V, far: V) =>
      (edge: AnyShape<Dimension>) =>
        getBounds(edge).xMin < 5 ? near : far;

    it('per-edge and tapered fillets leak nothing, with and without history', () => {
      for (const trackEvolution of [true, false]) {
        expect(
          perIterationLeak(() => {
            using b = box(10, 10, 10);
            const edges = verticalEdges(b);
            unwrap(filletFn(b, edges, bySide(1, 3), { trackEvolution }))[Symbol.dispose]();
            unwrap(filletFn(b, edges.slice(0, 1), [1, 3], { trackEvolution }))[Symbol.dispose]();
          })
        ).toBe(0);
      }
    });

    it('per-edge and asymmetric chamfers leak nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const edges = verticalEdges(b);
          unwrap(chamfer(b, edges, bySide(1, 2)))[Symbol.dispose]();
          unwrap(chamfer(b, edges, bySide<number | [number, number]>([1, 2], 1)))[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('chamferDistAngle leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          unwrap(chamferDistAngleShape(b, verticalEdges(b), 1, 30))[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('per-edge distance-angle chamfers leak nothing, on success or failure', () => {
      const near = { distance: 1, angle: 30 };
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const edges = verticalEdges(b);
          unwrap(chamfer(b, edges, bySide(near, { distance: 2, angle: 60 })))[Symbol.dispose]();
          unwrap(chamfer(b, edges, () => near))[Symbol.dispose]();
          expect(isErr(chamfer(b, edges, bySide<number | typeof near>(1, near)))).toBe(true);
          // 6 mm and 6·tan 45° setbacks on both sides of an edge of a 10 mm cube overlap.
          expect(isErr(chamfer(b, edges, bySide(near, { distance: 6, angle: 45 })))).toBe(true);
        })
      ).toBe(0);
    });

    it('distance-angle chamfers that carry face origins over leak nothing', () => {
      const near = { distance: 1, angle: 30 };
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          setShapeOrigin(b, 1);
          const edges = verticalEdges(b);
          using uniform = unwrap(chamferDistAngleShape(b, edges, 1, 30));
          using perEdge = unwrap(chamfer(b, edges, bySide(near, { distance: 2, angle: 60 })));
          expect(getFaceOrigins(uniform)?.size).toBeGreaterThan(0);
          expect(getFaceOrigins(perEdge)?.size).toBeGreaterThan(0);
        })
      ).toBe(0);
    });

    it('distance-angle chamfers with face history leak nothing, on success or failure', () => {
      const near = { distance: 1, angle: 30 };
      const isTop = (f: AnyShape<Dimension>) => getBounds(f).zMin > 10 - 1e-6;
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          tagFaces(b, getFaces(b).filter(isTop), 'top');
          colorFaces(b, getFaces(b).filter(isTop), '#00ff00');
          const edges = verticalEdges(b);
          using uniform = unwrap(chamferDistAngleShape(b, edges, 1, 30));
          using perEdge = unwrap(chamfer(b, edges, bySide(near, { distance: 2, angle: 60 })));
          using fromFace = unwrap(
            chamfer(b, edges, (e) => ({ ...near, face: facesOfEdge(b, e)[0] }))
          );
          for (const chamfered of [uniform, perEdge, fromFace]) {
            const [top] = findFacesByTag(chamfered, 'top');
            expect(top && getFaceColor(chamfered, top)).toEqual([0, 1, 0, 1]);
          }
          // 6 mm and 6·tan 45° setbacks on both sides of an edge of a 10 mm cube overlap.
          expect(isErr(chamfer(b, edges, bySide(near, { distance: 6, angle: 45 })))).toBe(true);
          // The top face does not meet a vertical edge.
          const top = getFaces(b).find(isTop);
          expect(isErr(chamfer(b, edges, () => ({ ...near, face: top })))).toBe(true);
        })
      ).toBe(0);
    });

    it('draft leaks nothing, for one face or several', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const sides = getFaces(b).filter((f) => getBounds(f).zMax - getBounds(f).zMin > 5);
          const options = { pullDirection: [0, 0, 1], neutralPlane: [0, 0, 5], angle: 5 } as const;
          unwrap(draft(b, sides.slice(0, 1), options))[Symbol.dispose]();
          unwrap(draft(b, sides, options))[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it.each([
      ['a shell', 'shell'],
      ['two solids', 'solids'],
      ['one solid in a compound', 'solid'],
    ])('draft leaks nothing when the kernel gives %s', (_name, kind) => {
      const kernel = getKernel();
      using a = box(10, 10, 10);
      using b = box(10, 10, 10, { at: [50, 0, 0] });
      const side = getFaces(a)[0];
      const [aShell] = getShells(a);
      if (!side || !aShell) throw new Error('box must have faces and a shell');
      const spy = vi.spyOn(kernel, 'draftWithHistory').mockImplementation(() => ({
        shape:
          kind === 'shell'
            ? kernel.copyShape(aShell.wrapped)
            : kernel.makeCompound(kind === 'solid' ? [a.wrapped] : [a.wrapped, b.wrapped]),
        evolution: { modified: new Map(), generated: new Map(), deleted: new Set() },
      }));
      try {
        expect(
          perIterationLeak(() => {
            const options = {
              pullDirection: [0, 0, 1],
              neutralPlane: [0, 0, 0],
              angle: 5,
            } as const;
            const r = draft(a, [side], options);
            expect(isOk(r)).toBe(kind === 'solid');
            if (isOk(r)) unwrap(r)[Symbol.dispose]();
          })
        ).toBe(0);
      } finally {
        spy.mockRestore();
      }
    });

    it('draft leaks nothing when the validity check throws', () => {
      const isValidSpy = vi.spyOn(getKernel(), 'isValid').mockImplementation(() => {
        throw new Error('check stopped');
      });
      try {
        expect(
          perIterationLeak(() => {
            using b = box(10, 10, 10);
            const sides = getFaces(b).filter((f) => getBounds(f).zMax - getBounds(f).zMin > 5);
            const options = {
              pullDirection: [0, 0, 1],
              neutralPlane: [0, 0, 0],
              angle: 5,
            } as const;
            expect(isErr(draft(b, sides, options))).toBe(true);
          })
        ).toBe(0);
      } finally {
        isValidSpy.mockRestore();
      }
    });

    it.each([3, 0])('variableFillet to a radius of %s leaks nothing', (radius) => {
      // A radius of 0 resolves the edge hash via getSubShapes (per-edge arena copies)
      // and unwraps the primitive's single-solid compound — both release their queried slots.
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          tagFaces(b, getFaces(b), 'side');
          const edge = getEdges(b)[0];
          if (!edge) return;
          unwrap(
            variableFillet(b, edge, [
              { param: 0, radius: 1 },
              { param: 1, radius },
            ])
          )[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('chamfer leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = chamfer(b, 1);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('shell leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const f0 = getFaces(b)[0];
          if (!f0) throw new Error('box must have faces');
          const r = shell(b, [f0], 1);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('atDistance finders release their reference vertex', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          faceFinder().atDistance(10, [5, 5, 0]).findAll(b);
          edgeFinder().atDistance(0, [0, 0, 0]).findAll(b);
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = shell(b, (f) => f.inDirection('Z').atDistance(10, [5, 5, 0]), 1);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('offset leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = offset(b, 1);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('removeFaces leaks nothing on success or when a face is kept', () => {
      // defeature returns a compound on occt-wasm; removeFaces takes the solid
      // out of it and must release the wrapper, the result, and any rejection.
      const probe = (pickBottom: boolean) =>
        perIterationLeak(() => {
          using b = box(20, 20, 10);
          using tool0 = box(4, 4, 5);
          using tool = translate(tool0, [8, 8, 5]);
          const cutResult = cut(b, tool);
          if (!isOk(cutResult)) throw new Error('cut failed');
          using part = unwrap(cutResult);
          const picked = getFaces(part).filter((f) => {
            const bb = getBounds(f);
            return pickBottom ? bb.zMax < 1e-6 : bb.xMin > 7.9 && bb.xMax < 12.1 && bb.zMin > 4.9;
          });
          const r = removeFaces(part, picked);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        });
      expect(probe(false)).toBe(0);
      expect(probe(true)).toBe(0);
    });

    it('thicken leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const f0 = getFaces(b)[0];
          if (!f0) throw new Error('box must have faces');
          const r = thicken(f0, 1);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });
  });

  describe('transform ops leak nothing when inputs and result are disposed', () => {
    // rotate/mirror/scale return a fresh shape directly (evolution metadata is
    // propagated, not retained); applyMatrix/locate return via castResultShape.
    // translate is covered above; these are its siblings.
    it('rotate leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _r = rotate(b, 30, { at: [0, 0, 0], axis: [0, 0, 1] });
        })
      ).toBe(0);
    });

    it('mirror leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _r = mirror(b, { normal: [0, 1, 0], at: [0, 0, 0] });
        })
      ).toBe(0);
    });

    it('scale leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _r = scale(b, 2, { center: [0, 0, 0] });
        })
      ).toBe(0);
    });

    it('applyMatrix leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = applyMatrix(b, [
            [1, 0, 0, 5],
            [0, 1, 0, 0],
            [0, 0, 1, 0],
            [0, 0, 0, 1],
          ]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('locate leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _r = locate(b, { type: 'translate', v: [5, 0, 0] });
        })
      ).toBe(0);
    });
  });

  describe('profile builders leak nothing when disposed', () => {
    // Regression: makePolygon built its edges + wire and disposed neither, and
    // makeWireFromMixed (kernel) exploded each input into edge sub-shape slots it
    // never released — 1 leaked slot per edge in *every* wire built from edges.
    it('polygon leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using _f = unwrap(
            polygon([
              [0, 0, 0],
              [10, 0, 0],
              [10, 10, 0],
              [0, 10, 0],
            ])
          );
        })
      ).toBe(0);
    });

    it('wire (assembleWire) leaks nothing per edge', () => {
      expect(
        perIterationLeak(() => {
          using e1 = line([0, 0, 0], [10, 0, 0]);
          using e2 = line([10, 0, 0], [10, 10, 0]);
          using e3 = line([10, 10, 0], [0, 0, 0]);
          const r = wire([e1, e2, e3]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });
  });

  describe('construction ops leak nothing when inputs and result are disposed', () => {
    // extrude/revolve/loft/sweep were already clean (castResultShape); these lock
    // that together with the profile-builder fixes above. thread leaked 183/call
    // pre-fix (its ~60 tooth sections × 3 edges each, via makeWireFromMixed +
    // DisposalScope.register calling the no-op .delete() instead of Symbol.dispose).
    it('extrude leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using f = unwrap(
            polygon([
              [0, 0, 0],
              [10, 0, 0],
              [10, 10, 0],
              [0, 10, 0],
            ])
          );
          const r = extrude(f, [0, 0, 10]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('revolve leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using f = unwrap(
            polygon([
              [5, 0, 0],
              [10, 0, 0],
              [10, 0, 10],
              [5, 0, 10],
            ])
          );
          const r = revolve(f, { axis: [0, 0, 1], at: [0, 0, 0] });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('loft leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using f1 = unwrap(
            polygon([
              [0, 0, 0],
              [10, 0, 0],
              [10, 10, 0],
              [0, 10, 0],
            ])
          );
          using f2 = unwrap(
            polygon([
              [0, 0, 20],
              [10, 0, 20],
              [10, 10, 20],
              [0, 10, 20],
            ])
          );
          const w1 = getWires(f1)[0];
          const w2 = getWires(f2)[0];
          if (!w1 || !w2) throw new Error('polygon faces must have wires');
          const r = loft([w1, w2]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('loft leaks nothing when it refuses a start point on a corner', () => {
      expect(
        perIterationLeak(() => {
          using face = unwrap(
            polygon([
              [0, 0, 0],
              [10, 0, 0],
              [10, 10, 0],
            ])
          );
          const r = loft(getWires(face), { startPoint: [10, 10, 0] });
          if (isOk(r)) throw new Error('not refused');
        })
      ).toBe(0);
    });

    it('loftAll leaks nothing when it refuses a later entry', () => {
      expect(
        perIterationLeak(() => {
          using face = unwrap(
            polygon([
              [0, 0, 0],
              [10, 0, 0],
              [10, 10, 0],
            ])
          );
          const wires = getWires(face);
          const r = loftAll([
            { wires, startPoint: [5, 5, 10] },
            { wires, startPoint: [10, 10, 0] },
          ]);
          expect(unwrapErr(r).code).toBe('LOFT_ALL_FAILED');
        })
      ).toBe(0);
    });

    it('sweep leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using pf = unwrap(
            polygon([
              [-1, -1, 0],
              [1, -1, 0],
              [1, 1, 0],
              [-1, 1, 0],
            ])
          );
          const pw = getWires(pf)[0];
          if (!pw) throw new Error('polygon face must have a wire');
          const profile = unwrap(closedWire(pw));
          using e = line([0, 0, 0], [0, 0, 20]);
          using spine = unwrap(wire([e]));
          const r = sweep(profile, spine);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('thread leaks nothing (was 183 slots/call)', () => {
      expect(
        perIterationLeak(() => {
          const r = thread({ radius: 6, pitch: 2.5, height: 7.5 });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });
  });

  describe('hull / pattern / gear / canned-sketch ops leak nothing', () => {
    // buildSolidFromFaces (hull/convexHull) leaked each triangle face slot + the
    // pre-orientation intermediate; the pattern fns never disposed their fused
    // copies and the kernel leaked the pattern compound; gear + circle/ellipse
    // sketches leaked their profile wire/edge. All fixed.
    it('convexHull leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          const r = convexHull([
            [0, 0, 0],
            [10, 0, 0],
            [0, 10, 0],
            [0, 0, 10],
            [10, 10, 10],
          ]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('hull leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using a = box(5, 5, 5);
          using b = box(5, 5, 5);
          const r = hull([a, b]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('linearPattern leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(2, 2, 2);
          const r = linearPattern(b, [1, 0, 0], 3, 5);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('circularPattern leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(2, 2, 2);
          const r = circularPattern(b, [0, 0, 1], 4, 360, [10, 0, 0]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('makeExternalGear leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          const r = makeExternalGear({ teeth: 12, moduleSize: 2, thickness: 5 });
          if (isOk(r)) r.value.solid[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('makeExternalGear with a bore leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using _s = unwrap(
            makeExternalGear({ teeth: 12, moduleSize: 2, thickness: 5, bore: 6 })
          ).solid;
        })
      ).toBe(0);
    });

    it('makeInternalGear leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using _s = unwrap(makeInternalGear({ teeth: 30, moduleSize: 2, thickness: 5 })).solid;
        })
      ).toBe(0);
    });

    it('makePlanetaryGear leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          const gears = unwrap(makePlanetaryGear({ thickness: 5, sunBore: 6, planetBore: 5 }));
          disposeAll([gears.sun, gears.ring, ...gears.planets]);
        }, 3)
      ).toBe(0);
    });

    it('makeFace with a hole leaks nothing', () => {
      using outer = sketchCircle(10).wire;
      using hole = sketchCircle(4).wire;
      expect(
        perIterationLeak(() => {
          using _f = unwrap(makeFace(outer, [hole]));
        })
      ).toBe(0);
    });

    it('sketchCircle / sketchEllipse leak nothing', () => {
      expect(
        perIterationLeak(() => {
          const s = sketchCircle(5);
          s.wire[Symbol.dispose]();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          const s = sketchEllipse(5, 3);
          s.wire[Symbol.dispose]();
        })
      ).toBe(0);
    });
  });

  describe('positioned primitives + drill leak nothing', () => {
    // A positioned primitive rotates/translates the base solid; occt-wasm returns
    // a fresh slot per move and orphaned the pre-move id (a leak in every non-origin
    // cylinder/sphere/cone/torus). drill never disposed its tool cylinder.
    it('cylinder with at/axis leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using _c = cylinder(1, 10, { at: [5, 5, 0], axis: [0, 1, 0] });
        })
      ).toBe(0);
    });

    it('centered cylinder leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using _c = cylinder(1, 10, { centered: true });
        })
      ).toBe(0);
    });

    it('sphere / cone / ellipsoid with position leak nothing', () => {
      expect(
        perIterationLeak(() => {
          using _s = sphere(5, { at: [3, 0, 0] });
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using _c = cone(5, 2, 10, { at: [1, 1, 0], axis: [0, 1, 0] });
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using _e = ellipsoid(5, 3, 2, { at: [1, 0, 0] });
        })
      ).toBe(0);
    });

    it('box with at / centered leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using _b = box(10, 10, 10, { centered: true });
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using _b = box(10, 10, 10, { at: [5, 5, 5] });
        })
      ).toBe(0);
    });

    it('torus with position leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using _t = torus(10, 2, { at: [1, 0, 0], axis: [0, 1, 0] });
        })
      ).toBe(0);
    });

    it('drill leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          const r = drill(b, { at: [5, 5, 0], radius: 1, axis: [0, 0, 1] });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });
  });

  describe('section / roof shed their JS-side intermediates', () => {
    // section's cutting-plane face (4 edges + wire + face) and the planar
    // faces of roof are all disposed. The former +1/call residual was a downcast
    // artifact: occt-wasm <=3.6 duplicated a slot on the identity downcast in
    // castResultShape, orphaning the pre-downcast source. occt-wasm >=3.7 returns
    // the same slot on an identity downcast, so nothing is orphaned — 0/call.
    it('section leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10, { centered: true });
          const r = section(b, 'XY');
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('surfaceFromGrid leaks nothing (triangulatedSurface tri-faces)', () => {
      const heights = [
        [0, 1, 0],
        [1, 2, 1],
        [0, 1, 0],
      ];
      expect(
        perIterationLeak(() => {
          const r = surfaceFromGrid(heights, { width: 10, depth: 10 });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('a triangulated surface that cannot be oriented leaks nothing', () => {
      const raw = (
        getKernel() as unknown as {
          retainedKernelOwner: { getRawKernel: () => { fixFaceOrientations: () => number } };
        }
      ).retainedKernelOwner.getRawKernel();
      using _failing = vi.spyOn(raw, 'fixFaceOrientations').mockImplementation(() => {
        throw new Error('no orientation');
      });
      const points: V3[] = [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [1, 1, 1],
      ];
      expect(
        perIterationLeak(() => {
          expect(() => getKernel().triangulatedSurface(points, 2, 2)).toThrow('no orientation');
        })
      ).toBe(0);
    });

    it('roof leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using f = unwrap(
            polygon([
              [0, 0, 0],
              [10, 0, 0],
              [10, 10, 0],
              [0, 10, 0],
            ])
          );
          const w = getWires(f)[0];
          if (!w) throw new Error('polygon face must have a wire');
          // A cast rather than isPlanarWire, which builds a face: that would add arena work
          // to the measured iteration.
          const before = arenaCount() + getEdges(w).length;
          const r = roof(unwrap(closedWire(w)) as ClosedWire & PlanarWire);
          expect(arenaCount() - before).toBe(1);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it.each([
      ['sewAndSolidify throws', 'sewAndSolidify'],
      ['fixShape throws', 'fixShape'],
      ['isValid throws', 'isValid'],
      ['its faces do not close', 'sewAndSolidify'],
    ])(
      'roof leaks nothing when %s, and it returns an error because there is no closed solid',
      (fault, step) => {
        const sew = getKernel().sewAndSolidify.bind(getKernel());
        const failing = vi.spyOn(getKernel(), step as 'sewAndSolidify');
        failing.mockImplementation((faces, tolerance) => {
          if (fault.endsWith('throws')) throw new Error('no solid');
          return sew(faces.slice(1), tolerance);
        });
        try {
          expect(
            perIterationLeak(() => {
              using f = unwrap(
                polygon([
                  [0, 0, 0],
                  [10, 0, 0],
                  [10, 10, 0],
                  [0, 10, 0],
                ])
              );
              const w = getWires(f)[0];
              if (!w) throw new Error('polygon face must have a wire');
              const r = roof(unwrap(closedWire(w)) as ClosedWire & PlanarWire);
              expect(isErr(r)).toBe(true);
            })
          ).toBe(0);
        } finally {
          failing.mockRestore();
        }
      }
    );
  });

  describe('compound-op + sweep-variant + blueprint-sketch ops leak nothing', () => {
    // Follow-up sweep: pocket/boss leaked profile-wire + face + positioned + tool;
    // mirrorJoin leaked the mirrored half; complex/twistExtrude leaked their spine
    // (+ helix + makeSpineWire's edge); blueprint sketchOnPlane leaked every
    // per-curve edge (fixed sketchRoundedRectangle and the pocket/boss profiles).
    it('mirrorJoin leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 5, 5);
          const r = mirrorJoin(b, { normal: [1, 0, 0] });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('pocket / boss leak nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(20, 20, 10, { centered: true });
          const r = pocket(b, { profile: drawCircle(3), depth: 3 });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(20, 20, 10, { centered: true });
          const r = boss(b, { profile: drawCircle(3), height: 3 });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
      // A side face takes the rotated placement; a holed drawing takes the
      // compound-sketch face. Both release their sketch, face, and tool.
      expect(
        perIterationLeak(() => {
          using b = box(20, 20, 10, { centered: true });
          const profile = drawRectangle(6, 6).cut(drawCircle(1));
          const r = pocket(b, { profile, depth: 3, face: (f) => f.inDirection('X') });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('sketchHelix and its sweepSketch leak nothing', () => {
      expect(
        perIterationLeak(() => {
          sketchHelix(10, 20, 5).delete();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using _swept = sketchHelix(10, 20, 5).sweepSketch((plane, origin) =>
            sketchCircle(1, { plane, origin })
          );
        })
      ).toBe(0);
    });

    it('complexExtrude / twistExtrude leak nothing', () => {
      expect(
        perIterationLeak(() => {
          using f = unwrap(
            polygon([
              [-5, -5, 0],
              [5, -5, 0],
              [5, 5, 0],
              [-5, 5, 0],
            ])
          );
          const w = getWires(f)[0];
          if (!w) throw new Error('polygon face must have a wire');
          const cw = unwrap(closedWire(w));
          const r = complexExtrude(cw, [0, 0, 0], [0, 0, 10]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using f = unwrap(
            polygon([
              [-5, -5, 0],
              [5, -5, 0],
              [5, 5, 0],
              [-5, 5, 0],
            ])
          );
          const w = getWires(f)[0];
          if (!w) throw new Error('polygon face must have a wire');
          const cw = unwrap(closedWire(w));
          const r = twistExtrude(cw, 90, [0, 0, 0], [0, 0, 10]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('supportExtrude leaks nothing', () => {
      // A plane through the spine, so the support is honoured rather than dropped.
      using support = unwrap(
        polygon([
          [-20, 0, -20],
          [20, 0, -20],
          [20, 0, 20],
          [-20, 0, 20],
        ])
      );
      expect(
        perIterationLeak(() => {
          using f = unwrap(
            polygon([
              [-2, -2, 0],
              [2, -2, 0],
              [2, 2, 0],
              [-2, 2, 0],
            ])
          );
          const w = getWires(f)[0];
          if (!w) throw new Error('polygon face must have a wire');
          const cw = unwrap(closedWire(w));
          unwrap(supportExtrude(cw, [0, 0, 0], [0, 0, 10], support.wrapped))[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('cloning a sketch with a base face leaks nothing', () => {
      using solid = box(10, 10, 10);
      const [face] = getFaces(solid);
      if (!face) throw new Error('box must have faces');
      const sketch = drawRectangle(4, 4).sketchOnFace(face, 'original') as Sketch;
      expect(sketch.baseFace).toBeTruthy();
      expect(
        perIterationLeak(() => {
          sketch.clone().delete();
        })
      ).toBe(0);
      sketch.delete();
    });

    it('the face of a sketch on a curved face leaks nothing', () => {
      using rod = cylinder(5, 20);
      const side = getFaces(rod).find((f) => faceGeomType(f) === 'CYLINDRE');
      if (!side) throw new Error('cylinder must have a side');
      using circle = drawCircle(2);
      const sketch = circle.sketchOnFace(side, 'original') as Sketch;
      expect(
        perIterationLeak(() => {
          sketch.face()[Symbol.dispose]();
        })
      ).toBe(0);
      sketch.delete();
    });

    it('sketchRoundedRectangle (blueprint sketchOnPlane) leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          const s = sketchRoundedRectangle(10, 8, 2);
          s.wire[Symbol.dispose]();
        })
      ).toBe(0);
    });
  });

  describe('projection + assembly ops leak nothing', () => {
    // makeProjectedEdges leaked its 6 HLR result compounds (returned edges were
    // borrowed from them); it now manages them and returns independent clones.
    // drawProjection additionally leaked the edges + edgesToDrawing's plane wire.
    // solveAssembly is pure transform math and allocates no shapes.
    it('makeProjectedEdges leaks nothing (with and without hidden lines)', () => {
      const cam = unwrap(createCamera([0, 0, 100], [0, 0, 1]));
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10, { centered: true });
          const { visible, hidden } = makeProjectedEdges(b, cam, true);
          for (const e of visible) e[Symbol.dispose]();
          for (const e of hidden) e[Symbol.dispose]();
        })
      ).toBe(0);
      // withHiddenLines=false must still dispose the (always-allocated) hidden
      // result compounds — the `hidden` array is empty and needs no disposal.
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10, { centered: true });
          const { visible } = makeProjectedEdges(b, cam, false);
          for (const e of visible) e[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('drawProjection leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10, { centered: true });
          drawProjection(b, 'front');
        })
      ).toBe(0);
    });

    it('STEP export in another unit releases its scaled copies', () => {
      // A model unit other than millimeters exports a scaled copy of every
      // shape (and a compound for several), all released after writing.
      expect(
        perIterationLeak(() => {
          using a = box(10, 10, 10);
          using b = box(10, 10, 10, { at: [25, 5, 5] });
          const units = { unit: 'inch', modelUnit: 'cm' } as const;
          unwrap(exportSTEPConfigured([{ shape: a }], units));
          unwrap(exportSTEPConfigured([{ shape: a }, { shape: b }], units));
          unwrap(exportSTEPConfigured([{ shape: a, name: 'a' }, { shape: b }], units));
          unwrap(exportAssemblySTEP([{ shape: a, name: 'a' }], { unit: 'INCH' }));
          unwrap(exportAssemblySTEP([{ shape: a, name: 'a' }], { unit: 'MM' }));
        })
      ).toBe(0);
    });

    it('STEP export of parts sharing geometry releases the copies it writes', () => {
      expect(
        perIterationLeak(() => {
          using a = box(10, 10, 10);
          using moved = locate(a, { type: 'translate', v: [20, 0, 0] });
          const parts = [
            { shape: a, name: 'a' },
            { shape: moved, name: 'moved' },
            { shape: a, name: 'again' },
          ];
          unwrap(exportAssemblySTEP(parts));
          unwrap(exportAssemblySTEP(parts, { unit: 'MM', modelUnit: 'CM' }));
          unwrap(exportSTEPConfigured(parts));
        })
      ).toBe(0);
    });

    it('solveAssembly leaks nothing', () => {
      using b1 = box(10, 10, 10);
      using b2 = box(6, 6, 6);
      const topByZ = (fs: Face[], top: boolean) =>
        fs.reduce((best, f) =>
          (top ? faceCenter(f)[2] > faceCenter(best)[2] : faceCenter(f)[2] < faceCenter(best)[2])
            ? f
            : best
        );
      const f1 = getFaces(b1);
      const f2 = getFaces(b2);
      const topB1 = topByZ(f1, true);
      const botB2 = topByZ(f2, false);
      let asm = createAssemblyNode('root');
      asm = addChild(asm, createAssemblyNode('base', { shape: b1 }));
      asm = addChild(asm, createAssemblyNode('top', { shape: b2 }));
      asm = addMate(asm, { type: 'fixed', entity: { node: 'base' } });
      asm = addMate(asm, {
        type: 'coincident',
        entityA: { node: 'base', face: topB1 },
        entityB: { node: 'top', face: botB2 },
      });
      expect(perIterationLeak(() => void solveAssembly(asm))).toBe(0);
      for (const f of f1) f[Symbol.dispose]();
      for (const f of f2) f[Symbol.dispose]();
    });
  });

  describe('boolean variants leak nothing', () => {
    // fuseAll + drill are covered above. cutAll (batch cut) routes through
    // castToShape3D, which disposes the downcast source on both paths — clean.
    // rectangularPattern leaked its translated copies (3/call for a 2x2 grid),
    // handed to the immutable fuseAll but never disposed — now released.
    it('cutAll leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using base = box(20, 20, 20);
          using i1 = box(3, 3, 30);
          using t1 = translate(i1, [5, 5, 0]);
          using i2 = box(3, 3, 30);
          using t2 = translate(i2, [12, 12, 0]);
          const r = cutAll(base, [t1, t2]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('rectangularPattern leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(2, 2, 2);
          const r = rectangularPattern(b, {
            xDir: [1, 0, 0],
            xCount: 2,
            xSpacing: 5,
            yDir: [0, 1, 0],
            yCount: 2,
            ySpacing: 5,
          });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('fuseAll pairwise strategy disposes intermediate solids (regression)', () => {
      // Divide-and-conquer over 4 inputs produces two owned intermediate solids
      // (fuse(b0,b1) and fuse(b2,b3)) that the combine step consumes; the pairwise
      // helper previously returned the combined result without disposing those
      // operands, leaking ~N-2 arena slots per call. Only the caller-owned leaf
      // inputs must survive — the guard here is that they, and the result, are
      // disposed so any residual growth is a genuine intermediate leak.
      expect(
        perIterationLeak(() => {
          using b0 = box(10, 10, 10);
          using s1 = box(10, 10, 10);
          using b1 = translate(s1, [10, 0, 0]);
          using s2 = box(10, 10, 10);
          using b2 = translate(s2, [20, 0, 0]);
          using s3 = box(10, 10, 10);
          using b3 = translate(s3, [30, 0, 0]);
          const r = fuseAll([b0, b1, b2, b3], { strategy: 'pairwise' });
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('fuseAll of one shape and a single-placement fused materialize leak nothing', () => {
      // fuseAll of one shape returns its own copy, so the input and the result are
      // each disposed once; materialize releases the placed copy it fused.
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _r = unwrap(fuseAll([b]));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          setShapeOrigin(b, 1); // metadata makes the copy re-key it onto its faces
          using _r = unwrap(fuseAll([b]));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using inst = instance(box(10, 10, 10), [[5, 0, 0]]);
          using _r = unwrap(materialize(inst, { fuse: true }));
        })
      ).toBe(0);
    });

    it('cutAll with no tools leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _r = unwrap(cutAll(b, []));
        })
      ).toBe(0);
    });

    it('split with no tools and booleanPipeline leak nothing', () => {
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _r = unwrap(split(b, []));
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          using b = box(10, 10, 10);
          using _r = unwrap(booleanPipeline(b, []));
        })
      ).toBe(0);
      // occt-wasm has no native pipeline, so these steps run one boolean at a
      // time, each replacing the previous intermediate.
      expect(
        perIterationLeak(() => {
          using base = box(20, 20, 20);
          using a0 = box(10, 10, 10);
          using add = translate(a0, [15, 0, 0]);
          using hole = cylinder(3, 40);
          using c0 = box(5, 5, 5);
          using corner = translate(c0, [-2, -2, -2]);
          using _r = unwrap(
            booleanPipeline(base, [
              { op: 'fuse', tool: add },
              { op: 'cut', tool: hole },
              { op: 'cut', tool: corner },
            ])
          );
        })
      ).toBe(0);
    });

    describe('bisect and pairwise batch booleans release what they make', () => {
      interface AbortPlan {
        /** The op call (batch or pairwise, counted together) that aborts the run. */
        at: number;
        controller: AbortController;
      }

      // Batches above `limit` inputs throw, forcing bisection. With `abort`, the
      // `at`-th op call aborts the signal and throws, as a cancelled run would.
      function bisectOps(limit: number, pairFails = false, abort?: AbortPlan): BisectKernelOps {
        let calls = 0;
        function step<T>(run: () => T): T {
          calls++;
          if (abort && calls === abort.at) {
            abort.controller.abort(new Error('stop'));
            throw new Error('aborted mid-run');
          }
          return run();
        }
        function pair<T>(run: () => T): T {
          return step(() => {
            if (pairFails) throw new Error('pairwise fails');
            return run();
          });
        }
        // Overloads match the overloaded ops; `unsafe` only selects the Shape3D
        // overload and has no runtime effect.
        function stubCut(
          a: ValidSolid,
          b: ValidSolid,
          options?: BooleanOptions
        ): Result<ValidSolid>;
        function stubCut(
          a: Shape3D,
          b: Shape3D,
          options: BooleanOptions & { unsafe: true }
        ): Result<Shape3D>;
        function stubCut(a: Shape3D, b: Shape3D, options?: BooleanOptions): Result<Shape3D> {
          return pair(() => cut(a, b, { ...options, unsafe: true }));
        }
        function stubFuse(
          a: ValidSolid,
          b: ValidSolid,
          options?: BooleanOptions
        ): Result<ValidSolid>;
        function stubFuse(
          a: Shape3D,
          b: Shape3D,
          options: BooleanOptions & { unsafe: true }
        ): Result<Shape3D>;
        function stubFuse(a: Shape3D, b: Shape3D, options?: BooleanOptions): Result<Shape3D> {
          return pair(() => fuse(a, b, { ...options, unsafe: true }));
        }
        function stubCutAll(
          base: ValidSolid,
          tools: ValidSolid[],
          options?: BooleanOptions
        ): Result<ValidSolid>;
        function stubCutAll(
          base: Shape3D,
          tools: Shape3D[],
          options: BooleanOptions & { unsafe: true }
        ): Result<Shape3D>;
        function stubCutAll(
          base: Shape3D,
          tools: Shape3D[],
          options?: BooleanOptions
        ): Result<Shape3D> {
          return step(() => {
            if (tools.length > limit) throw new Error('batch fails');
            return cutAll(base, tools, { ...options, unsafe: true });
          });
        }
        function stubFuseAll(shapes: ValidSolid[], options?: BooleanOptions): Result<ValidSolid>;
        function stubFuseAll(
          shapes: Shape3D[],
          options: BooleanOptions & { unsafe: true }
        ): Result<Shape3D>;
        function stubFuseAll(shapes: Shape3D[], options?: BooleanOptions): Result<Shape3D> {
          return step(() => {
            if (shapes.length > limit) throw new Error('batch fails');
            return fuseAll(shapes, { ...options, unsafe: true });
          });
        }
        return { cut: stubCut, fuse: stubFuse, cutAll: stubCutAll, fuseAll: stubFuseAll };
      }

      /** `count` boxes in a row, each touching the next. */
      function row(count: number): Shape3D[] {
        const out: Shape3D[] = [];
        for (let i = 0; i < count; i++) {
          using cell = box(10, 10, 10);
          out.push(translate(cell, [10 * i, 0, 0]));
        }
        return out;
      }

      /** `count` slabs that each cut through a 100-long bar. */
      function slabs(count: number): Shape3D[] {
        const out: Shape3D[] = [];
        for (let i = 0; i < count; i++) {
          using slab = box(2, 20, 20);
          out.push(translate(slab, [10 * i + 5, -5, -5]));
        }
        return out;
      }

      function fuseLeak(ops: () => BisectKernelOps, count: number): number {
        return perIterationLeak(() => {
          const shapes = row(count);
          try {
            const r = fuseAllBisectWith(ops(), shapes);
            if (isOk(r)) unwrap(r).shape[Symbol.dispose]();
          } finally {
            disposeAll(shapes);
          }
        });
      }

      function cutLeak(ops: () => BisectKernelOps, count: number): number {
        return perIterationLeak(() => {
          using bar = box(100, 10, 10);
          const tools = slabs(count);
          try {
            const r = cutAllBisectWith(ops(), bar, tools);
            if (isOk(r)) unwrap(r).shape[Symbol.dispose]();
          } finally {
            disposeAll(tools);
          }
        });
      }

      it.each([
        ['two batched halves merged pairwise', () => bisectOps(2), 4],
        ['single leaves merged up two levels', () => bisectOps(0), 4],
        ['a batched right half dropped when the merge fails', () => bisectOps(2, true), 4],
        ['the kept left input copied when the merge fails', () => bisectOps(0, true), 2],
        ['one shape copied', () => bisectOps(0), 1],
      ] as [string, () => BisectKernelOps, number][])('fuseAllBisect: %s', (_name, ops, count) => {
        expect(fuseLeak(ops, count)).toBe(0);
      });

      it.each([
        ['two batched halves cut in turn', () => bisectOps(2), 4],
        ['four single tools cut in turn', () => bisectOps(0), 4],
        ['every tool failing, so the base is copied', () => bisectOps(0, true), 2],
        ['no tools, so the base is copied', () => bisectOps(0), 0],
      ] as [string, () => BisectKernelOps, number][])('cutAllBisect: %s', (_name, ops, count) => {
        expect(cutLeak(ops, count)).toBe(0);
      });

      // An abort after one half is made must release that half on the way out.
      function abortedFuseLeak(limit: number, at: number, count: number): number {
        return perIterationLeak(() => {
          const shapes = row(count);
          try {
            const controller = new AbortController();
            const ops = bisectOps(limit, false, { at, controller });
            expect(() => fuseAllBisectWith(ops, shapes, { signal: controller.signal })).toThrow(
              'stop'
            );
          } finally {
            disposeAll(shapes);
          }
        });
      }

      function abortedCutLeak(limit: number, at: number, count: number): number {
        return perIterationLeak(() => {
          using bar = box(100, 10, 10);
          const tools = slabs(count);
          try {
            const controller = new AbortController();
            const ops = bisectOps(limit, false, { at, controller });
            expect(() => cutAllBisectWith(ops, bar, tools, { signal: controller.signal })).toThrow(
              'stop'
            );
          } finally {
            disposeAll(tools);
          }
        });
      }

      it('fuseAllBisect releases a made half when aborted while fusing the other', () => {
        // Calls: the 4-shape batch fails, the left pair's batch succeeds, the
        // right pair's batch aborts.
        expect(abortedFuseLeak(2, 3, 4)).toBe(0);
      });

      it('fuseAllBisect throws and releases both halves when aborted during the merge', () => {
        // Calls: the 4-shape batch fails, both pair batches succeed, the merge aborts.
        expect(abortedFuseLeak(2, 4, 4)).toBe(0);
      });

      it('cutAllBisect releases its running result when aborted', () => {
        // Batch path: the 4-tool batch fails, the first 2-tool batch cuts, the
        // second aborts.
        expect(abortedCutLeak(2, 3, 4)).toBe(0);
        // Singleton path: the 2-tool batch fails, the first single cut succeeds,
        // the second aborts.
        expect(abortedCutLeak(0, 3, 2)).toBe(0);
      });

      it('fuseAll pairwise releases made halves when aborted mid-run', () => {
        // A kernel that aborts the run after its `abortAfter`-th fuse call.
        const state = { calls: 0, abortAfter: 0, controller: new AbortController() };
        const base = getKernel();
        registerKernel(
          'arena-abort-after-fuse',
          new Proxy(base, {
            get(target, prop) {
              const value: unknown = Reflect.get(target, prop, target);
              if (typeof value !== 'function') return value;
              if (prop !== 'fuse' && prop !== 'fuseWithHistory') return value.bind(target);
              return (...args: unknown[]): unknown => {
                const out: unknown = value.apply(target, args);
                state.calls++;
                if (state.calls === state.abortAfter) state.controller.abort(new Error('stop'));
                return out;
              };
            },
          })
        );
        // 4 inputs: abortAfter 1 stops after the left pair is fused, abortAfter 2
        // after both pairs, before the combine.
        for (const abortAfter of [1, 2]) {
          expect(
            perIterationLeak(() => {
              const shapes = row(4);
              try {
                state.calls = 0;
                state.abortAfter = abortAfter;
                state.controller = new AbortController();
                const { signal } = state.controller;
                expect(() =>
                  withKernel('arena-abort-after-fuse', () =>
                    fuseAll(shapes, { strategy: 'pairwise', signal, unsafe: true })
                  )
                ).toThrow('stop');
              } finally {
                disposeAll(shapes);
              }
            })
          ).toBe(0);
        }
      });
    });
  });

  describe('sweep / loft variants leak nothing', () => {
    // guidedSweep + loftAll were already clean (castResultShape; loftAll disposes
    // its makeVertex temporaries via kernel.dispose). multiSectionSweep leaked its
    // per-section positionOnCurve + downcast wires (4/call for 2 sections) — now
    // released once loftAdvanced has consumed them.
    const squareWire = (z: number, r: number) => {
      const f = unwrap(
        polygon([
          [-r, -r, z],
          [r, -r, z],
          [r, r, z],
          [-r, r, z],
        ])
      );
      const w = getWires(f)[0];
      if (!w) throw new Error('polygon face must have a wire');
      return { face: f, wire: w };
    };

    it('guidedSweep leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using pf = squareWire(0, 1).face;
          const pw = getWires(pf)[0];
          if (!pw) throw new Error('no wire');
          const profile = unwrap(closedWire(pw));
          using se = line([0, 0, 0], [0, 0, 20]);
          using spine = unwrap(wire([se]));
          using ge = line([3, 0, 0], [3, 0, 20]);
          using guide = unwrap(wire([ge]));
          const r = guidedSweep(profile, spine, [guide]);
          if (isOk(r)) unwrap(r)[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('loftAll leaks nothing (with start/end points)', () => {
      expect(
        perIterationLeak(() => {
          using f1 = squareWire(0, 5).face;
          using f2 = squareWire(20, 5).face;
          const w1 = getWires(f1)[0];
          const w2 = getWires(f2)[0];
          if (!w1 || !w2) throw new Error('no wires');
          const r = loftAll([
            { wires: [w1, w2], ruled: true, startPoint: [0, 0, -5], endPoint: [0, 0, 25] },
          ]);
          if (isOk(r)) for (const s of unwrap(r)) s[Symbol.dispose]();
        })
      ).toBe(0);
    });

    it('multiSectionSweep leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          using f1 = squareWire(0, 2).face;
          using f2 = squareWire(0, 3).face;
          const w1 = getWires(f1)[0];
          const w2 = getWires(f2)[0];
          if (!w1 || !w2) throw new Error('no wires');
          using se = line([0, 0, 0], [0, 0, 20]);
          using spine = unwrap(wire([se]));
          const r = multiSectionSweep(
            [
              { wire: w1, location: 0 },
              { wire: w2, location: 1 },
            ],
            spine
          );
          if (isOk(r)) {
            const v = unwrap(r);
            if (Array.isArray(v)) v.forEach((s) => s[Symbol.dispose]());
            else v[Symbol.dispose]();
          }
        })
      ).toBe(0);
    });
  });

  describe('sketch facade extrude/revolve/loft leak nothing', () => {
    // The facade consumes the sketch via Sketch.delete() — a no-op on occt-wasm —
    // and sketchExtrude/sketchRevolve/compoundSketchFace never disposed their
    // intermediate faces. Fixed: Sketch.delete() routes through Symbol.dispose and
    // the faces are disposed after extrude/revolve.
    it('Sketch.extrude leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          const s = sketchRectangle(10, 20).extrude(5);
          const ok = isShape3D(s);
          s[Symbol.dispose]();
          if (!ok) throw new Error('not 3d');
        })
      ).toBe(0);
    });

    it.each([
      ['Sketch', () => drawRectangle(10, 20)],
      ['CompoundSketch', () => drawRectangle(10, 20).cut(drawRectangle(2, 2))],
    ])('a refused %s.extrude or .revolve releases its face', (_, draw) => {
      const sketch = draw().sketchOnPlane('XY');
      const zero = { extrusionDirection: [0, 0, 0] as [number, number, number] };
      withoutKernel(['revolveVec'], () => {
        const refused = () => {
          expect(() => sketch.extrude(5, zero)).toThrow('EXTRUDE_ZERO_VECTOR');
          expect(() => sketch.revolve([NaN, 0, 0])).toThrow('REVOLVE_INVALID_AXIS');
        };
        expect(perIterationLeak(refused)).toBe(0);
      });
    });

    it('Sketch.revolve leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          const s = new Sketcher('XZ')
            .movePointerTo([5, 0])
            .hLine(5)
            .vLine(5)
            .hLine(-5)
            .close()
            .revolve([0, 0, 1]);
          const ok = isShape3D(s);
          s[Symbol.dispose]();
          if (!ok) throw new Error('not 3d');
        })
      ).toBe(0);
    });

    it('a revolution or a refusal of an open half section leaks nothing', () => {
      const open = () => new Sketcher('XZ').hLine(5).vLine(5).hLine(-5).done();
      const groove = () => sketchCircle(1, { plane: 'XZ', origin: [2.5, 0, 2.5] });
      expect(
        perIterationLeak(() => {
          open().revolve()[Symbol.dispose]();
          const holed = new CompoundSketch([open(), groove()]);
          holed.revolve()[Symbol.dispose]();
          holed.delete();
        })
      ).toBe(0);
      const sketch = open();
      expect(
        perIterationLeak(() => {
          expect(() => sketch.revolve([1, 0, 0])).toThrow('WIRE_NOT_CLOSED');
        })
      ).toBe(0);
      sketch.delete();
    });

    it('Sketch.loftWith leaks nothing', () => {
      expect(
        perIterationLeak(() => {
          const a = sketchRectangle(10, 10);
          const b = sketchRectangle(6, 6, { plane: 'XY', origin: [0, 0, 20] });
          const s = a.loftWith(b);
          const ok = isShape3D(s);
          s[Symbol.dispose]();
          if (!ok) throw new Error('not 3d');
        })
      ).toBe(0);
    });

    it('CompoundSketch.extrude / revolve leak nothing', () => {
      expect(
        perIterationLeak(() => {
          const cs = new CompoundSketch([sketchRectangle(20, 20), sketchRectangle(8, 8)]);
          const s = cs.extrude(5);
          const ok = isShape3D(s);
          s[Symbol.dispose]();
          for (const sub of cs.sketches) sub.wire[Symbol.dispose]();
          if (!ok) throw new Error('not 3d');
        })
      ).toBe(0);
    });

    it('sketchExtrude, sketchRevolve, and the fluent extrude consume a holed sketch', () => {
      const holed = () =>
        drawRectangle(10, 20).translate(20, 0).cut(drawCircle(3).translate(20, 0));
      expect(
        perIterationLeak(() => {
          const s = sketchExtrude(holed().sketchOnPlane('XY'), 5);
          const ok = isShape3D(s);
          s[Symbol.dispose]();
          if (!ok) throw new Error('not 3d');
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          const s = sketchRevolve(holed().sketchOnPlane('XZ'), [0, 0, 1]);
          const ok = isShape3D(s);
          s[Symbol.dispose]();
          if (!ok) throw new Error('not 3d');
        })
      ).toBe(0);
      expect(
        perIterationLeak(() => {
          const s = holed().sketchOnPlane('XY').extrude(5);
          const ok = isShape3D(s);
          s[Symbol.dispose]();
          if (!ok) throw new Error('not 3d');
        })
      ).toBe(0);
    });

    it('CompoundSketch.loftWith leaks nothing (makeSolid + weldShapes)', () => {
      const mk = (z: number) =>
        new CompoundSketch([
          sketchRectangle(20, 20, { plane: 'XY', origin: [0, 0, z] }),
          sketchRectangle(8, 8, { plane: 'XY', origin: [0, 0, z] }),
        ]);
      expect(
        perIterationLeak(() => {
          const cs1 = mk(0);
          const cs2 = mk(20);
          const s = cs1.loftWith(cs2);
          const ok = isShape3D(s);
          s[Symbol.dispose]();
          for (const sub of cs1.sketches) sub.wire[Symbol.dispose]();
          for (const sub of cs2.sketches) sub.wire[Symbol.dispose]();
          if (!ok) throw new Error('not 3d');
        })
      ).toBe(0);
    });

    it.each([
      ['an open box', () => box(4, 4, 4), 5],
      ['a ball', () => sphere(4), 1],
    ])('solid() leaks nothing when it refuses the faces of %s', (_, make, count) => {
      expect(
        perIterationLeak(() => {
          using part = make();
          if (isOk(solid(getFaces(part).slice(0, count)))) throw new Error('not refused');
        })
      ).toBe(0);
    });

    it('solid() leaks nothing when the validity check throws', () => {
      const spy = vi.spyOn(getKernel(), 'isValid').mockImplementation(() => {
        throw new Error('no answer');
      });
      try {
        expect(
          perIterationLeak(() => {
            using part = box(4, 4, 4);
            expect(unwrapErr(solid(getFaces(part))).code).toBe('SOLID_BUILD_FAILED');
          })
        ).toBe(0);
        expect(spy).toHaveBeenCalled();
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe('sketchText is leak-free; CompoundSketch.wires is a disposable resource', () => {
    // sketchText itself allocates no leaking slots — earlier "hole-glyph residual"
    // reports were a probe artifact from reading the side-effecting `.wires` getter
    // (which allocates a fresh compound via makeCompound) without disposing it.
    // A hole glyph ('O') returns a CompoundSketch; dispose its per-contour wires.
    const disposeContourWires = (s: { sketches: unknown[] }): void => {
      const d = (v: unknown): void => {
        const disp = (v as { [Symbol.dispose]?: () => void })[Symbol.dispose];
        if (typeof disp === 'function') disp.call(v);
      };
      for (const item of s.sketches) {
        const sub = (item as { sketches?: { wire?: unknown }[] }).sketches ?? [
          item as { wire?: unknown },
        ];
        for (const one of sub) d(one.wire);
      }
    };

    it('sketchText hole glyph leaks nothing when disposed', (ctx) => {
      if (!fontLoaded) return ctx.skip();
      expect(
        perIterationLeak(() => {
          const s = sketchText('O', { fontFamily: 'arena-test', fontSize: 16 });
          disposeContourWires(s);
        })
      ).toBe(0);
    });

    it('CompoundSketch.wires compound is disposable to baseline', (ctx) => {
      if (!fontLoaded) return ctx.skip();
      expect(
        perIterationLeak(() => {
          const s = sketchText('O', { fontFamily: 'arena-test', fontSize: 16 }) as unknown as {
            sketches: {
              wires?: { [Symbol.dispose](): void };
              sketches?: { wire?: { [Symbol.dispose](): void } }[];
            }[];
          };
          for (const item of s.sketches) {
            // reading `.wires` allocates a fresh compound — the caller owns it
            item.wires?.[Symbol.dispose]();
            for (const one of item.sketches ?? []) one.wire?.[Symbol.dispose]();
          }
        })
      ).toBe(0);
    });

    it('Sketches.wires() leaks only its own (disposable) compound', (ctx) => {
      if (!fontLoaded) return ctx.skip();
      // Regression: wires() previously read each CompoundSketch's allocating
      // `.wires` getter and dropped those intermediate compounds — leaking one per
      // hole glyph even when the caller disposed the result. It now flattens to
      // borrowed sub-wires, so disposing the returned compound returns to baseline.
      expect(
        perIterationLeak(() => {
          const s = sketchText('O', { fontFamily: 'arena-test', fontSize: 16 });
          using _combined = s.wires();
          // dispose the sketch's own contour wires too; only wires()'s unreachable
          // intermediate (the old bug) could survive this — the new code has none.
          disposeContourWires(s);
        })
      ).toBe(0);
    });
  });

  describe('disposal is real, not a no-op', () => {
    it('DisposalScope.register frees a registered shape via kernel.dispose', () => {
      // register() historically called the no-op .delete(); a shape registered
      // for scope cleanup leaked on occt-wasm. It now routes through Symbol.dispose.
      const before = arenaCount();
      {
        using scope = new DisposalScope();
        scope.register(box(10, 10, 10));
        expect(arenaCount()).toBeGreaterThan(before);
      }
      expect(arenaCount()).toBe(before);
    });

    it('creating then disposing a box returns the arena to baseline', () => {
      const before = arenaCount();
      const b = box(10, 10, 10);
      expect(arenaCount()).toBeGreaterThan(before);
      b[Symbol.dispose]();
      expect(arenaCount()).toBe(before);
    });
  });

  describe('clone is independent of its source (PR-1 + PR-2 integration)', () => {
    it('disposing a clone does not free the original', () => {
      using original = box(10, 10, 10);
      const cloned = unwrap(clone(original));
      cloned[Symbol.dispose]();
      // Source must survive the clone's disposal — before the copyShape fix the
      // clone aliased the source's arena slot, so this freed the original.
      expect(unwrap(measureVolume(original))).toBeCloseTo(1000, 0);
    });
  });
});

describe.skipIf(!isOcctWasm)('occt-wasm arena checkpoint / releaseSince bulk-free', () => {
  it('restoreCheckpoint frees every slot allocated since the mark in one call', () => {
    const kernel = getKernel();
    const baseline = arenaCount();
    const cp = kernel.checkpoint();
    expect(cp).toBeGreaterThanOrEqual(0);
    // Allocate a batch of intermediates, disposing none of them.
    for (let i = 0; i < 15; i++) box(1 + i, 1, 1);
    expect(arenaCount()).toBeGreaterThan(baseline);
    // A single releaseSince reclaims the whole batch.
    kernel.restoreCheckpoint(cp);
    expect(arenaCount()).toBe(baseline);
  });

  it('checkpointCount tracks open marks; discardCheckpoint keeps the handles', () => {
    const kernel = getKernel();
    const before = kernel.checkpointCount();
    const cp = kernel.checkpoint();
    expect(kernel.checkpointCount()).toBe(before + 1);
    using b = box(10, 10, 10);
    const held = arenaCount();
    kernel.discardCheckpoint(cp);
    expect(kernel.checkpointCount()).toBe(before);
    // Discard reclaims nothing — the shape stays live and meshable.
    expect(arenaCount()).toBe(held);
    expect(getFaces(b).length).toBe(6);
  });

  it('nested checkpoints restore independently (LIFO)', () => {
    const kernel = getKernel();
    const before = kernel.checkpointCount();
    const baseline = arenaCount();
    const outer = kernel.checkpoint();
    box(2, 2, 2);
    const inner = kernel.checkpoint();
    box(3, 3, 3);
    kernel.restoreCheckpoint(inner); // frees only the inner box
    expect(arenaCount()).toBeGreaterThan(baseline);
    expect(kernel.checkpointCount()).toBe(before + 1);
    kernel.restoreCheckpoint(outer); // frees the outer box too
    expect(arenaCount()).toBe(baseline);
    expect(kernel.checkpointCount()).toBe(before);
  });

  it('restoreCheckpoint rejects a stale/unknown mark instead of erasing live handles', () => {
    const kernel = getKernel();
    const cp = kernel.checkpoint();
    kernel.restoreCheckpoint(cp); // cp is now closed
    // Restoring it again — or any fabricated mark — must throw, not silently
    // releaseSince over unrelated live arena handles.
    expect(() => {
      kernel.restoreCheckpoint(cp);
    }).toThrow();
    expect(() => {
      kernel.restoreCheckpoint(-1);
    }).toThrow();
  });
});
