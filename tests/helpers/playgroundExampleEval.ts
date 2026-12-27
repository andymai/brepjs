/**
 * Headless evaluator for playground example source.
 *
 * Playground examples are self-contained ES modules: they import from
 * 'brepjs/quick' (and optionally `color` from 'brepjs/playground') and end in
 * `export default <shape | shape[]>`. The browser worker runs them by
 * rewriting the bare specifiers to a live module and importing a Blob URL.
 * Node can't do that, so here we strip the TypeScript, rewrite the imports to
 * injected bindings, turn `export default` into `return`, and execute the body
 * — then mesh whatever it produced against the real OCCT kernel.
 *
 * Execution uses the Function-constructor-via-prototype pattern established by
 * scripts/extract-doc-tests.ts: example source is the same sandboxed-snippet
 * trust level as the doc-snippet harness, run only in tests, never in
 * production. This is the single validation path shared by the permanent
 * regression tests (tests/playgroundExamples*.test.ts) and the
 * scad-to-playground workflow's validate stage, so "passes here" means
 * "renders in the playground".
 */
import { transform } from 'sucrase';
import * as brepjs from '@/index.js';
import * as sheetmetal from 'brepjs-sheetmetal';
import * as documentBim from 'brepjs-bim';
import * as authoringBim from 'brepjs-bim/authoring';
import * as ifcBim from 'brepjs-bim/ifc';
import * as familiesBim from 'brepjs-bim/families';
import * as idsBim from 'brepjs-bim/ids';
import * as bcfBim from 'brepjs-bim/bcf';
import * as cobieBim from 'brepjs-bim/cobie';
import * as families from 'brepjs-families';

// An AsyncFunction so example bodies can use top-level await — e.g. a BIM
// example that does `await toIfc(...)` before its default export. The worker
// runs examples via `await import(blobUrl)`, which supports the same.
const AsyncBodyFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => Promise<unknown>;

const PLAYGROUND_COLOR_TAG = '__brepjsPlaygroundColor';
const PLAYGROUND_PRESENT_TAG = '__brepjsPlaygroundPresent';

interface ColoredShape {
  [PLAYGROUND_COLOR_TAG]: string;
  shape: unknown;
}

interface PresentWrapper {
  [PLAYGROUND_PRESENT_TAG]: Record<string, unknown>;
  shape: unknown;
}

function isColoredShape(v: unknown): v is ColoredShape {
  return typeof v === 'object' && v !== null && PLAYGROUND_COLOR_TAG in v;
}

function isPresentWrapper(v: unknown): v is PresentWrapper {
  return typeof v === 'object' && v !== null && PLAYGROUND_PRESENT_TAG in v;
}

// Playground-local helpers (not part of published brepjs), mirroring the worker's
// shim: `color` tags a shape with a CSS color; `present` attaches downloadable
// artifacts (dxf/ifc). Both are stripped back to the shape before meshing.
const playgroundModule = {
  color: (shape: unknown, value: unknown): ColoredShape => ({
    [PLAYGROUND_COLOR_TAG]: String(value),
    shape,
  }),
  present: (shape: unknown, artifacts: unknown): PresentWrapper => ({
    [PLAYGROUND_PRESENT_TAG]: (artifacts ?? {}) as Record<string, unknown>,
    shape,
  }),
};

/**
 * Rewrite an example's ESM source into a function body that returns its
 * default export. Import specifiers are bound to the injected namespaces.
 */
function transpileExample(code: string): string {
  const js = transform(code, {
    transforms: ['typescript'],
    disableESTransforms: true,
  }).code;

  return js
    .replace(/import\s+\{([^}]*)\}\s+from\s+(['"])brepjs\/playground\2;?/g, 'const {$1} = __pg;')
    .replace(
      /import\s+\{([^}]*)\}\s+from\s+(['"])brepjs-sheetmetal\2;?/g,
      'const {$1} = __sheetmetal;'
    )
    .replace(
      /import\s+\{([^}]*)\}\s+from\s+(['"])(brepjs-bim(?:\/\w+)?)\2;?/g,
      'const {$1} = __bim["$3"];'
    )
    .replace(/import\s+\{([^}]*)\}\s+from\s+(['"])brepjs-families\2;?/g, 'const {$1} = __families;')
    .replace(
      /import\s+\{([^}]*)\}\s+from\s+(['"])brepjs(?:\/quick)?\2;?/g,
      'const {$1} = __brepjs;'
    )
    .replace(/export\s+default\s+/g, 'return ');
}

/** Normalize an exported item into a raw brepjs shape handle. */
function unwrapResultShape(shape: unknown): unknown {
  const inner = isColoredShape(shape) ? shape.shape : shape;
  if (inner && typeof inner === 'object' && '__wrapped' in inner) {
    return (inner as { val?: unknown }).val;
  }
  if (inner && typeof inner === 'object' && 'wrapped' in inner) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- kernel cast over WASM handle
    return (brepjs as any).castShape(inner.wrapped);
  }
  return inner;
}

/** Run an example's source and return the exported shape(s) as an array. */
export async function runExample(code: string): Promise<unknown[]> {
  const body = transpileExample(code);
  const fn = new AsyncBodyFunction('__brepjs', '__pg', '__sheetmetal', '__bim', '__families', body);
  // A present() wrapper carries downloadable artifacts alongside the shown
  // shape; mesh the shape, ignore the artifacts here.
  const raw = await fn(
    brepjs,
    playgroundModule,
    sheetmetal,
    {
      'brepjs-bim': documentBim,
      'brepjs-bim/authoring': authoringBim,
      'brepjs-bim/ifc': ifcBim,
      'brepjs-bim/families': familiesBim,
      'brepjs-bim/ids': idsBim,
      'brepjs-bim/bcf': bcfBim,
      'brepjs-bim/cobie': cobieBim,
    },
    families
  );
  const exported = isPresentWrapper(raw) ? raw.shape : raw;
  if (exported === null || exported === undefined) return [];
  return Array.isArray(exported) ? exported : [exported];
}

export interface MeshCheck {
  shapeCount: number;
  /** Total triangle-vertex floats across all meshed shapes. */
  totalVertices: number;
}

/**
 * Run an example and mesh every shape it returns. Throws if it exports
 * nothing or if any shape produces an empty mesh — the two failure modes a
 * blank playground viewer would show.
 */
export async function evalAndMeshExample(code: string): Promise<MeshCheck> {
  const shapes = await runExample(code);
  if (shapes.length === 0) {
    throw new Error('example exported no shapes (default export was null/undefined)');
  }
  let totalVertices = 0;
  for (let i = 0; i < shapes.length; i++) {
    const shape = unwrapResultShape(shapes[i]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- brepjs barrel over WASM handles
    const mesh = (brepjs as any).mesh(shape) as { vertices: { length: number } };
    if (mesh.vertices.length === 0) {
      throw new Error(`shape[${i}] produced an empty mesh`);
    }
    totalVertices += mesh.vertices.length;
  }
  return { shapeCount: shapes.length, totalVertices };
}

/**
 * Run an example and return `getSolids().length` for each exported body. A
 * multi-part assembly example returns an array of DISTINCT bodies, each of which
 * should be a single connected solid; a count > 1 means a piece detached (e.g. a
 * pin floating off its disc). eval+mesh can't catch this — a disjoint compound
 * still meshes — so connectivity needs its own assertion.
 */
export async function bodySolidCounts(code: string): Promise<number[]> {
  const shapes = await runExample(code);
  return shapes.map((s, i) => {
    const shape = unwrapResultShape(s);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- brepjs barrel over WASM handles
    const { getSolids, getShapeKind } = brepjs as any;
    const count = (getSolids(shape) as unknown[]).length;
    if (count === 0) throw new Error(`body[${i}] is a ${getShapeKind(shape)} without a solid`);
    return count;
  });
}
