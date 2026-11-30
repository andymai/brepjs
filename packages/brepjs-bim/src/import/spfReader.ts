import { IfcAPI, IFCROOT } from 'web-ifc';
import type { FlatMesh, IfcGeometry } from 'web-ifc';
import type { BimError } from '../errors/bimError.js';
import { importError } from '../errors/bimError.js';
import { initIfcApi } from '../ifcRuntime.js';
import { isValidIfcGuid } from '../identity/ifcGuid.js';
import type { Result } from 'brepjs';
import { ok, err } from 'brepjs';

/** Schema strings web-ifc reports and this reader supports. */
export type ImportedSchema = 'IFC2X3' | 'IFC4' | 'IFC4X3';

export type ImportedSchemaRelease = ImportedSchema | 'IFC4X3_ADD2';

export interface SpfReaderSettings {
  /**
   * Activate web-ifc's built-in large-coordinate recentering on open. Defaults
   * to false; set true for georeferenced models with far-from-origin geometry.
   */
  readonly coordinateToOrigin?: boolean;
}

/**
 * Foundation layer of the IFC reader: owns the web-ifc WASM model handle and
 * exposes typed line access, GUID↔expressId lookup, world-transform composition,
 * geometry-engine access and STEP string decoding.
 *
 * Lifecycle: created via the static async {@link SpfReader.create}; the caller
 * MUST call {@link SpfReader.close} (it always issues `CloseModel`, preventing
 * WASM handle leaks). The handle is `using`-friendly via `Symbol.dispose`.
 */
const IFC_Z_UP_TRANSFORMATION: number[] = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];

// web-ifc's Emscripten-bound vectors expose `.delete()` at runtime to free WASM
// heap memory, but the type does not declare it. The optional-method parameter
// type accepts any object and calls delete() when present — no cast, no `any`.
function deleteVector(vec: unknown): void {
  (vec as { delete?: () => void }).delete?.();
}

/** Copies reader-owned native IDs and releases their vector even if iteration throws. */
function readLineIds(vec: { size(): number; get(index: number): number }): number[] {
  const ids: number[] = [];
  try {
    for (let i = 0; i < vec.size(); i++) ids.push(vec.get(i));
  } finally {
    deleteVector(vec);
  }
  return ids;
}

function closeApi(api: IfcAPI, modelId: number): void {
  try {
    if (modelId >= 0) api.CloseModel(modelId);
  } finally {
    api.Dispose();
  }
}

export class SpfReader {
  readonly schema: ImportedSchema;
  readonly schemaRelease: ImportedSchemaRelease;
  readonly modelId: number;
  readonly #api: IfcAPI;
  #closed = false;
  // Caches GetLineIDsWithType results per type code. The model is read-only
  // during import, so this is safe and removes the per-element WASM round-trip.
  readonly #linesByType = new Map<number, number[]>();
  #guidIndex: {
    readonly byGuid: ReadonlyMap<string, number>;
    readonly byExpressId: ReadonlyMap<number, string>;
  } | null = null;

  private constructor(api: IfcAPI, modelId: number, release: ImportedSchemaRelease) {
    this.#api = api;
    this.modelId = modelId;
    this.schemaRelease = release;
    this.schema = release === 'IFC4X3_ADD2' ? 'IFC4X3' : release;
  }

  static async create(
    bytes: Uint8Array,
    settings: SpfReaderSettings = {}
  ): Promise<Result<SpfReader, BimError>> {
    let api: IfcAPI;
    try {
      api = new IfcAPI();
      await initIfcApi(api);
    } catch (e) {
      return err(importError('OPEN_MODEL_FAILED', 'Failed to initialize web-ifc', e));
    }

    let modelId = -1;
    let failure: BimError;
    try {
      modelId = api.OpenModel(bytes, {
        COORDINATE_TO_ORIGIN: settings.coordinateToOrigin ?? false,
      });
      if (!Number.isSafeInteger(modelId) || modelId < 0 || !api.IsModelOpen(modelId)) {
        failure = importError('OPEN_MODEL_FAILED', 'web-ifc returned an invalid model id');
      } else {
        // Undo web-ifc's Y-up viewer convention for streamed meshes.
        api.SetGeometryTransformation(modelId, IFC_Z_UP_TRANSFORMATION);
        const release = api.GetModelSchema(modelId);
        if (
          release === 'IFC2X3' ||
          release === 'IFC4' ||
          release === 'IFC4X3' ||
          release === 'IFC4X3_ADD2'
        ) {
          return ok(new SpfReader(api, modelId, release));
        }
        failure = importError('SCHEMA_UNSUPPORTED', `Unsupported IFC schema "${release}"`);
      }
    } catch (cause) {
      failure = importError(
        'OPEN_MODEL_FAILED',
        'Could not open and configure the IFC reader',
        cause
      );
    }
    try {
      closeApi(api, modelId);
    } catch (readerCloseCause) {
      return err({ ...failure, metadata: { ...failure.metadata, readerCloseCause } });
    }
    return err(failure);
  }

  /** Always issues CloseModel; safe to call more than once. */
  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    closeApi(this.#api, this.modelId);
  }

  [Symbol.dispose](): void {
    this.close();
  }

  /**
   * Raw line object for an express id. With `flatten=false` (default) references
   * appear as `{ type, value }` wrappers and nested entities are not resolved;
   * pass `flatten=true` to recursively inline referenced lines.
   */
  getLine<T = unknown>(expressId: number, flatten = false): T | null {
    const line = this.#api.GetLine(this.modelId, expressId, flatten) as T | null | undefined;
    return line ?? null;
  }

  /** Express ids of every line whose type equals `type` (no inherited types). */
  getLinesOfType(type: number): number[] {
    // Memoized: the WASM vector returned by GetLineIDsWithType is allocated on
    // the WASM heap and must be .delete()'d (CloseModel does NOT free it).
    // Callers hit this once per element during import, so caching both stops the
    // per-call leak and removes the repeated O(n) WASM round-trip.
    const cached = this.#linesByType.get(type);
    if (cached !== undefined) return cached;
    const out = readLineIds(this.#api.GetLineIDsWithType(this.modelId, type));
    this.#linesByType.set(type, out);
    return out;
  }

  /** Includes every schema-defined subtype, even when no category handler exists. */
  getLinesIncludingSubtypes(type: number): number[] {
    return readLineIds(this.#api.GetLineIDsWithType(this.modelId, type, true));
  }

  /** Express ids of every line in the model. */
  getAllLines(): number[] {
    // Free the WASM-heap vector; CloseModel does not reclaim it.
    return readLineIds(this.#api.GetAllLines(this.modelId));
  }

  typeCodeFor(name: string): number {
    return this.#api.GetTypeCodeFromName(name);
  }

  /** Uppercased IFC entity name of the instance (e.g. `IFCWALL`). */
  typeNameOf(expressId: number): string {
    return this.#api.GetNameFromTypeCode(this.getLineType(expressId)).toUpperCase();
  }

  getLineType(expressId: number): number {
    const t: unknown = this.#api.GetLineType(this.modelId, expressId);
    return typeof t === 'number' ? t : Number((t as { value?: unknown } | undefined)?.value ?? t);
  }

  /** Builds a JS-owned index without web-ifc's unreleased per-type native vectors. */
  buildGuidMap(): void {
    if (this.#guidIndex !== null) return;
    const byGuid = new Map<string, number>();
    const byExpressId = new Map<number, string>();
    // All GlobalId-bearing roots, including relationships and type objects, with
    // no decoding of unrelated geometry arrays. The native vector is retired here.
    const rootIds = readLineIds(this.#api.GetLineIDsWithType(this.modelId, IFCROOT, true));
    for (const expressId of rootIds) {
      const line = this.getLine(expressId);
      if (typeof line !== 'object' || line === null || !('GlobalId' in line)) continue;
      const guid = line.GlobalId;
      if (
        typeof guid !== 'object' ||
        guid === null ||
        !('value' in guid) ||
        typeof guid.value !== 'string' ||
        !isValidIfcGuid(guid.value)
      )
        continue;
      byGuid.set(guid.value, expressId);
      byExpressId.set(expressId, guid.value);
    }
    this.#guidIndex = { byGuid, byExpressId };
  }

  /** expressId for a GlobalId, or undefined. Builds the index on first lookup. */
  expressIdFromGuid(guid: string): number | undefined {
    this.buildGuidMap();
    return this.#guidIndex?.byGuid.get(guid);
  }

  /** GlobalId for an express id, or undefined. Builds the index on first lookup. */
  guidFromExpressId(expressId: number): string | undefined {
    this.buildGuidMap();
    return this.#guidIndex?.byExpressId.get(expressId);
  }

  /**
   * Composed world transform (column-major 16-float matrix) for a placement
   * express id, resolving the full IfcLocalPlacement chain.
   */
  getWorldTransform(placementExpressId: number): number[] {
    return this.#api.GetWorldTransformMatrix(this.modelId, placementExpressId);
  }

  /** Streams placed meshes for the given product express ids. */
  streamMeshes(
    expressIds: number[],
    cb: (mesh: FlatMesh, index: number, total: number) => void
  ): void {
    this.#api.StreamMeshes(this.modelId, expressIds, cb);
  }

  /** Geometry buffers for a geometry express id; caller MUST call `.delete()`. */
  getGeometry(geometryExpressId: number): IfcGeometry {
    return this.#api.GetGeometry(this.modelId, geometryExpressId);
  }

  /** Reads a Float32Array view of vertex data from a WASM pointer. */
  getVertexArray(ptr: number, size: number): Float32Array {
    return this.#api.GetVertexArray(ptr, size);
  }

  /** Reads a Uint32Array view of index data from a WASM pointer. */
  getIndexArray(ptr: number, size: number): Uint32Array {
    return this.#api.GetIndexArray(ptr, size);
  }

  /** Decodes IFC STEP string escapes (`\X2\`, `\S\`, `\X\`) in a raw value. */
  decodeText(s: string): string {
    const decoded = this.#api.DecodeText(s) as unknown;
    return typeof decoded === 'string' ? decoded : s;
  }
}
