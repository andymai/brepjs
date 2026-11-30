import * as WebIFC from 'web-ifc';
import {
  frameFromMatrix,
  frameFromPlacement,
  frameMul,
  decomposeFrame,
  type Mat4x4,
  type Vec3,
} from '../placementFrame.js';
import type { SpfReader } from './spfReader.js';

/** A placement decomposed into origin + the two stored IFC axes (Z, X). */
export interface WorldPlacement {
  /** Translation in millimetres (file units scaled to mm). */
  readonly origin: Vec3;
  /** Local X direction in world space (IFC RefDirection), unit length. */
  readonly axisX: Vec3;
  /** Local Z direction in world space (IFC Axis), unit length. */
  readonly axisZ: Vec3;
}

/** Georeferencing offset recovered from IfcMapConversion, in millimetres. */
export interface Georef {
  readonly eastings: number;
  readonly northings: number;
  readonly orthogonalHeight: number;
  /** Rotation of true north relative to model +X, in radians. */
  readonly rotation: number;
}

/**
 * Metres-per-file-unit length scale read from the IfcUnitAssignment's
 * LENGTHUNIT. Multiply a file-unit length by this to get metres, then by 1000
 * for brepjs millimetres. Returns 1.0 (assume metres) when no length unit is
 * declared.
 */
export function readLengthScale(reader: SpfReader): number {
  const assignments = reader.getLinesOfType(WebIFC.IFCUNITASSIGNMENT);
  for (const assignmentId of assignments) {
    const assignment = reader.getLine<Record<string, unknown>>(assignmentId);
    const units = asRefArray(assignment?.['Units']);
    for (const unitId of units) {
      const scale = lengthScaleFromUnit(reader, unitId);
      if (scale !== null) return scale;
    }
  }
  return 1.0;
}

/**
 * Radians-per-file-unit plane-angle scale read from the IfcUnitAssignment's
 * PLANEANGLEUNIT (1 for RADIAN, ~0.0174533 for DEGREE). Defaults to 1 (the IFC
 * default plane-angle unit is the radian).
 */
export function readPlaneAngleScale(reader: SpfReader): number {
  for (const assignmentId of reader.getLinesOfType(WebIFC.IFCUNITASSIGNMENT)) {
    const assignment = reader.getLine<Record<string, unknown>>(assignmentId);
    const units = asRefArray(assignment?.['Units']);
    for (const unitId of units) {
      const s = planeAngleScaleFromUnit(reader, unitId);
      if (s !== null) return s;
    }
  }
  return 1.0;
}

function planeAngleScaleFromUnit(reader: SpfReader, unitId: number): number | null {
  const unit = reader.getLine<Record<string, unknown>>(unitId);
  if (unit === null) return null;
  const type = reader.getLineType(unitId);
  if (type === WebIFC.IFCSIUNIT) {
    if (enumValue(unit['UnitType']) !== 'PLANEANGLEUNIT') return null;
    if (enumValue(unit['Name']) !== 'RADIAN') return null;
    return 1.0;
  }
  if (type === WebIFC.IFCCONVERSIONBASEDUNIT) {
    if (enumValue(unit['UnitType']) !== 'PLANEANGLEUNIT') return null;
    const measureId = refValue(unit['ConversionFactor']);
    if (measureId === null) return null;
    const measure = reader.getLine<Record<string, unknown>>(measureId);
    const factor = numericValue(measure?.['ValueComponent']);
    if (factor === null) return null;
    return factor;
  }
  return null;
}

function lengthScaleFromUnit(
  reader: SpfReader,
  unitId: number,
  seen = new Set<number>()
): number | null {
  if (seen.has(unitId)) return null;
  seen.add(unitId);
  const unit = reader.getLine<Record<string, unknown>>(unitId);
  if (unit === null) return null;
  const type = reader.getLineType(unitId);

  if (type === WebIFC.IFCSIUNIT) {
    if (enumValue(unit['UnitType']) !== 'LENGTHUNIT') return null;
    // Base SI length is the metre; SQUARE/CUBIC names are area/volume units.
    if (enumValue(unit['Name']) !== 'METRE') return null;
    return siPrefixFactor(enumValue(unit['Prefix']));
  }

  if (type === WebIFC.IFCCONVERSIONBASEDUNIT) {
    if (enumValue(unit['UnitType']) !== 'LENGTHUNIT') return null;
    const measureId = refValue(unit['ConversionFactor']);
    if (measureId === null) return null;
    const measure = reader.getLine<Record<string, unknown>>(measureId);
    const factor = numericValue(measure?.['ValueComponent']);
    if (factor === null) return null;
    // ConversionFactor is "value of the named unit expressed in the base SI
    // unit"; e.g. INCH → 0.0254 m. The base unit may itself be prefixed.
    const baseId = refValue(measure?.['UnitComponent']);
    const baseFactor = baseId === null ? null : lengthScaleFromUnit(reader, baseId, seen);
    return baseFactor === null || !Number.isFinite(factor) || factor <= 0
      ? null
      : factor * baseFactor;
  }

  return null;
}

// SI prefix multipliers relative to the metre. Only the prefixes that appear on
// length units in practice are enumerated; an unknown prefix falls back to 1.0.
function siPrefixFactor(prefix: string | null): number {
  switch (prefix) {
    case null:
      return 1.0;
    case 'KILO':
      return 1000.0;
    case 'HECTO':
      return 100.0;
    case 'DECA':
      return 10.0;
    case 'DECI':
      return 0.1;
    case 'CENTI':
      return 0.01;
    case 'MILLI':
      return 0.001;
    case 'MICRO':
      return 1e-6;
    default:
      return 1.0;
  }
}

/**
 * Composes the full IfcLocalPlacement chain rooted at `placementExpressId` into
 * a column-major world matrix, scaling translations to millimetres via `scale`
 * (metres-per-file-unit). Returns null if the placement cannot be resolved.
 *
 * Walks `PlacementRelTo` recursively and pre-multiplies each parent transform,
 * mirroring how the writer nests element → storey → building → site → project.
 * This is independent of the geometry engine, so it is unaffected by the
 * COORDINATE_TO_ORIGIN recenter flag.
 */
export function composeWorldMatrix(
  reader: SpfReader,
  placementExpressId: number,
  scale: number
): Mat4x4 | null {
  return composeLocalPlacement(reader, placementExpressId, scale, new Set());
}

function composeLocalPlacement(
  reader: SpfReader,
  placementExpressId: number,
  scale: number,
  seen: Set<number>
): Mat4x4 | null {
  if (reader.getLineType(placementExpressId) !== WebIFC.IFCLOCALPLACEMENT) return null;
  if (seen.has(placementExpressId)) return null; // guard against malformed cycles
  seen.add(placementExpressId);

  const placement = reader.getLine<Record<string, unknown>>(placementExpressId);
  if (placement === null) return null;

  const relativeId = refValue(placement['RelativePlacement']);
  if (relativeId === null) return null;
  const relative = readAxis2Placement3D(reader, relativeId, scale);
  if (relative === null) return null;

  const parentInput = placement['PlacementRelTo'];
  if (parentInput === null || parentInput === undefined) return relative;
  const parentId = refValue(parentInput);
  if (parentId === null) return null;

  const parent = composeLocalPlacement(reader, parentId, scale, seen);
  if (parent === null) return null;
  const parentFrame = frameFromMatrix(parent);
  const relativeFrame = frameFromMatrix(relative);
  if (!parentFrame.ok || !relativeFrame.ok) return null;
  const combined = frameMul(parentFrame.value, relativeFrame.value);
  return combined.ok ? combined.value.matrix : null;
}

/**
 * Composes the placement chain and returns it decomposed into origin + axes,
 * the form spec reconstruction consumes. Returns null on failure.
 */
export function composeWorldPlacement(
  reader: SpfReader,
  placementExpressId: number,
  scale: number
): WorldPlacement | null {
  const matrix = composeWorldMatrix(reader, placementExpressId, scale);
  if (matrix === null) return null;
  const frame = frameFromMatrix(matrix);
  return frame.ok ? decomposeFrame(frame.value) : null;
}

/**
 * Reads a single IfcAxis2Placement3D into a column-major matrix. Location is
 * scaled to mm; Axis (local Z) and RefDirection (local X) default to +Z/+X and
 * are orthonormalised (local Y = Z × X, local X = Y × Z) so the basis is
 * always a proper rotation.
 */
export function readAxis2Placement3D(
  reader: SpfReader,
  placementExpressId: number,
  scale: number
): Mat4x4 | null {
  const placement = reader.getLine<Record<string, unknown>>(placementExpressId);
  if (placement === null) return null;

  const locationId = refValue(placement['Location']);
  const location = locationId !== null ? readCartesianPoint(reader, locationId) : null;
  if (location === null) return null;
  const originMm: Vec3 = [
    (location[0] ?? 0) * scale * 1000,
    (location[1] ?? 0) * scale * 1000,
    (location[2] ?? 0) * scale * 1000,
  ];

  const axisId = refValue(placement['Axis']);
  const refDirId = refValue(placement['RefDirection']);
  const axisZraw =
    axisId !== null
      ? readDirection(reader, axisId)
      : omittedDirection(placement['Axis'], [0, 0, 1]);
  const refXraw =
    refDirId !== null
      ? readDirection(reader, refDirId)
      : omittedDirection(placement['RefDirection'], [1, 0, 0]);
  if (axisZraw === null || refXraw === null) return null;

  const z = normalize(axisZraw);
  const refX = normalize(refXraw);
  if (z === null || refX === null) return null;

  // The double cross projects RefDirection perpendicular to Z without
  // subtracting nearly equal components. Only an omitted direction may default.
  const y = crossDirection(z, refX);
  if (y === null && refDirId !== null) return null;
  const x = normalize(y === null ? orthogonal(z) : cross(y, z));
  if (x === null) return null;
  const frame = frameFromPlacement({ origin: originMm, axisX: x, axisZ: z });
  return frame.ok ? frame.value.matrix : null;
}

/**
 * Reads the IfcMapConversion georeferencing offset (Eastings/Northings/
 * OrthogonalHeight, scaled to mm) and true-north rotation. Returns null when
 * the model carries no IfcMapConversion. Use this to recenter far-from-origin
 * coordinates: subtract the offset to bring geometry near the origin.
 */
export function readGeoref(reader: SpfReader, scale: number): Georef | null {
  const conversions = reader.getLinesOfType(WebIFC.IFCMAPCONVERSION);
  const conversionId = conversions[0];
  if (conversionId === undefined) return null;
  const conv = reader.getLine<Record<string, unknown>>(conversionId);
  if (conv === null) return null;

  const eastings = (numericValue(conv['Eastings']) ?? 0) * scale * 1000;
  const northings = (numericValue(conv['Northings']) ?? 0) * scale * 1000;
  const orthogonalHeight = (numericValue(conv['OrthogonalHeight']) ?? 0) * scale * 1000;
  const abscissa = numericValue(conv['XAxisAbscissa']);
  const ordinate = numericValue(conv['XAxisOrdinate']);
  const rotation = abscissa !== null && ordinate !== null ? Math.atan2(ordinate, abscissa) : 0;

  return { eastings, northings, orthogonalHeight, rotation };
}

// --- matrix / vector helpers ------------------------------------------------

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function crossDirection(a: Vec3, b: Vec3): Vec3 | null {
  const products: readonly (readonly [number, number])[] = [
    [a[1] * b[2], a[2] * b[1]],
    [a[2] * b[0], a[0] * b[2]],
    [a[0] * b[1], a[1] * b[0]],
  ];
  // Independently normalized proportional ratios can differ by a few ulps.
  // Bound cancellation relative to its terms so a tiny perpendicular
  // component remains usable when it is not a subtraction residual.
  const parallel = products.every(
    ([left, right]) =>
      Math.abs(left - right) <= 4 * Number.EPSILON * (Math.abs(left) + Math.abs(right))
  );
  return parallel ? null : normalize(cross(a, b));
}

function normalize(v: Vec3): Vec3 | null {
  // IFC direction ratios have no magnitude requirement. Scale before taking
  // the norm to avoid underflow or overflow for finite nonzero ratios.
  const scale = Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2]));
  if (scale === 0) return null;
  const scaled: Vec3 = [v[0] / scale, v[1] / scale, v[2] / scale];
  const len = Math.hypot(...scaled);
  return [scaled[0] / len, scaled[1] / len, scaled[2] / len];
}

// Returns an arbitrary unit vector orthogonal to v (v assumed non-zero).
function orthogonal(v: Vec3): Vec3 {
  return Math.abs(v[0]) < 0.9 ? cross(v, [1, 0, 0]) : cross(v, [0, 1, 0]);
}

// --- line-value extraction helpers ------------------------------------------

function omittedDirection(value: unknown, fallback: Vec3): Vec3 | null {
  return value === null || value === undefined ? fallback : null;
}

function readCartesianPoint(reader: SpfReader, expressId: number): number[] | null {
  const point = reader.getLine<Record<string, unknown>>(expressId);
  return readCoordinates(point?.['Coordinates']);
}

function readCoordinates(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 3) return null;
  const coordinates: number[] = [];
  for (const component of value) {
    const number = numericValue(component);
    if (number === null || !Number.isFinite(number)) return null;
    coordinates.push(number);
  }
  return coordinates;
}

function readDirection(reader: SpfReader, expressId: number): Vec3 | null {
  const dir = reader.getLine<Record<string, unknown>>(expressId);
  const ratios = readCoordinates(dir?.['DirectionRatios']);
  const [x, y, z] = ratios ?? [];
  return x === undefined || y === undefined || z === undefined ? null : [x, y, z];
}

// web-ifc references appear as `{ type, value: expressId }`; extract the id.
function refValue(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return v;
  const value = (v as { value?: unknown }).value;
  return typeof value === 'number' ? value : null;
}

function asRefArray(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  const out: number[] = [];
  for (const item of v) {
    const id = refValue(item);
    if (id !== null) out.push(id);
  }
  return out;
}

// Typed scalar wrappers appear as `{ type, value }`; bare numbers pass through.
function numericValue(v: unknown): number | null {
  if (typeof v === 'number') return v;
  if (v === null || v === undefined) return null;
  const value = (v as { value?: unknown }).value;
  return typeof value === 'number' ? value : null;
}

// Enum wrappers appear as `{ type: 3, value: 'LITERAL' }`; bare strings pass
// through. Returns null for absent enums (e.g. a null SI Prefix).
function enumValue(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (v === null || v === undefined) return null;
  const value = (v as { value?: unknown }).value;
  return typeof value === 'string' ? value : null;
}
