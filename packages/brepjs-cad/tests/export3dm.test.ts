import { describe, it, expect, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import rhino3dm from 'rhino3dm';
import { export3dm } from '../src/export3dm/export3dm.js';
import { evaluateElements } from '../src/preview/evaluate.js';

vi.mock('../src/preview/evaluate.js', () => ({ evaluateElements: vi.fn() }));
vi.mock('rhino3dm', async (importOriginal) => {
  const { default: load } = await importOriginal<{ default: typeof rhino3dm }>();
  return { default: vi.fn(load) };
});

const pkgRoot = fileURLToPath(new URL('..', import.meta.url));
const cli = fileURLToPath(new URL('../src/cli/main.ts', import.meta.url));
const fixtureDir = fileURLToPath(new URL('./fixtures/tsxProject', import.meta.url));

interface Export3dmSummary {
  ok: boolean;
  written: string[];
  elements: number;
  failed: string[];
}

function run3dm(entry: string, outDir: string): Export3dmSummary {
  const stdout = execFileSync('npx', ['tsx', cli, 'export', entry, '--3dm', '--out', outDir], {
    encoding: 'utf8',
    cwd: pkgRoot,
  });
  return JSON.parse(stdout) as Export3dmSummary;
}

function formatVersion(bytes: Buffer): string {
  return bytes.toString('latin1', 24, 32).trim();
}

function stubTriangle(normals: readonly number[]): void {
  vi.mocked(evaluateElements).mockResolvedValue({
    nodes: new Map([
      [
        'part',
        {
          mesh: {
            ok: true,
            value: {
              vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
              normals: new Float32Array(normals),
              triangles: new Uint32Array([0, 1, 2]),
              faceGroups: [],
            },
          },
        },
      ],
    ]),
    tree: { keyPath: 'part', type: 'Shape', hasGeometry: true, children: [] },
  });
}

describe('brep export --3dm', () => {
  it('writes one named, layered mesh object per element of a families tree', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'brepjs-cad-3dm-'));
    try {
      // A nested, not-yet-existing out dir: the exporter must create it.
      const summary = run3dm(join(fixtureDir, 'model.tsx'), join(dir, 'nested', 'out'));
      expect(summary.ok).toBe(true);
      expect(summary.elements).toBe(1);
      const rh = await rhino3dm();
      const bytes = readFileSync(join(dir, 'nested', 'out', 'model.3dm'));
      expect(formatVersion(bytes)).toBe('80');
      const doc = rh.File3dm.fromByteArray(bytes);
      expect(doc.settings.modelUnitSystem).toBe(rh.UnitSystem.Millimeters);
      const [obj, ...others] = doc.objects;
      expect(others).toHaveLength(0);
      expect(obj?.attributes.name).toBe('assembly/panel');
      const layer = doc.layers.get(obj?.attributes.layerIndex ?? -1);
      expect(layer.name).toBe('assembly');
      expect(layer.color).toEqual({ r: 204, g: 92, b: 74, a: 255 });
      const mesh = obj?.geometry as InstanceType<typeof rh.Mesh>;
      expect(mesh.faces.count).toBe(12);
      expect(mesh.vertices.count).toBe(24);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120000);

  it('exports a plain-shape module as a single object', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'brepjs-cad-3dm-shape-'));
    try {
      const summary = run3dm(join(fixtureDir, 'main.tsx'), dir);
      expect(summary.ok).toBe(true);
      expect(summary.elements).toBe(1);
      const rh = await rhino3dm();
      const doc = rh.File3dm.fromByteArray(readFileSync(join(dir, 'main.3dm')));
      const objects = [...doc.objects];
      expect(objects).toHaveLength(1);
      expect(objects[0]?.attributes.name).toBe('part');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120000);

  it('stores unit normals for a mesh with longer ones', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'brepjs-cad-3dm-normals-'));
    try {
      stubTriangle([0, 0, 5, 0, 0, 5, 0, 0, 5]);
      const out = join(dir, 'part.3dm');
      await export3dm('part.ts', out);
      const rh = await rhino3dm();
      const [obj] = rh.File3dm.fromByteArray(readFileSync(out)).objects;
      const mesh = obj?.geometry as InstanceType<typeof rh.Mesh>;
      expect([...mesh.normals]).toEqual(Array(3).fill({ X: 0, Y: 0, Z: 1 }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('names the necessary version when the project has rhino3dm 8', async () => {
    stubTriangle([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    const rh = await rhino3dm();
    Object.defineProperty(rh.File3dm.prototype, 'layers', { value: () => ({}) });
    vi.mocked(rhino3dm).mockResolvedValueOnce(rh);
    await expect(export3dm('part.ts', join(tmpdir(), 'unused.3dm'))).rejects.toThrow(
      'Run: npm i rhino3dm@9'
    );
  });

  it.each([
    ['MeshVertexList', 'add'],
    ['MeshVertexNormalList', 'add'],
    ['MeshVertexNormalList', 'unitizeNormals'],
  ] as const)('keeps the text of a failure in %s.%s and frees the mesh', async (list, method) => {
    stubTriangle([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    const rh = await rhino3dm();
    Object.assign(rh[list].prototype, {
      [method]: () => new rh.File3dm().layers.delete(99),
    });
    const freed = [rh.Mesh, rh.ObjectAttributes].map(({ prototype }) =>
      vi.spyOn(prototype as unknown as { delete: () => void }, 'delete')
    );
    vi.mocked(rhino3dm).mockResolvedValueOnce(rh);
    await expect(export3dm('part.ts', join(tmpdir(), 'unused.3dm'))).rejects.toThrow(
      'Index was outside the bounds of the array.'
    );
    for (const spy of freed) expect(spy).toHaveBeenCalledTimes(1);
  });

  it('rejects with the text of a rhino3dm failure', async () => {
    stubTriangle([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    const rh = await rhino3dm();
    rh.File3dm.prototype.toByteArray = () => {
      new rh.Mesh().vertices.add('not a point' as never);
      return new Uint8Array();
    };
    vi.mocked(rhino3dm).mockResolvedValueOnce(rh);
    await expect(export3dm('part.ts', join(tmpdir(), 'unused.3dm'))).rejects.toThrow(
      'MeshVertexList.add: no overload matches the arguments'
    );
  });
});
