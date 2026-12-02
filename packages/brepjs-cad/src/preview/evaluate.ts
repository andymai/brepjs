import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AnyShape, ShapeMesh } from 'brepjs';
import {
  modelToMeshData,
  type ElementRange,
  type EvaluatedNodeLike,
  type MeshData,
  type PreviewMeasurements,
  type PreviewModelPayload,
  type PreviewTreeNode,
} from 'brepjs-viewer';
import { loadBrep, initOcctWasm, type BrepNs } from '../verify/brepjsRuntime.js';
import { loadPart } from '../verify/runPart.js';
import { exportsField, packageRootOf } from '../verify/typecheck.js';
import { disposeShape } from '../disposeShape.js';

// Structural views of brepjs-families — the package is dynamically imported from the
// USER's project (the CLI walks up into the project's node_modules), so brepjs-cad
// carries no dependency on it and previews plain shapes without it installed.
export interface ResolvedElementLike {
  readonly keyPath: string;
  readonly type: string;
  readonly archetype?: string | undefined;
  /** Absent on brepjs-families releases that predate it. */
  readonly keyed?: boolean | undefined;
  readonly geometry: { readonly kind: string; readonly structuralHash?: bigint | undefined };
  readonly props?: Readonly<Record<string, unknown>> | undefined;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly relationships?:
    readonly { readonly kind: string; readonly target: string }[] | undefined;
  readonly children: readonly ResolvedElementLike[];
}

export interface FamiliesEvaluatedNode {
  readonly keyPath: string;
  readonly mesh: {
    readonly ok: boolean;
    readonly value?: ShapeMesh | undefined;
    readonly error?: unknown;
  };
  readonly shape?:
    | { readonly ok: boolean; readonly value?: AnyShape | undefined; readonly error?: unknown }
    | undefined;
}

export interface FamiliesNs {
  resolve(el: unknown): ResolvedElementLike;
  evaluateModel(
    root: ResolvedElementLike,
    evaluator: unknown,
    env: Record<string, unknown>,
    options: { shapes?: boolean }
  ): { root: ResolvedElementLike; byKeyPath: ReadonlyMap<string, FamiliesEvaluatedNode> };
  /** Absent on brepjs-families releases that predate source locations. */
  captureSourceLocations?(on: boolean): void;
  sourceOf?(element: unknown): SourceLocationLike | undefined;
}

export interface SourceLocationLike {
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

export interface PreviewBuild {
  readonly payload: PreviewModelPayload;
  /** Whole-model merge in ShapeMesh form — the GLB export input, derived from the
   *  same single merge the viewer payload uses. */
  readonly merged: ShapeMesh;
  readonly ok: boolean;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isResultLike(v: unknown): v is { ok: boolean; value?: unknown; error?: unknown } {
  return isRecord(v) && typeof v['ok'] === 'boolean' && ('value' in v || 'error' in v);
}

export function isResolvedElementLike(v: unknown): v is ResolvedElementLike {
  return (
    isRecord(v) &&
    typeof v['keyPath'] === 'string' &&
    isRecord(v['geometry']) &&
    Array.isArray(v['children'])
  );
}

/** True for a families element tree, rendered or already resolved. */
export function isFamiliesTree(v: unknown): boolean {
  return isResolvedElementLike(v) || isElementLike(v);
}

function isElementLike(v: unknown): boolean {
  // A families Element's type is an intrinsic name OR a family component function
  // (a tree rooted at <MyFamily/> arrives un-rendered — resolve() renders it).
  return (
    isRecord(v) &&
    (typeof v['type'] === 'string' || typeof v['type'] === 'function') &&
    isRecord(v['props']) &&
    Array.isArray(v['children']) &&
    !('keyPath' in v)
  );
}

/**
 * Load the module through the registered hook (same realm/kernel as verify) and
 * evaluate it into a preview payload. Contract: `export default` a value or a
 * (possibly async) function returning one — a families element tree, an already
 * resolved tree, or a plain shape; `Result` wrappers are unwrapped.
 */
export async function evaluatePreview(
  entryPath: string,
  opts: { fresh?: boolean } = {}
): Promise<PreviewBuild> {
  const { nodes, tree } = await evaluateElements(entryPath, opts);
  return previewBuildOf(nodes, tree);
}

/** Merge per-element meshes into the preview payload (and its whole-model ShapeMesh). */
export function previewBuildOf(
  nodes: ReadonlyMap<string, EvaluatedNodeLike>,
  tree: PreviewTreeNode | null
): PreviewBuild {
  const { data, elements, failed } = modelToMeshData({ byKeyPath: nodes });
  return finish(data, elements, failed, tree);
}

/**
 * Resolve the ESM entry of the PROJECT's brepjs-families install, walking from the
 * entry module. A globally installed CLI is not inside the project's node_modules, so
 * a bare import would miss (or load the wrong copy); resolving from the entry lands on
 * the same file URL the model itself imports — one module instance, matching runtime
 * identities.
 */
export function resolveFamiliesEntry(entryPath: string): string | undefined {
  return resolveProjectPackageEntry('brepjs-families', entryPath);
}

/** ESM entry of package `name` as installed for the project containing `fromPath`. */
export function resolveProjectPackageEntry(
  name: string,
  fromPath: string,
  subpath: '.' | `./${string}` = '.'
): string | undefined {
  let requireEntry: string;
  try {
    requireEntry = createRequire(pathToFileURL(fromPath).href).resolve(
      subpath === '.' ? name : name + subpath.slice(1)
    );
  } catch {
    return undefined;
  }
  const pkgDir = packageRootOf(dirname(requireEntry), name);
  if (pkgDir === undefined) return requireEntry;
  try {
    const pkg = JSON.parse(readFileSync(resolvePath(pkgDir, 'package.json'), 'utf8')) as {
      exports?: unknown;
      module?: unknown;
    };
    const rel = subpath === '.' ? esmEntryOf(pkg) : exportsField(pkg.exports, 'default', subpath);
    return rel === undefined ? requireEntry : resolvePath(pkgDir, rel);
  } catch {
    return requireEntry;
  }
}

function esmEntryOf(pkg: { exports?: unknown; module?: unknown }): string | undefined {
  return (
    exportsField(pkg.exports, 'default') ??
    (typeof pkg.module === 'string' ? pkg.module : undefined)
  );
}

export async function importFamilies(entryPath: string): Promise<FamiliesNs | undefined> {
  try {
    // Dev-dependency install: the CLI lives inside the project's node_modules, so the
    // bare specifier resolves to the project's copy.
    return (await import('brepjs-families')) as unknown as FamiliesNs;
  } catch {
    const abs = resolveFamiliesEntry(entryPath);
    if (abs === undefined) return undefined;
    try {
      return (await import(pathToFileURL(abs).href)) as FamiliesNs;
    } catch {
      return undefined;
    }
  }
}

/** Per-element stage shared by preview (which merges) and the .3dm exporter
 *  (which needs each element separately, named and layered). */
export interface EvaluatedElements {
  readonly nodes: ReadonlyMap<string, EvaluatedNodeLike>;
  readonly tree: PreviewTreeNode;
}

/**
 * Boot the kernel, import the module, and produce its default export's value: called
 * when it is a function, awaited, and unwrapped when it is a `Result`.
 */
export async function loadModelValue(
  entryPath: string,
  opts: { fresh?: boolean } = {}
): Promise<{ brep: BrepNs; value: unknown }> {
  const brep = await loadBrep();
  await initOcctWasm(brep);
  const mod = await loadPart(entryPath, opts.fresh ?? false);
  if (mod.default === undefined) {
    throw new Error(
      'module has no default export (expected a shape, a families element tree, or a function returning one)'
    );
  }
  let value: unknown = await Promise.resolve(
    typeof mod.default === 'function' ? (mod.default as () => unknown)() : mod.default
  );
  if (isResultLike(value)) {
    if (!value.ok) {
      throw new Error(
        `model returned Err: ${String((value.error as Error)?.message ?? value.error)}`
      );
    }
    value = value.value;
  }
  return { brep, value };
}

export async function evaluateElements(
  entryPath: string,
  opts: { fresh?: boolean } = {}
): Promise<EvaluatedElements> {
  const { brep, value } = await loadModelValue(entryPath, opts);
  if (isFamiliesTree(value)) {
    return treeElements(brep, value, entryPath);
  }
  return shapeElements(brep, value as AnyShape);
}

// Edges are cosmetic, so a meshEdges failure must not fail the element.
export function tryMeshEdges(brep: BrepNs, shape: AnyShape): Float32Array | undefined {
  try {
    return brep.meshEdges(shape).lines;
  } catch {
    return undefined;
  }
}

function toEvaluatedNode(m: ShapeMesh, edges: Float32Array | undefined): EvaluatedNodeLike {
  return {
    mesh: {
      ok: true,
      value: {
        triangles: m.triangles,
        vertices: m.vertices,
        normals: m.normals,
        faceGroups: m.faceGroups,
        ...(edges ? { edges } : {}),
      },
    },
  };
}

async function treeElements(
  brep: BrepNs,
  value: unknown,
  entryPath: string
): Promise<EvaluatedElements> {
  const fam = await importFamilies(entryPath);
  if (fam === undefined) {
    throw new Error(
      "the model is a families element tree, but 'brepjs-families' is not installed in this project"
    );
  }
  const resolved = isResolvedElementLike(value) ? value : fam.resolve(value);
  using evaluator = new brep.csg.Evaluator();
  const model = fam.evaluateModel(resolved, evaluator, {}, { shapes: true });
  return { nodes: familiesNodes(brep, model.byKeyPath), tree: previewTree(model.root) };
}

/** Renderable nodes for evaluated families elements, with edges meshed from their shapes. */
export function familiesNodes(
  brep: BrepNs,
  byKeyPath: ReadonlyMap<string, FamiliesEvaluatedNode>
): Map<string, EvaluatedNodeLike> {
  const nodes = new Map<string, EvaluatedNodeLike>();
  for (const [keyPath, node] of byKeyPath) {
    const m = node.mesh.ok ? node.mesh.value : undefined;
    if (!m) {
      nodes.set(keyPath, { mesh: { ok: false } });
      continue;
    }
    // Shapes are borrowed from the Evaluator's cache (do not dispose).
    const shape = node.shape?.ok ? node.shape.value : undefined;
    nodes.set(keyPath, toEvaluatedNode(m, shape ? tryMeshEdges(brep, shape) : undefined));
  }
  return nodes;
}

function shapeElements(brep: BrepNs, shape: AnyShape): EvaluatedElements {
  try {
    const node = toEvaluatedNode(brep.mesh(shape), tryMeshEdges(brep, shape));
    const tree: PreviewTreeNode = {
      keyPath: 'part',
      type: 'Shape',
      hasGeometry: true,
      children: [],
    };
    return { nodes: new Map([['part', node]]), tree };
  } finally {
    // A plain-shape module hands ownership to the caller — verify's contract too.
    disposeShape(shape);
  }
}

export function previewTree(el: ResolvedElementLike): PreviewTreeNode {
  const name = el.attributes['name'];
  return {
    keyPath: el.keyPath,
    type: el.type,
    ...(el.archetype !== undefined ? { archetype: el.archetype } : {}),
    ...(typeof name === 'string' ? { name } : {}),
    hasGeometry: el.geometry.kind !== 'Empty',
    children: el.children.map(previewTree),
  };
}

function measure(data: MeshData, elementCount: number, failedCount: number): PreviewMeasurements {
  const p = data.position;
  const counts = {
    elementCount,
    failedCount,
    triangleCount: data.index.length / 3,
  };
  if (p.length < 3) return counts;
  const b = {
    xMin: Infinity,
    xMax: -Infinity,
    yMin: Infinity,
    yMax: -Infinity,
    zMin: Infinity,
    zMax: -Infinity,
  };
  for (let i = 0; i + 2 < p.length; i += 3) {
    const x = p[i] ?? 0;
    const y = p[i + 1] ?? 0;
    const z = p[i + 2] ?? 0;
    if (x < b.xMin) b.xMin = x;
    if (x > b.xMax) b.xMax = x;
    if (y < b.yMin) b.yMin = y;
    if (y > b.yMax) b.yMax = y;
    if (z < b.zMin) b.zMin = z;
    if (z > b.zMax) b.zMax = z;
  }
  return { ...counts, bounds: b };
}

function finish(
  data: MeshData,
  elements: readonly ElementRange[],
  failed: readonly string[],
  tree: PreviewTreeNode | null
): PreviewBuild {
  const payload: PreviewModelPayload = {
    data,
    elements,
    failed,
    tree,
    measurements: measure(data, elements.length, failed.length),
  };
  const merged: ShapeMesh = {
    triangles: data.index,
    vertices: data.position,
    normals: data.normal,
    uvs: new Float32Array(0),
    faceGroups: (data.faceGroups ?? []).map((g) => ({ ...g, origin: 0 })),
  };
  return { payload, merged, ok: failed.length === 0 };
}
