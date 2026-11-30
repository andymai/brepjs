import * as WebIFC from 'web-ifc';
import {
  applyMatrix,
  castShape,
  clone,
  err,
  extrude,
  getKernel,
  getSolids,
  isSolid,
  ok,
  polygon,
  revolve,
  validSolid,
  type MatrixTransform,
  type OrientedFace,
  type PlanarFace,
  type Result,
  type Solid,
  type ValidSolid,
  type Vec3,
} from 'brepjs';
import type { BimError } from '../errors/bimError.js';
import { importError } from '../errors/bimError.js';
import type { Profile } from '../specs/profile.js';
import { isExtendedProfile } from '../specs/profile.js';
import { extendedProfileToFace } from '../specs/profilesExtended.js';
import { profileToPolygon } from '../elementFns/profileFns.js';
import { issue, type ValidationIssue } from '../validation/severity.js';
import type { SpfReader } from './spfReader.js';
import {
  readPlaneAngleScale,
  composeWorldMatrix,
  readAxis2Placement3D as readIfcAxisPlacement,
} from './placement.js';
import { frameFromMatrix, frameMul, frameToMatrix, type RigidFrame } from '../placementFrame.js';

/**
 * Outcome of reconstructing a single product's body geometry.
 *
 * - `SOLID` — a brepjs ValidSolid was rebuilt (parametrically from a swept
 *   solid, or by sewing a manifold tessellated mesh).
 * - `MESH` — geometry exists but could not be turned into a closed solid;
 *   raw triangle data is returned and flagged lossy via `diagnostic`.
 * - `NONE` — the product carries no recognised body representation.
 */
export type GeometryResult =
  | { readonly kind: 'SOLID'; readonly solid: ValidSolid; readonly lossy: boolean }
  | {
      readonly kind: 'MESH';
      readonly vertices: Float64Array;
      readonly indices: Uint32Array;
      readonly diagnostic: string;
    }
  | { readonly kind: 'NONE' };

interface SourceItem {
  readonly expressId: number | null;
  readonly representationExpressId: number;
}

export interface BodyGeometryItems {
  readonly unresolvedSource: boolean;
  readonly sourceItems: readonly SourceItem[];
  readonly hasBody: boolean;
  readonly itemCount: number;
  readonly items: readonly GeometryResult[];
}

// web-ifc wraps measure/real values as { value | _representationValue } and
// references as { value: expressId }. Both are read via `.value`/`._representationValue`.
interface IfcRef {
  readonly value: number;
}

const NONE: GeometryResult = { kind: 'NONE' };

export interface GeometryReadTestHooks {
  readonly afterItemSolid?: ((itemExpressId: number, solid: ValidSolid) => void) | undefined;
}

let testHooks: GeometryReadTestHooks | null = null;

/** Package-internal deterministic failure seam for import ownership tests. */
export function setGeometryReadTestHooksForTesting(hooks: GeometryReadTestHooks | null): void {
  testHooks = hooks;
}

/**
 * Reconstructs the `Body` (SweptSolid) representation of a product into a brepjs
 * solid, falling back to tessellated mesh import when no parametric path exists.
 *
 * `scale` is metres-per-file-unit (1.0 for METRE files); all reconstructed
 * dimensions are converted to mm via `scale * 1000`. Per-item failures push a
 * diagnostic onto `diagnostics` and yield `NONE` rather than throwing, so a
 * single bad element never aborts a model import.
 */
export function readBodyGeometry(
  reader: SpfReader,
  productExpressId: number,
  scale: number,
  diagnostics: ValidationIssue[]
): GeometryResult {
  const body = readBodyItems(reader, productExpressId, scale, diagnostics);
  const selected = body.items.find((item) => item.kind !== 'NONE') ?? NONE;
  for (const item of body.items) {
    if (item !== selected && item.kind === 'SOLID') item.solid[Symbol.dispose]();
  }
  return selected;
}

/** Reconstructs each supported IFC Body item independently in representation order. */
export function readBodyItems(
  reader: SpfReader,
  productExpressId: number,
  scale: number,
  diagnostics: ValidationIssue[]
): BodyGeometryItems {
  const { product, sourceItems, unresolvedSource } = readSourceBody(reader, productExpressId);
  if (unresolvedSource)
    diagnostics.push(
      issue(
        'warning',
        'UNRESOLVED_REPRESENTATION',
        'Could not read the complete source representation list',
        productExpressId
      )
    );
  if (sourceItems === null || product === null)
    return {
      hasBody: unresolvedSource,
      itemCount: 0,
      sourceItems: [],
      items: [],
      unresolvedSource,
    };
  const bodyItemIds = sourceItems.flatMap((item) =>
    item.expressId === null ? [] : [item.expressId]
  );

  let worldTransform: MatrixTransform | null;
  try {
    worldTransform = readWorldTransform(reader, product, scale);
  } catch (cause) {
    diagnostics.push(issue('warning', 'PLACEMENT_READ_FAILED', errMsg(cause), productExpressId));
    return {
      hasBody: true,
      itemCount: sourceItems.length,
      sourceItems,
      unresolvedSource,
      items: sourceItems.map(() => NONE),
    };
  }
  const itemTypes = new Map(bodyItemIds.map((id) => [id, reader.getLineType(id)]));
  const streamedItemIds = new Set(
    bodyItemIds.filter((id) => isStreamedTessellatedType(itemTypes.get(id)))
  );
  let streamedMeshes: ReadonlyMap<number, MeshData> = new Map();
  if (streamedItemIds.size > 0) {
    try {
      streamedMeshes = collectItemMeshes(reader, productExpressId, streamedItemIds);
    } catch (cause) {
      diagnostics.push(
        issue(
          'warning',
          'GEOMETRY_RECONSTRUCTION_FAILED',
          `Body tessellation stream failed: ${errMsg(cause)}`,
          productExpressId
        )
      );
    }
  }
  const items = sourceItems.map(({ expressId: bodyItemId }): GeometryResult => {
    if (bodyItemId === null) return NONE;
    const itemType = itemTypes.get(bodyItemId);
    try {
      if (itemType === WebIFC.IFCEXTRUDEDAREASOLID) {
        return reconstructExtrusion(reader, bodyItemId, scale, worldTransform, diagnostics);
      }
      if (itemType === WebIFC.IFCREVOLVEDAREASOLID) {
        return reconstructRevolution(reader, bodyItemId, scale, worldTransform, diagnostics);
      }
      if (itemType === WebIFC.IFCTRIANGULATEDFACESET) {
        return observedTessellation(
          bodyItemId,
          reconstructTriangulatedItem(reader, bodyItemId, scale, worldTransform, diagnostics)
        );
      }
      if (isStreamedTessellatedType(itemType)) {
        return observedTessellation(
          bodyItemId,
          reconstructStreamedTessellatedItem(
            streamedMeshes.get(bodyItemId),
            bodyItemId,
            diagnostics
          )
        );
      }
    } catch (cause) {
      diagnostics.push(
        issue(
          'warning',
          cause instanceof IfcPlacementError
            ? 'PLACEMENT_READ_FAILED'
            : 'GEOMETRY_RECONSTRUCTION_FAILED',
          `Body item ${bodyItemId} reconstruction threw: ${errMsg(cause)}`,
          bodyItemId,
          { productExpressId }
        )
      );
      return NONE;
    }

    diagnostics.push(
      issue(
        'warning',
        'UNSUPPORTED_REPRESENTATION_ITEM',
        `Unsupported Body item ${bodyItemId} type ${itemType}; geometry skipped`,
        bodyItemId,
        { productExpressId }
      )
    );
    return NONE;
  });
  return { hasBody: true, itemCount: sourceItems.length, sourceItems, items, unresolvedSource };
}

// ---------------------------------------------------------------------------
// Extruded-area-solid reconstruction (the lossless parametric path)
// ---------------------------------------------------------------------------

function observedTessellation(itemId: number, result: GeometryResult): GeometryResult {
  if (result.kind === 'SOLID') {
    try {
      testHooks?.afterItemSolid?.(itemId, result.solid);
    } catch (cause) {
      result.solid[Symbol.dispose]();
      throw cause;
    }
  }
  return result;
}

function reconstructExtrusion(
  reader: SpfReader,
  extrusionId: number,
  scale: number,
  worldTransform: MatrixTransform | null,
  diagnostics: ValidationIssue[]
): GeometryResult {
  const ext = reader.getLine<Record<string, unknown>>(extrusionId);
  if (ext === null) return NONE;

  const sweptArea = asRef(ext['SweptArea']);
  const depth = readMeasure(ext['Depth']);
  if (sweptArea === undefined || depth === undefined) {
    diagnostics.push(
      issue(
        'warning',
        'GEOMETRY_RECONSTRUCTION_FAILED',
        'Extrusion missing SweptArea or Depth',
        extrusionId
      )
    );
    return NONE;
  }

  const profileResult = readProfileDef(reader, sweptArea.value, scale);
  if (!profileResult.ok) {
    diagnostics.push(
      issue('warning', profileResult.error.code, profileResult.error.message, extrusionId)
    );
    return NONE;
  }

  const localFrame = readAxis2Placement3D(reader, ext['Position'], scale);
  const profileFrame = readProfilePosition(reader, sweptArea.value, scale);
  const placement = composePlacements([worldTransform, localFrame, profileFrame]);
  const faceResult = profileToFace(profileResult.value);
  if (!faceResult.ok) {
    diagnostics.push(
      issue('warning', faceResult.error.code, faceResult.error.message, extrusionId)
    );
    return NONE;
  }

  // The profile's Position places the face inside the swept solid's frame, so
  // sweep in the profile's own frame and fold that Position into the placement.
  const depthMm = depth * scale * 1000;
  const sweptDir = readDirection(reader, ext['ExtrudedDirection']) ?? [0, 0, 1];
  const extrudeDir =
    profileFrame === null ? sweptDir : rotateByTranspose(profileFrame.linear, sweptDir);
  const extrudeVec: Vec3 = [
    extrudeDir[0] * depthMm,
    extrudeDir[1] * depthMm,
    extrudeDir[2] * depthMm,
  ];

  const solidResult = (() => {
    using face = faceResult.value;
    return extrude(face, extrudeVec);
  })();
  if (!solidResult.ok) {
    diagnostics.push(
      issue('warning', 'GEOMETRY_RECONSTRUCTION_FAILED', solidResult.error.message, extrusionId)
    );
    return NONE;
  }

  const placed = placeSolid(solidResult.value, [placement]);
  if (!placed.ok) {
    diagnostics.push(issue('warning', placed.error.code, placed.error.message, extrusionId));
    return NONE;
  }

  return finalizeSolid(placed.value, extrusionId, diagnostics);
}

// ---------------------------------------------------------------------------
// Revolved-area-solid reconstruction (cheap addition)
// ---------------------------------------------------------------------------

function reconstructRevolution(
  reader: SpfReader,
  revolutionId: number,
  scale: number,
  worldTransform: MatrixTransform | null,
  diagnostics: ValidationIssue[]
): GeometryResult {
  const rev = reader.getLine<Record<string, unknown>>(revolutionId);
  if (rev === null) return NONE;

  const sweptArea = asRef(rev['SweptArea']);
  const angleRaw = readMeasure(rev['Angle']);
  const axisRef = asRef(rev['Axis']);
  if (sweptArea === undefined || angleRaw === undefined || axisRef === undefined) {
    diagnostics.push(
      issue(
        'warning',
        'GEOMETRY_RECONSTRUCTION_FAILED',
        'Revolution missing SweptArea/Angle/Axis',
        revolutionId
      )
    );
    return NONE;
  }

  const profileResult = readProfileDef(reader, sweptArea.value, scale);
  if (!profileResult.ok) {
    diagnostics.push(
      issue('warning', profileResult.error.code, profileResult.error.message, revolutionId)
    );
    return NONE;
  }
  const localFrame = readAxis2Placement3D(reader, rev['Position'], scale);
  const profileFrame = readProfilePosition(reader, sweptArea.value, scale);
  const placement = composePlacements([worldTransform, localFrame, profileFrame]);
  const faceResult = profileToFace(profileResult.value);
  if (!faceResult.ok) {
    diagnostics.push(
      issue('warning', faceResult.error.code, faceResult.error.message, revolutionId)
    );
    return NONE;
  }

  const axis1 = reader.getLine<Record<string, unknown>>(axisRef.value);
  const sweptCenter = (axis1 === null
    ? undefined
    : readPoint(reader, axis1['Location'], scale)) ?? [0, 0, 0];
  const sweptDirection = (axis1 === null ? undefined : readDirection(reader, axis1['Axis'])) ?? [
    0, 0, 1,
  ];
  // Revolve in the profile's own frame (see reconstructExtrusion): the axis
  // moves by the inverse of the profile Position, which is then folded into
  // the placement chain.
  const center = profileFrame === null ? sweptCenter : inverseRigidPoint(profileFrame, sweptCenter);
  const direction =
    profileFrame === null ? sweptDirection : rotateByTranspose(profileFrame.linear, sweptDirection);

  const revolved = (() => {
    using face = faceResult.value;
    // revolve() takes degrees; angleRaw is in the file's plane-angle unit.
    const angleDeg = angleRaw * readPlaneAngleScale(reader) * (180 / Math.PI);
    return revolve(face, { at: center, axis: direction, angle: angleDeg });
  })();
  if (!revolved.ok) {
    diagnostics.push(
      issue('warning', 'GEOMETRY_RECONSTRUCTION_FAILED', revolved.error.message, revolutionId)
    );
    return NONE;
  }
  if (!isSolid(revolved.value)) {
    diagnostics.push(
      issue(
        'warning',
        'GEOMETRY_RECONSTRUCTION_FAILED',
        'Revolution did not yield a solid',
        revolutionId
      )
    );
    // Not a solid, but still a live WASM handle (shell/compound) to free.
    revolved.value[Symbol.dispose]();
    return NONE;
  }

  const placed = placeSolid(revolved.value, [placement]);
  if (!placed.ok) {
    diagnostics.push(issue('warning', placed.error.code, placed.error.message, revolutionId));
    return NONE;
  }
  return finalizeSolid(placed.value, revolutionId, diagnostics);
}

// ---------------------------------------------------------------------------
// Tessellated reconstruction (direct sewing with an STL fallback)
// ---------------------------------------------------------------------------

function reconstructTriangulatedItem(
  reader: SpfReader,
  itemExpressId: number,
  scale: number,
  worldTransform: MatrixTransform | null,
  diagnostics: ValidationIssue[]
): GeometryResult {
  const faceSet = reader.getLine<Record<string, unknown>>(itemExpressId);
  const coordinatesRef = faceSet === null ? undefined : asRef(faceSet['Coordinates']);
  const pointList =
    coordinatesRef === undefined
      ? null
      : reader.getLine<Record<string, unknown>>(coordinatesRef.value);
  const rawPoints = pointList?.['CoordList'];
  const rawTriangles = faceSet?.['CoordIndex'];
  // Reconstruct in the source frame. Narrowing far-from-origin coordinates for
  // STL or mesh buffers before sewing can erase the thickness of a thin panel.
  const mesh = readTriangulatedMesh(rawPoints, rawTriangles, faceSet?.['PnIndex'], scale);
  const local = reconstructTessellatedMesh(mesh, 1, itemExpressId, diagnostics);
  if (worldTransform === null || local.kind === 'NONE') return local;
  if (local.kind === 'MESH') {
    for (let i = 0; i < local.vertices.length; i += 3) {
      const placed = transformPoint(
        [local.vertices[i] ?? 0, local.vertices[i + 1] ?? 0, local.vertices[i + 2] ?? 0],
        worldTransform
      );
      local.vertices.set(placed, i);
    }
    return local;
  }
  const placed = placeSolid(local.solid, [worldTransform]);
  if (!placed.ok) {
    diagnostics.push(issue('warning', placed.error.code, placed.error.message, itemExpressId));
    return NONE;
  }
  const result = finalizeSolid(placed.value, itemExpressId, diagnostics);
  return result.kind === 'SOLID' ? { ...result, lossy: true } : result;
}

function reconstructStreamedTessellatedItem(
  mesh: MeshData | undefined,
  itemExpressId: number,
  diagnostics: ValidationIssue[]
): GeometryResult {
  return reconstructTessellatedMesh(mesh ?? null, 1000, itemExpressId, diagnostics);
}

function reconstructTessellatedMesh(
  mesh: MeshData | null,
  scaleToMm: number,
  itemExpressId: number,
  diagnostics: ValidationIssue[]
): GeometryResult {
  if (mesh === null || mesh.indices.length === 0) {
    diagnostics.push(
      issue(
        'warning',
        'GEOMETRY_RECONSTRUCTION_FAILED',
        'Tessellated geometry yielded no triangles',
        itemExpressId
      )
    );
    return NONE;
  }

  const stl = packBinaryStl(mesh.vertices, mesh.indices, scaleToMm);
  let solid = sewMeshToSolid(mesh, scaleToMm, itemExpressId, diagnostics);
  try {
    // getKernel().importSTL returns the kernel's KernelShape (typed `any` at the
    // WASM boundary); castShape brands it back into a brepjs handle.
    if (solid === null) {
      const cast = castFreshResult(getKernel().importSTL(new Uint8Array(stl).buffer));
      if (isSolid(cast)) {
        const valid = validSolid(cast);
        if (valid.ok) solid = valid.value;
        else cast[Symbol.dispose]();
      } else {
        const solids = getSolids(cast);
        if (solids.length === 1 && solids[0] !== undefined) {
          const copied = clone(solids[0]);
          if (copied.ok) {
            const valid = validSolid(copied.value);
            if (valid.ok) solid = valid.value;
            else copied.value[Symbol.dispose]();
          }
        }
        cast[Symbol.dispose]();
      }
    }
  } catch (e) {
    diagnostics.push(
      issue(
        'info',
        'TESSELLATION_NOT_MANIFOLD',
        `STL round-trip failed: ${errMsg(e)}`,
        itemExpressId
      )
    );
  }

  if (solid !== null) {
    diagnostics.push(
      issue(
        'info',
        'TESSELLATED_MANIFOLD',
        'Tessellated mesh recovered as a closed solid',
        itemExpressId
      )
    );
    return { kind: 'SOLID', solid, lossy: true };
  }

  diagnostics.push(
    issue(
      'info',
      'TESSELLATION_NOT_MANIFOLD',
      'Tessellated mesh is not closed/manifold; returning raw triangle data (lossy)',
      itemExpressId
    )
  );
  return {
    kind: 'MESH',
    vertices: scaleToMm === 1 ? mesh.vertices : mesh.vertices.map((value) => value * scaleToMm),
    indices: mesh.indices,
    diagnostic: 'TESSELLATED_LOSSY',
  };
}

interface MeshData {
  readonly vertices: Float64Array;
  readonly indices: Uint32Array;
}

/** Kernel handles are untyped at the WASM boundary; disposal is the stable contract. */
type KernelHandle = Parameters<ReturnType<typeof getKernel>['dispose']>[0];

/** Loose enough to weld float32 vertices emitted per face, expressed in millimetres. */
const MESH_SEW_TOLERANCE_MM = 1e-3;

/**
 * Brands a fresh kernel result and releases its pre-downcast arena slot when
 * the cast moved to a new one. In-place kernels share the slot.
 */
function castFreshResult(raw: unknown): ReturnType<typeof castShape> {
  const cast = castShape(raw);
  const rawId = (raw as { id?: unknown }).id;
  const castId = (cast.wrapped as { id?: unknown }).id;
  const sameSlot =
    rawId !== undefined && castId !== undefined ? rawId === castId : cast.wrapped === raw;
  if (!sameSlot) getKernel().dispose(raw as KernelHandle);
  return cast;
}

function sewMeshToSolid(
  mesh: MeshData,
  scaleToMm: number,
  itemExpressId: number,
  diagnostics: ValidationIssue[]
): ValidSolid | null {
  const kernel = getKernel();
  const { vertices, indices } = mesh;
  const point = (index: number): [number, number, number] => [
    (vertices[index * 3] ?? 0) * scaleToMm,
    (vertices[index * 3 + 1] ?? 0) * scaleToMm,
    (vertices[index * 3 + 2] ?? 0) * scaleToMm,
  ];
  const triangles: KernelHandle[] = [];
  try {
    for (let index = 0; index + 2 < indices.length; index += 3) {
      const face: unknown = kernel.buildTriFace(
        point(indices[index] ?? 0),
        point(indices[index + 1] ?? 0),
        point(indices[index + 2] ?? 0)
      );
      if (face !== null) triangles.push(face as KernelHandle);
    }
    if (triangles.length === 0) return null;
    const sewn: unknown = kernel.sewAndSolidify(triangles, MESH_SEW_TOLERANCE_MM);
    const cast = castFreshResult(sewn);
    const valid = isSolid(cast) ? validSolid(cast) : null;
    if (valid !== null && valid.ok) return valid.value;
    cast[Symbol.dispose]();
    return null;
  } catch (cause) {
    diagnostics.push(
      issue(
        'info',
        'TESSELLATION_NOT_MANIFOLD',
        `Mesh sewing failed: ${errMsg(cause)}`,
        itemExpressId
      )
    );
    return null;
  } finally {
    for (const face of triangles) kernel.dispose(face);
  }
}

interface MeshAccumulator {
  readonly vertices: number[];
  readonly indices: number[];
}

/** Streams a product once, then separates web-ifc geometry by Body item express ID. */
function collectItemMeshes(
  reader: SpfReader,
  productExpressId: number,
  itemExpressIds: ReadonlySet<number>
): ReadonlyMap<number, MeshData> {
  const byItem = new Map<number, MeshAccumulator>();
  reader.streamMeshes([productExpressId], (flatMesh) => {
    try {
      const geometries = flatMesh.geometries;
      for (let geometryIndex = 0; geometryIndex < geometries.size(); geometryIndex++) {
        const placed = geometries.get(geometryIndex);
        const itemExpressId = placed.geometryExpressID;
        if (!itemExpressIds.has(itemExpressId)) continue;
        const accumulator = byItem.get(itemExpressId) ?? { vertices: [], indices: [] };
        byItem.set(itemExpressId, accumulator);
        const geometry = reader.getGeometry(placed.geometryExpressID);
        try {
          const vertices = reader.getVertexArray(
            geometry.GetVertexData(),
            geometry.GetVertexDataSize()
          );
          const indices = reader.getIndexArray(
            geometry.GetIndexData(),
            geometry.GetIndexDataSize()
          );
          const transform = placed.flatTransformation;
          const base = accumulator.vertices.length / 3;
          const vertexCount = vertices.length / 6;
          for (let vertexIndex = 0; vertexIndex < vertexCount; vertexIndex++) {
            const x = vertices[vertexIndex * 6] ?? 0;
            const y = vertices[vertexIndex * 6 + 1] ?? 0;
            const z = vertices[vertexIndex * 6 + 2] ?? 0;
            accumulator.vertices.push(
              (transform[0] ?? 1) * x +
                (transform[4] ?? 0) * y +
                (transform[8] ?? 0) * z +
                (transform[12] ?? 0),
              (transform[1] ?? 0) * x +
                (transform[5] ?? 1) * y +
                (transform[9] ?? 0) * z +
                (transform[13] ?? 0),
              (transform[2] ?? 0) * x +
                (transform[6] ?? 0) * y +
                (transform[10] ?? 1) * z +
                (transform[14] ?? 0)
            );
          }
          for (let index = 0; index < indices.length; index++) {
            accumulator.indices.push(base + (indices[index] ?? 0));
          }
        } finally {
          geometry.delete();
        }
      }
    } finally {
      releaseEmbind(flatMesh.geometries);
      releaseEmbind(flatMesh);
    }
  });

  return new Map(
    [...byItem].map(([itemExpressId, mesh]) => [
      itemExpressId,
      {
        vertices: new Float64Array(mesh.vertices),
        indices: new Uint32Array(mesh.indices),
      },
    ])
  );
}

function readTriangulatedMesh(
  rawPoints: unknown,
  rawTriangles: unknown,
  pointIndices: unknown,
  scale: number
): MeshData | null {
  if (!Array.isArray(rawPoints) || !Array.isArray(rawTriangles)) return null;
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const point of rawPoints) {
    if (!Array.isArray(point) || point.length !== 3) return null;
    for (const component of point) {
      const value = readMeasure(component);
      if (value === undefined || !Number.isFinite(value)) return null;
      vertices.push(value * scale * 1000);
    }
  }
  for (const triangle of rawTriangles) {
    if (!Array.isArray(triangle) || triangle.length !== 3) return null;
    for (const component of triangle) {
      const sourceIndex = readMeasure(component);
      if (sourceIndex === undefined || !Number.isSafeInteger(sourceIndex) || sourceIndex < 1)
        return null;
      const index =
        pointIndices === null || pointIndices === undefined
          ? sourceIndex
          : Array.isArray(pointIndices)
            ? readMeasure(pointIndices[sourceIndex - 1])
            : undefined;
      if (
        index === undefined ||
        !Number.isSafeInteger(index) ||
        index < 1 ||
        index > rawPoints.length
      )
        return null;
      indices.push(index - 1);
    }
  }
  return { vertices: new Float64Array(vertices), indices: new Uint32Array(indices) };
}

function transformPoint(point: Vec3, transform: MatrixTransform | null): Vec3 {
  if (transform === null) return point;
  const m = transform.linear;
  return [
    (m[0] ?? 1) * point[0] +
      (m[1] ?? 0) * point[1] +
      (m[2] ?? 0) * point[2] +
      transform.translation[0],
    (m[3] ?? 0) * point[0] +
      (m[4] ?? 1) * point[1] +
      (m[5] ?? 0) * point[2] +
      transform.translation[1],
    (m[6] ?? 0) * point[0] +
      (m[7] ?? 0) * point[1] +
      (m[8] ?? 1) * point[2] +
      transform.translation[2],
  ];
}

// Packs interleaved triangle data into a binary STL buffer. `scaleToMm` converts
// the source units (metres) to millimetres so the imported solid matches the
// parametric reconstruction's coordinate space.
function packBinaryStl(
  vertices: Float64Array,
  indices: Uint32Array,
  scaleToMm: number
): Uint8Array {
  const triCount = Math.floor(indices.length / 3);
  const buffer = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buffer);
  view.setUint32(80, triCount, true);

  let offset = 84;
  for (let t = 0; t < triCount; t++) {
    // Normal left as zero; OCCT recomputes face normals on import.
    offset += 12;
    for (let c = 0; c < 3; c++) {
      const vi = (indices[t * 3 + c] ?? 0) * 3;
      view.setFloat32(offset, (vertices[vi] ?? 0) * scaleToMm, true);
      view.setFloat32(offset + 4, (vertices[vi + 1] ?? 0) * scaleToMm, true);
      view.setFloat32(offset + 8, (vertices[vi + 2] ?? 0) * scaleToMm, true);
      offset += 12;
    }
    offset += 2; // attribute byte count
  }
  return new Uint8Array(buffer);
}

// ---------------------------------------------------------------------------
// Profile reconstruction
// ---------------------------------------------------------------------------

/** Scales a measure attribute to millimetres. */
type ScaleFn = (k: string) => number;

/**
 * Builders for the parametric (non-polyline) profile families, keyed by IFC
 * type constant. Each mirrors the writer's profile-def emission
 * (geometryWriter.writeProfile / profileDefWriter). `f` scales a measure
 * attribute to millimetres; `def`/`scale` cover the one non-`f` attribute.
 */
type ProfileBuilder = (f: ScaleFn, def: Record<string, unknown>, scale: number) => Profile;

/** An optional radius attribute in millimetres; absent when unset or zero. */
function optRadius(def: Record<string, unknown>, key: string, scale: number): number | undefined {
  const raw = readMeasure(def[key]);
  return raw !== undefined && raw > 0 ? raw * scale * 1000 : undefined;
}

const PARAMETRIC_PROFILE_BUILDERS: ReadonlyMap<number, ProfileBuilder> = new Map<
  number,
  ProfileBuilder
>([
  [
    WebIFC.IFCRECTANGLEPROFILEDEF,
    (f) => ({ kind: 'RECTANGULAR', width: f('XDim'), height: f('YDim') }),
  ],
  [WebIFC.IFCCIRCLEPROFILEDEF, (f) => ({ kind: 'CIRCULAR', radius: f('Radius') })],
  [
    WebIFC.IFCISHAPEPROFILEDEF,
    (f, def, scale) => ({
      kind: 'I_BEAM',
      overallWidth: f('OverallWidth'),
      overallDepth: f('OverallDepth'),
      webThickness: f('WebThickness'),
      flangeThickness: f('FlangeThickness'),
      filletRadius: optRadius(def, 'FilletRadius', scale),
    }),
  ],
  [
    WebIFC.IFCLSHAPEPROFILEDEF,
    (f, def, scale) => ({
      kind: 'L_SHAPE',
      depth: f('Depth'),
      width: f('Width'),
      legThickness: f('Thickness'),
      filletRadius: optRadius(def, 'FilletRadius', scale),
    }),
  ],
  [
    WebIFC.IFCTSHAPEPROFILEDEF,
    (f, def, scale) => ({
      kind: 'T_SHAPE',
      depth: f('Depth'),
      flangeWidth: f('FlangeWidth'),
      webThickness: f('WebThickness'),
      flangeThickness: f('FlangeThickness'),
      filletRadius: optRadius(def, 'FilletRadius', scale),
    }),
  ],
  [
    WebIFC.IFCUSHAPEPROFILEDEF,
    (f) => ({
      kind: 'U_SHAPE',
      depth: f('Depth'),
      flangeWidth: f('FlangeWidth'),
      webThickness: f('WebThickness'),
      flangeThickness: f('FlangeThickness'),
    }),
  ],
  [
    WebIFC.IFCZSHAPEPROFILEDEF,
    (f) => ({
      kind: 'Z_SHAPE',
      depth: f('Depth'),
      flangeWidth: f('FlangeWidth'),
      webThickness: f('WebThickness'),
      flangeThickness: f('FlangeThickness'),
    }),
  ],
  [
    WebIFC.IFCCSHAPEPROFILEDEF,
    (f, def, scale) => ({
      kind: 'C_SHAPE',
      depth: f('Depth'),
      width: f('Width'),
      wallThickness: f('WallThickness'),
      girth: f('Girth'),
      internalFilletRadius: optRadius(def, 'InternalFilletRadius', scale),
    }),
  ],
  // IFC4 names the bottom flange BottomFlange*; IFC2X3 inherited OverallWidth
  // and FlangeThickness from IfcIShapeProfileDef for it.
  [
    WebIFC.IFCASYMMETRICISHAPEPROFILEDEF,
    (f) => ({
      kind: 'ASYMMETRIC_I',
      overallDepth: f('OverallDepth'),
      webThickness: f('WebThickness'),
      bottomFlangeWidth: f('BottomFlangeWidth') || f('OverallWidth'),
      bottomFlangeThickness: f('BottomFlangeThickness') || f('FlangeThickness'),
      topFlangeWidth: f('TopFlangeWidth'),
      topFlangeThickness: f('TopFlangeThickness'),
    }),
  ],
  [
    WebIFC.IFCELLIPSEPROFILEDEF,
    (f) => ({ kind: 'ELLIPSE', semiAxis1: f('SemiAxis1'), semiAxis2: f('SemiAxis2') }),
  ],
  [
    WebIFC.IFCTRAPEZIUMPROFILEDEF,
    (f, def, scale) => ({
      kind: 'TRAPEZIUM',
      bottomXDim: f('BottomXDim'),
      topXDim: f('TopXDim'),
      yDim: f('YDim'),
      topXOffset: (readMeasure(def['TopXOffset']) ?? 0) * scale * 1000,
    }),
  ],
  [
    WebIFC.IFCRECTANGLEHOLLOWPROFILEDEF,
    (f, def, scale) => ({
      kind: 'RECTANGLE_HOLLOW',
      xDim: f('XDim'),
      yDim: f('YDim'),
      wallThickness: f('WallThickness'),
      innerFilletRadius: optRadius(def, 'InnerFilletRadius', scale),
      outerFilletRadius: optRadius(def, 'OuterFilletRadius', scale),
    }),
  ],
  [
    WebIFC.IFCCIRCLEHOLLOWPROFILEDEF,
    (f) => ({ kind: 'CIRCLE_HOLLOW', radius: f('Radius'), wallThickness: f('WallThickness') }),
  ],
]);

/**
 * Reads the parametric (non-polyline) profile families. Returns `null` for
 * profile types that require reader/scale polyline traversal so the caller can
 * handle them.
 */
function readParametricProfile(
  type: number,
  def: Record<string, unknown>,
  f: ScaleFn,
  scale: number
): Profile | null {
  const build = PARAMETRIC_PROFILE_BUILDERS.get(type);
  return build === undefined ? null : build(f, def, scale);
}

/**
 * Reads an IfcProfileDef into a brepjs Profile (mm). Mirrors the writer's
 * profile-def emission (geometryWriter.writeProfile / profileDefWriter).
 */
export function readProfileDef(
  reader: SpfReader,
  profileExpressId: number,
  scale: number
): Result<Profile, BimError> {
  const def = reader.getLine<Record<string, unknown>>(profileExpressId);
  if (def === null) {
    return err(importError('UNSUPPORTED_PROFILE', `Profile ${profileExpressId} could not be read`));
  }
  const type = reader.getLineType(profileExpressId);
  const f = (k: string): number => (readMeasure(def[k]) ?? 0) * scale * 1000;

  const parametric = readParametricProfile(type, def, f, scale);
  if (parametric !== null) return ok(parametric);

  switch (type) {
    case WebIFC.IFCARBITRARYCLOSEDPROFILEDEF: {
      const points = readClosedCurvePoints(reader, def['OuterCurve'], scale);
      if (points === undefined) {
        return err(
          importError('UNSUPPORTED_PROFILE', 'ARBITRARY_CLOSED OuterCurve could not be read')
        );
      }
      return ok({ kind: 'ARBITRARY_CLOSED', points });
    }
    case WebIFC.IFCARBITRARYPROFILEDEFWITHVOIDS: {
      const outerPoints = readClosedCurvePoints(reader, def['OuterCurve'], scale);
      if (outerPoints === undefined) {
        return err(
          importError('UNSUPPORTED_PROFILE', 'ARBITRARY_WITH_VOIDS OuterCurve could not be read')
        );
      }
      // A void that cannot be read must fail the profile: a solid without it
      // would report material where the source has a hole.
      const innerRefs = asRefArray(def['InnerCurves']) ?? [];
      const voids: Array<Array<[number, number]>> = [];
      for (const innerRef of innerRefs) {
        const loop = readClosedCurvePoints(reader, innerRef, scale);
        if (loop === undefined) {
          return err(
            importError(
              'UNSUPPORTED_PROFILE',
              `ARBITRARY_WITH_VOIDS inner curve ${innerRef.value} could not be read`
            )
          );
        }
        voids.push(loop);
      }
      return ok({ kind: 'ARBITRARY_WITH_VOIDS', outerPoints, voids });
    }
    default:
      return err(importError('UNSUPPORTED_PROFILE', `Unsupported profile type ${type}`));
  }
}

function profileToFace(profile: Profile): Result<OrientedFace & PlanarFace, BimError> {
  if (isExtendedProfile(profile)) {
    return extendedProfileToFace(profile);
  }
  const ptsResult = profileToPolygon(profile);
  if (!ptsResult.ok) return err(ptsResult.error);
  const face = polygon(ptsResult.value.map(([x, y, z]) => [x, y, z] as Vec3));
  if (!face.ok) {
    return err(
      importError(
        'GEOMETRY_RECONSTRUCTION_FAILED',
        `Profile face build failed: ${face.error.message}`
      )
    );
  }
  return ok(face.value);
}

/**
 * IfcParameterizedProfileDef.Position places the profile inside the swept
 * solid's XY plane; the writers rely on it to corner-anchor centred rectangle
 * profiles. Absent on arbitrary (polyline) profiles.
 */
function readProfilePosition(
  reader: SpfReader,
  profileExpressId: number,
  scale: number
): MatrixTransform | null {
  const def = reader.getLine<Record<string, unknown>>(profileExpressId);
  const positionInput = def?.['Position'];
  if (positionInput === null || positionInput === undefined) return null;
  const positionRef = asRef(positionInput);
  if (positionRef === undefined) throw new IfcPlacementError('Invalid IFC profile placement');
  const position = reader.getLine<Record<string, unknown>>(positionRef.value);
  if (position === null) throw new IfcPlacementError('Missing IFC profile placement');
  const location = readPoint2D(reader, position['Location'], scale);
  if (location === undefined) throw new IfcPlacementError('Invalid IFC profile location');
  const directionInput = position['RefDirection'];
  const direction: [number, number] | undefined =
    directionInput === null || directionInput === undefined
      ? [1, 0]
      : readDirection2D(reader, directionInput);
  if (direction === undefined) throw new IfcPlacementError('Invalid IFC profile direction');
  const [x, y] = location;
  const [dx, dy] = direction;
  const len = Math.hypot(dx, dy);
  const c = len < 1e-12 ? 1 : dx / len;
  const s = len < 1e-12 ? 0 : dy / len;
  return frameToMatrix(
    checkedFrame({ linear: [c, -s, 0, s, c, 0, 0, 0, 1], translation: [x, y, 0] })
  );
}

// ---------------------------------------------------------------------------
// Placement & matrix helpers
// ---------------------------------------------------------------------------

/**
 * Applies the placement chain (outermost first) as one composed rigid motion.
 * A second applyMatrix on an already-transformed solid can fail BRepCheck on
 * occt-wasm, so the frames are never applied one after another.
 */
function placeSolid(
  solid: Solid,
  frames: readonly (MatrixTransform | null)[]
): Result<Solid, BimError> {
  let composed: MatrixTransform | null;
  try {
    composed = composePlacements(frames);
  } catch (cause) {
    solid[Symbol.dispose]();
    return err(importError('PLACEMENT_READ_FAILED', errMsg(cause)));
  }
  if (composed === null || isIdentity(composed)) return ok(solid);
  const applied = (() => {
    try {
      return applyMatrix(solid, composed);
    } finally {
      solid[Symbol.dispose]();
    }
  })();
  if (!applied.ok) {
    return err(
      importError('PLACEMENT_READ_FAILED', `Placement transform failed: ${applied.error.message}`)
    );
  }
  return ok(applied.value);
}

class IfcPlacementError extends Error {}

function checkedFrame(transform: MatrixTransform): RigidFrame {
  const [a, b, c, d, e, f, g, h, i] = transform.linear;
  const [x, y, z] = transform.translation;
  const frame = frameFromMatrix([a, d, g, 0, b, e, h, 0, c, f, i, 0, x, y, z, 1]);
  if (!frame.ok) throw new IfcPlacementError(frame.error.message);
  return frame.value;
}

function composePlacements(frames: readonly (MatrixTransform | null)[]): MatrixTransform | null {
  let composed: RigidFrame | null = null;
  for (const input of frames) {
    if (input === null) continue;
    const frame = checkedFrame(input);
    if (composed === null) composed = frame;
    else {
      const next = frameMul(composed, frame);
      if (!next.ok) throw new IfcPlacementError(next.error.message);
      composed = next.value;
    }
  }
  return composed === null ? null : frameToMatrix(composed);
}

/** Rᵀ·v for a rigid frame's rotation part. */
function rotateByTranspose(linear: MatrixTransform['linear'], v: Vec3): Vec3 {
  return [
    linear[0] * v[0] + linear[3] * v[1] + linear[6] * v[2],
    linear[1] * v[0] + linear[4] * v[1] + linear[7] * v[2],
    linear[2] * v[0] + linear[5] * v[1] + linear[8] * v[2],
  ];
}

/** Maps a point from the frame's parent space into the frame: Rᵀ·(p − t). */
function inverseRigidPoint(frame: MatrixTransform, p: Vec3): Vec3 {
  const t = frame.translation;
  return rotateByTranspose(frame.linear, [p[0] - t[0], p[1] - t[1], p[2] - t[2]]);
}

function finalizeSolid(
  solid: Solid,
  entity: number,
  diagnostics: ValidationIssue[]
): GeometryResult {
  if (!isSolid(solid)) {
    diagnostics.push(
      issue(
        'warning',
        'GEOMETRY_RECONSTRUCTION_FAILED',
        'Reconstructed shape is not a solid',
        entity
      )
    );
    // isSolid narrows `solid` to never here, but at runtime it is a live handle
    // (e.g. a compound) that still owns WASM memory — cast back to dispose it.
    (solid as Solid)[Symbol.dispose]();
    return NONE;
  }
  const valid = validSolid(solid);
  if (!valid.ok) {
    diagnostics.push(issue('warning', 'GEOMETRY_RECONSTRUCTION_FAILED', valid.error, entity));
    solid[Symbol.dispose]();
    return NONE;
  }
  // validSolid brands the same handle in place, so the returned solid IS `solid`.
  return { kind: 'SOLID', solid: valid.value, lossy: false };
}

// Resolves the product's IFC placement chain in millimetres.
// Only an omitted ObjectPlacement uses the unplaced default.
function readWorldTransform(
  reader: SpfReader,
  product: Record<string, unknown>,
  scale: number
): MatrixTransform | null {
  const placementInput = product['ObjectPlacement'];
  if (placementInput === null || placementInput === undefined) return null;
  const placementRef = asRef(placementInput);
  if (placementRef === undefined) throw new IfcPlacementError('Invalid IFC world placement');
  const matrix = composeWorldMatrix(reader, placementRef.value, scale);
  if (matrix === null) throw new IfcPlacementError('Invalid IFC world placement');
  const frame = frameFromMatrix(matrix);
  if (!frame.ok) throw new IfcPlacementError(frame.error.message);
  return frameToMatrix(frame.value);
}

function readAxis2Placement3D(
  reader: SpfReader,
  ref: unknown,
  scale: number
): MatrixTransform | null {
  if (ref === null || ref === undefined) return null;
  const placementRef = asRef(ref);
  if (placementRef === undefined) throw new IfcPlacementError('Invalid IFC item placement');
  const matrix = readIfcAxisPlacement(reader, placementRef.value, scale);
  if (matrix === null) throw new IfcPlacementError('Invalid IFC item placement');
  const frame = frameFromMatrix(matrix);
  if (!frame.ok) throw new IfcPlacementError(frame.error.message);
  return frameToMatrix(frame.value);
}

function isIdentity(t: MatrixTransform): boolean {
  const expected = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let i = 0; i < 9; i++) {
    if (Math.abs((t.linear[i] ?? 0) - (expected[i] ?? 0)) > 1e-9) return false;
  }
  return (
    Math.abs(t.translation[0]) < 1e-9 &&
    Math.abs(t.translation[1]) < 1e-9 &&
    Math.abs(t.translation[2]) < 1e-9
  );
}

// ---------------------------------------------------------------------------
// Line / value extraction helpers
// ---------------------------------------------------------------------------

export function readSourceBody(reader: SpfReader, productId: number) {
  const product = reader.getLine<Record<string, unknown>>(productId);
  const representation = product?.['Representation'];
  const shapeId = asRef(representation);
  if (representation === null || representation === undefined)
    return { product, sourceItems: null, unresolvedSource: false };
  const shape =
    shapeId === undefined ? null : reader.getLine<Record<string, unknown>>(shapeId.value);
  const rawRepresentations = shape?.['Representations'];
  let sourceItems: SourceItem[] | null = null;
  let unresolvedSource = !Array.isArray(rawRepresentations);
  for (const entry of Array.isArray(rawRepresentations) ? rawRepresentations : []) {
    const ref = asRef(entry);
    const rep = ref && reader.getLine<Record<string, unknown>>(ref.value);
    if (!ref || !rep) {
      unresolvedSource = true;
      continue;
    }
    if (readLabel(rep['RepresentationIdentifier']) !== 'Body') continue;
    sourceItems ??= [];
    const rawItems = rep['Items'];
    if (!Array.isArray(rawItems) || !rawItems.length) {
      unresolvedSource = true;
      continue;
    }
    for (const raw of rawItems)
      sourceItems.push({
        expressId: asRef(raw)?.value ?? null,
        representationExpressId: ref.value,
      });
  }
  return { product, sourceItems, unresolvedSource };
}

// Chords in a full circle or ellipse read from a profile curve. The polygon is
// inscribed, so its area is sin(2π/48)/(2π/48) ≈ 0.9971 of the true area.
const CLOSED_CONIC_SEGMENTS = 48;

/**
 * Reads a closed profile curve as polygon points in millimetres: an
 * IfcPolyline, or a full IfcCircle or IfcEllipse faceted to
 * CLOSED_CONIC_SEGMENTS chords. Returns `undefined` for any other curve type.
 */
function readClosedCurvePoints(
  reader: SpfReader,
  ref: unknown,
  scale: number
): Array<[number, number]> | undefined {
  const curveRef = asRef(ref);
  if (curveRef === undefined) return undefined;
  const type = reader.getLineType(curveRef.value);
  if (type === WebIFC.IFCPOLYLINE) return readPolylinePoints(reader, curveRef, scale);
  if (type !== WebIFC.IFCCIRCLE && type !== WebIFC.IFCELLIPSE) return undefined;

  const conic = reader.getLine<Record<string, unknown>>(curveRef.value);
  if (conic === null) return undefined;
  const circleRadius = readMeasure(conic['Radius']);
  const semi1 = type === WebIFC.IFCCIRCLE ? circleRadius : readMeasure(conic['SemiAxis1']);
  const semi2 = type === WebIFC.IFCCIRCLE ? circleRadius : readMeasure(conic['SemiAxis2']);
  if (semi1 === undefined || semi2 === undefined || !(semi1 > 0) || !(semi2 > 0)) return undefined;

  const positionRef = asRef(conic['Position']);
  const position =
    positionRef === undefined ? null : reader.getLine<Record<string, unknown>>(positionRef.value);
  if (position === null) return undefined;
  const centre = readPoint2D(reader, position['Location'], scale);
  if (centre === undefined) return undefined;
  const refInput = position['RefDirection'];
  const ref2 =
    refInput === null || refInput === undefined ? [1, 0] : readDirection2D(reader, refInput);
  if (ref2 === undefined) return undefined;
  const [dx = 1, dy = 0] = ref2;
  const len = Math.hypot(dx, dy);
  if (!(len > 0)) return undefined;
  const c = dx / len;
  const s = dy / len;
  const a = semi1 * scale * 1000;
  const b = semi2 * scale * 1000;

  const out: Array<[number, number]> = [];
  for (let i = 0; i < CLOSED_CONIC_SEGMENTS; i++) {
    const theta = (2 * Math.PI * i) / CLOSED_CONIC_SEGMENTS;
    const u = a * Math.cos(theta);
    const v = b * Math.sin(theta);
    out.push([centre[0] + c * u - s * v, centre[1] + s * u + c * v]);
  }
  return out;
}

function readPolylinePoints(
  reader: SpfReader,
  ref: unknown,
  scale: number
): Array<[number, number]> | undefined {
  const curveRef = asRef(ref);
  if (curveRef === undefined) return undefined;
  const curve = reader.getLine<Record<string, unknown>>(curveRef.value);
  if (curve === null) return undefined;
  const pointRefs = asRefArray(curve['Points']);
  if (pointRefs === undefined) return undefined;

  const out: Array<[number, number]> = [];
  for (const pRef of pointRefs) {
    const pt = reader.getLine<Record<string, unknown>>(pRef.value);
    if (pt === null) continue;
    const coords = asMeasureArray(pt['Coordinates']);
    if (coords.length < 2) continue;
    out.push([(coords[0] ?? 0) * scale * 1000, (coords[1] ?? 0) * scale * 1000]);
  }
  // Writer closes loops by repeating the first point; drop the duplicate so the
  // brepjs polygon builder receives an open vertex list.
  if (out.length > 3) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1]) {
      out.pop();
    }
  }
  return out.length >= 3 ? out : undefined;
}

function readPoint2D(reader: SpfReader, ref: unknown, scale: number): [number, number] | undefined {
  const pointRef = asRef(ref);
  if (pointRef === undefined) return undefined;
  const pt = reader.getLine<Record<string, unknown>>(pointRef.value);
  if (pt === null) return undefined;
  const coords = readFinitePair(pt['Coordinates']);
  if (coords === undefined) return undefined;
  return [coords[0] * scale * 1000, coords[1] * scale * 1000];
}

function readDirection2D(reader: SpfReader, ref: unknown): [number, number] | undefined {
  const dirRef = asRef(ref);
  if (dirRef === undefined) return undefined;
  const dir = reader.getLine<Record<string, unknown>>(dirRef.value);
  if (dir === null) return undefined;
  return readFinitePair(dir['DirectionRatios']);
}

function readFinitePair(value: unknown): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const x = readMeasure(value[0]);
  const y = readMeasure(value[1]);
  if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y))
    return undefined;
  return [x, y];
}

function readPoint(reader: SpfReader, ref: unknown, scale: number): Vec3 | undefined {
  const pointRef = asRef(ref);
  if (pointRef === undefined) return undefined;
  const pt = reader.getLine<Record<string, unknown>>(pointRef.value);
  if (pt === null) return undefined;
  const coords = asMeasureArray(pt['Coordinates']);
  if (coords.length < 3) return undefined;
  return [
    (coords[0] ?? 0) * scale * 1000,
    (coords[1] ?? 0) * scale * 1000,
    (coords[2] ?? 0) * scale * 1000,
  ];
}

function readDirection(reader: SpfReader, ref: unknown): Vec3 | undefined {
  const dirRef = asRef(ref);
  if (dirRef === undefined) return undefined;
  const dir = reader.getLine<Record<string, unknown>>(dirRef.value);
  if (dir === null) return undefined;
  const ratios = asMeasureArray(dir['DirectionRatios']);
  if (ratios.length < 3) return undefined;
  // DirectionRatios give a direction only; their magnitude carries no length.
  const [x = 0, y = 0, z = 0] = ratios;
  const length = Math.hypot(x, y, z);
  return length > 0 ? [x / length, y / length, z / length] : [x, y, z];
}

function releaseEmbind(value: unknown): void {
  (value as { delete?: () => void }).delete?.();
}

function asRef(value: unknown): IfcRef | undefined {
  if (value !== null && typeof value === 'object' && 'value' in value) {
    const v = value.value;
    if (typeof v === 'number' && Number.isSafeInteger(v) && v > 0) return { value: v };
  }
  return undefined;
}

function asRefArray(value: unknown): IfcRef[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: IfcRef[] = [];
  for (const entry of value) {
    const ref = asRef(entry);
    if (ref !== undefined) out.push(ref);
  }
  return out;
}

// Extracts a numeric scalar from a measure/real wrapper or a bare number.
function readMeasure(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  if (value !== null && typeof value === 'object') {
    const obj = value as { value?: unknown; _representationValue?: unknown };
    if (typeof obj.value === 'number') return obj.value;
    if (typeof obj._representationValue === 'number') return obj._representationValue;
  }
  return undefined;
}

function asMeasureArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => readMeasure(v) ?? 0);
}

function readLabel(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (value !== null && typeof value === 'object' && 'value' in value) {
    const v = value.value;
    if (typeof v === 'string') return v;
  }
  return undefined;
}

function isStreamedTessellatedType(type: number | undefined): boolean {
  return type === WebIFC.IFCPOLYGONALFACESET || type === WebIFC.IFCFACEBASEDSURFACEMODEL;
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
