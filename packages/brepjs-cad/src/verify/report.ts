export interface VerifyCheck {
  name: string;
  passed: boolean;
  detail?: string;
}

export interface VerifyMeasurements {
  volume?: number;
  area?: number;
  /** Volume centroid `[x, y, z]`. Absent when center-of-mass can't be computed. */
  centerOfMass?: readonly [number, number, number];
  bounds?: { xMin: number; xMax: number; yMin: number; yMax: number; zMin: number; zMax: number };
}

/** Topology element counts — a quick structural fingerprint of a shape. */
export interface VerifyTopology {
  faceCount: number;
  edgeCount: number;
  wireCount: number;
  vertexCount: number;
  /** True when every shell is manifold. Absent for shapes without shells (nothing to assess). */
  manifold?: boolean;
}

/** A failure captured with whatever structured context it carried (a `BrepError` code/suggestion). */
export interface ErrorInfo {
  message: string;
  code?: string | undefined;
  suggestion?: string | undefined;
}

export interface VerifyHint {
  code: string;
  message: string;
  fix: string;
  nextStep: string;
}

/** One measured-vs-expected comparison from a part's `export const expected`. */
export interface VerifyAssertion {
  name: string;
  expected: number;
  /** The measured value, or null when the part produced no such measurement. */
  actual: number | null;
  passed: boolean;
}

/** Per-body fingerprint for multi-body / assembly parts. */
export interface BodyInfo {
  index: number;
  volume: number;
  bounds?: VerifyMeasurements['bounds'];
  /** validSolid(body) — already computed in the allBodiesValid check. */
  valid: boolean;
}

/** Pairwise spatial relationship between two bodies. One entry per unordered pair. */
export interface BodyRelation {
  a: number;
  b: number;
  /** Min surface-surface distance. 0 ≈ touching/overlapping. Absent when not measured (far pair). */
  clearance?: number;
  relation: 'separate' | 'touching' | 'interfering' | 'nested';
  /** Overlap volume — only populated for 'interfering'/'nested'. */
  interferenceVolume?: number;
}

/**
 * An internal cylindrical feature (a bore / drilled hole), detected by an outward-normal-vs-radial
 * test (concave) + a substantial angular extent (so corner/edge fillets don't count). The axis line
 * lets a later phase aim a section cut or anchor a feature mark; the radius is the bore size.
 */
export interface BoreInfo {
  radius: number;
  /** A point on the bore's axis line. */
  axisOrigin: readonly [number, number, number];
  /** Unit direction of the bore axis. */
  axisDir: readonly [number, number, number];
}

/**
 * Deterministic, render-free manufacturability metrics. Computed only on demand (CLI `--metrics`);
 * absent otherwise and on degenerate shapes. Informs the judge — never gates a part on its own.
 */
export interface VerifyManufacturability {
  /** Smallest substantial analytic-cylinder radius (bore/pin/shaft; fillet strips excluded). Absent if none. */
  minRadius?: number;
  /** Best-effort min wall thickness; absent when not computable. */
  minWallThickness?: number;
  /** The detected internal bores (axis + radius) — for aimed sections / feature marks. The internal
   * bore *count* is `bores.length` (derived on read, not stored, so the two can't drift). */
  bores?: BoreInfo[];
  /** True when the relation matrix was capped by the pair/time budget (not exhaustive). */
  relationsTruncated?: boolean;
  /** Conservative deterministic flags no process tolerates (e.g. zero-thickness body). */
  violations: string[];
}

export interface VerifyReport {
  shapeType: string | null;
  checks: VerifyCheck[];
  measurements: VerifyMeasurements;
  /** Topology element counts. Absent when traversal fails on a degenerate shape. */
  topology?: VerifyTopology;
  errors: string[];
  /** Structured copies of `errors`, carrying any `BrepError` code/suggestion. Drives `hints`. */
  errorInfos: ErrorInfo[];
  /** Actionable, code-keyed guidance derived from `errorInfos`. */
  hints: VerifyHint[];
  /**
   * Non-failing advisories surfaced on the default `--check` path (do NOT affect `ok`). The author
   * runs `--check` without `--metrics`, so a part that came back as many un-welded bodies is otherwise
   * invisible to them — the dominant design defect in eval. A multi-body Compound gets a note here.
   */
  notes?: string[];
  /**
   * Measured-vs-expected comparisons from a part's `export const expected`. Empty when the part
   * declares no expectations; when non-empty, `ok` additionally requires every assertion pass.
   */
  assertions: VerifyAssertion[];
  /**
   * The parameter values the part was built with: its declared defaults, with any caller input
   * applied. Absent when the part declares no parameters.
   */
  params?: Readonly<Record<string, number | boolean | string>>;
  /**
   * Per-body breakdown of a multi-body part, and an empty list for a part with no solid. Absent
   * for a part with one solid, and when metrics were not requested.
   */
  bodies?: BodyInfo[];
  /** Pairwise body relationships. Absent unless metrics were requested + bodies > 1. */
  bodyRelations?: BodyRelation[];
  /** Deterministic manufacturability metrics. Absent unless metrics were requested. */
  manufacturability?: VerifyManufacturability;
}

export interface BoundsDelta {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface DiffReport {
  /** `null` when either side is not a 3D shape (an edge, wire, or face has no volume). */
  volumeDelta: number | null;
  areaDelta: number;
  bboxDelta: BoundsDelta;
  /** `null` when either side is not a 3D shape, for the same reason as `volumeDelta`. */
  symmetricDifferenceVolume: number | null;
  errors: string[];
}

export function emptyReport(): VerifyReport {
  return {
    shapeType: null,
    checks: [],
    measurements: {},
    errors: [],
    errorInfos: [],
    hints: [],
    assertions: [],
  };
}

// Keep errors and errorInfos parallel — callers must not push to either directly.
export function pushError(r: VerifyReport, info: ErrorInfo): void {
  r.errors.push(info.message);
  r.errorInfos.push(info);
}

export function reportOk(r: VerifyReport): boolean {
  return (
    r.errors.length === 0 && r.checks.every((c) => c.passed) && r.assertions.every((a) => a.passed)
  );
}

/**
 * Local, brepjs-cad-owned advice keyed on `BrepErrorCode` values (see `brepjs`'s public
 * `BrepErrorCode`). Intentionally not importing the library's internal `getSuggestionForCode`:
 * this table is the agent loop's own actionable `fix` + `nextStep` guidance, and the library's
 * public `BrepError.suggestion` is still surfaced alongside it on each hint.
 */
const HINT_TABLE: Record<string, { fix: string; nextStep: string }> = {
  FILLET_NO_EDGES: {
    fix: 'Select real edges before filleting — pass an edge query (e.g. find edges by direction/position) or a non-empty edge list, not the whole solid.',
    nextStep:
      'List the solid’s edges, pick the ones to round, then call fillet(solid, edges, radius). If the radius is a callback, it must return a value > 0 for at least one edge.',
  },
  CHAMFER_NO_EDGES: {
    fix: 'Select real edges before chamfering — pass a non-empty edge query/list rather than relying on a default that matched nothing.',
    nextStep:
      'Enumerate the solid’s edges, choose the target edges, then call chamfer(solid, edges, distance). If the distance is a callback, it must return a value > 0 for at least one edge.',
  },
  INVALID_EDGE_SELECTION: {
    fix: 'The fillet/chamfer arguments are in the wrong order: the edges come second and the radius/distance third.',
    nextStep:
      'Rewrite the call as fillet(solid, edges, radius) or chamfer(solid, edges, distance) and re-verify.',
  },
  INVALID_FILLET_RADIUS: {
    fix: 'The fillet radius is zero, negative, or not a finite number, or a `[r1, r2]` pair has a negative value, a value that is not finite, or two zeros.',
    nextStep:
      'Set a single radius to a value > 0. In a pair, no value can be negative and one must be > 0. On occt-wasm and brepkit, both must be > 0, but variableFillet on occt-wasm also builds a radius that runs to 0. Then re-verify.',
  },
  INVALID_CHAMFER_DISTANCE: {
    fix: 'The chamfer distance is zero, negative, or not a finite number (one such value in a `[d1, d2]` pair is enough). The other reason is a callback that returns plain distances for some edges and `{ distance, angle }` for others.',
    nextStep:
      'Set each distance to a value > 0. For a mixed callback, chamfer the two groups of edges in separate calls. Then re-verify.',
  },
  INVALID_THICKNESS: {
    fix: 'The thickness of the `shell` wall or of the sheet-metal part is zero, negative, or not a finite number.',
    nextStep: 'Set the thickness to a finite value > 0 and re-verify.',
  },
  ZERO_LENGTH_EXTRUSION: {
    fix: 'Extrude by a non-zero distance — a length of 0 produces no solid.',
    nextStep: 'Set a positive extrusion height (units: mm) and re-verify.',
  },
  // The sketch `.extrude(0)` path raises EXTRUDE_ZERO_VECTOR (distinct from the sweepFns
  // ZERO_LENGTH_EXTRUSION above) — the most common version of this mistake, so it needs its own hint.
  EXTRUDE_ZERO_VECTOR: {
    fix: 'Pass a non-zero thickness to `.extrude(h)` — a height of 0 is a zero-length vector, no solid.',
    nextStep: 'Set a positive extrusion height (units: mm) and re-verify.',
  },
  EXTRUDE_VECTOR_IN_PLANE: {
    fix: 'The extrusion vector lies in the plane of the face, so the solid would have no volume. `extrude(face, h)` with a number moves the face along Z; a profile on the XZ or YZ plane needs a vector.',
    nextStep:
      'Pass a vector with a component along the face normal (e.g. `[0, h, 0]` for an XZ profile) and re-verify.',
  },
  DEGENERATE_EDGE: {
    fix: 'A polygon/wire has coincident consecutive points (a zero-length edge). Dedupe the point list before building — common in computed tooth/gear loops where a land and a groove point land on the same coordinate.',
    nextStep:
      'Remove duplicate consecutive points from the profile (a tooth’s trailing point is the next tooth’s leading point), then re-verify.',
  },
  ZERO_OFFSET: {
    fix: 'Offset by a non-zero amount — an offset of 0 is a no-op the kernel rejects.',
    nextStep: 'Use a small non-zero offset (positive grows, negative shrinks) and re-verify.',
  },
  FILLET_NOT_3D: {
    fix: 'fillet needs a 3D solid. Build the solid (extrude/revolve/box) before rounding edges.',
    nextStep: 'Move the fillet after the solid is created, then fillet the solid’s edges.',
  },
  CHAMFER_NOT_3D: {
    fix: 'chamfer needs a 3D solid. Build the solid first, then chamfer its edges.',
    nextStep: 'Reorder so chamfer runs on the finished solid, not a sketch/wire/face.',
  },
  FUSE_NOT_3D: {
    fix: 'fuse needs two 3D solids. Ensure both operands are solids before unioning.',
    nextStep: 'Extrude/loft each profile into a solid first, then fuse and unwrap the Result.',
  },
  CUT_NOT_3D: {
    fix: 'cut needs 3D solids for both the base and the tool. Build both as solids first.',
    nextStep:
      'Make the tool a solid (e.g. a box/cylinder), then cut(base, tool) and unwrap the Result.',
  },
  INTERSECT_NOT_3D: {
    fix: 'intersect needs two 3D solids. Build both operands as solids first.',
    nextStep: 'Ensure both inputs are solids, then intersect(a, b) and unwrap the Result.',
  },
  SHELL_RESULT_NOT_3D: {
    fix: 'The kernel gave a shell result that is not a 3D shape.',
    nextStep:
      'Run isValid on the solid, and heal it only if that returns false. Make sure that the faces to remove are faces of that solid. Then change the thickness and re-verify.',
  },
  OFFSET_RESULT_NOT_3D: {
    fix: 'The kernel gave an offset result that is not a 3D shape.',
    nextStep:
      'Run isValid on the solid, and heal it only if that returns false. Then change the distance and re-verify.',
  },
  OFFSET_NOT_3D: {
    fix: 'The kernel gave an offsetFace result that is not a 3D shape.',
    nextStep:
      'Run isValid on the face, and heal it only if that returns false. Then change the distance and re-verify.',
  },
  SWEEP_NOT_3D: {
    fix: 'sweep needs a 3D result context — check the profile and path produce a solid sweep.',
    nextStep:
      'Verify the profile is a closed wire/face and the path is a valid wire, then re-sweep.',
  },
  LOFT_NOT_3D: {
    fix: 'loft needs 3D-capable sections. Use closed profiles that can form a solid.',
    nextStep: 'Provide at least two closed section wires/faces, then loft and unwrap the Result.',
  },
  REVOLUTION_NOT_3D: {
    fix: 'revolve needs a 2D profile revolved about an axis. Pass a face/closed wire.',
    nextStep: 'Use a closed profile and a valid axis, then revolve and unwrap the Result.',
  },
  LOFT_FAILED: {
    fix: 'The loft could not be built — usually mismatched, self-intersecting, or out-of-order sections.',
    nextStep:
      'Make the sections consistent (same orientation, non-self-intersecting, ordered along the loft) and retry.',
  },
  LOFT_EMPTY: {
    fix: 'loft received too few sections. Provide at least two profiles.',
    nextStep: 'Add the missing section wires/faces and loft again.',
  },
  SWEEP_FAILED: {
    fix: 'The sweep failed — usually a path with sharp corners/self-intersection or a profile too large for the path curvature.',
    nextStep: 'Smooth or simplify the path, shrink the profile, then re-sweep.',
  },
  FUSE_FAILED: {
    fix: 'The kernel failed during the union. A missing overlap is not the usual reason: solids that only touch, or sit apart, give Ok. Look for an operand that is a face, a wire, or a shell, an operand that fails isValid, or coincident faces.',
    nextStep:
      'Use solids, and heal only an operand for which isValid returns false. If all operands are valid solids, change one so that no faces coincide, re-fuse, then compare the volume and the body count with the design.',
  },
  CUT_FAILED: {
    fix: 'The kernel failed during the subtraction. A tool that does not meet the base is not the usual reason: cut then gives Ok and an unchanged base. Look for a tool that is a face, a wire, or a shell, an operand that fails isValid, or coincident faces.',
    nextStep:
      'Use solids, and heal only an operand for which isValid returns false. If all operands are valid solids, change one so that no faces coincide, re-cut, then compare the volume with the design.',
  },
  INTERSECT_FAILED: {
    fix: 'The kernel failed during the intersection. A missing overlap is not the usual reason: intersect then gives Ok. Look for an operand that fails isValid, or coincident faces.',
    nextStep:
      'Heal only an operand for which isValid returns false. If all operands are valid solids, change one so that no faces coincide, intersect again, then compare the volume with the design.',
  },
  FILLET_FAILED: {
    fix: 'The fillet could not be built — usually the radius is too large for an edge it touched (it cannot exceed the adjacent face/wall), or you filleted EVERY edge (the no-edge-list form) including ones too thin to round.',
    nextStep:
      'Select only the edges you mean to round — e.g. edgeFinder().inDirection("Z").findAll(solid) — and/or reduce the radius below the thinnest adjacent wall, then re-verify.',
  },
  CHAMFER_FAILED: {
    fix: 'The chamfer could not be built — usually the distance is too large for an edge it touched, or you chamfered EVERY edge (the no-edge-list form) including ones too thin.',
    nextStep:
      'Select only the target edges with an edge finder and/or reduce the distance below the shortest adjacent edge, then re-verify.',
  },
  STEP_EXPORT_CRASHED: {
    fix: 'STEP export crashed in the kernel — frequently a disjoint/degenerate fuse or an invalid solid reaching the exporter.',
    nextStep:
      'Run validity checks first, heal/simplify the shape (or avoid fusing disjoint solids), then re-export.',
  },
  STEP_EXPORT_FAILED: {
    fix: 'STEP export failed. The shape is likely invalid or non-manifold.',
    nextStep: 'Fix validity errors (heal/sew) until the solid is valid, then re-export.',
  },
  STL_EXPORT_CRASHED: {
    fix: 'STL export crashed — usually an invalid or non-manifold mesh source.',
    nextStep: 'Verify the solid is valid and watertight, then re-export.',
  },
  STL_EXPORT_FAILED: {
    fix: 'STL export failed. The shape is likely invalid or empty.',
    nextStep: 'Fix validity errors first, then re-export.',
  },
  NULL_SHAPE_INPUT: {
    fix: 'An operation received a null/empty shape. Ensure the previous step actually produced a shape.',
    nextStep: 'Check the upstream Result was unwrapped (not an Err) before passing it on.',
  },
  NULL_SHAPE: {
    fix: 'An operation produced or received a null shape. A prior step likely failed silently.',
    nextStep: 'Verify each intermediate shape is non-null before chaining the next operation.',
  },
  VALIDATION_FAILED: {
    fix: 'If the message starts with isValidSolid or allBodiesValid, the shape failed validity (BRepCheck): it is non-manifold, self-intersecting, or has bad geometry. If not, an operation refused its input, and the message gives the reason.',
    nextStep:
      'For a failed validity check, heal/sew the shape, or revisit the operation that produced it, until validSolid passes. For a refused input, correct the input that the message describes. For resize, set one dimension and use auto: true, or scale all three axes by the same factor. Then re-verify.',
  },
  TYPECHECK: {
    fix: 'Fix the TypeScript type error before running the part — the API call or value does not match brepjs’s types.',
    nextStep: 'Correct the flagged type (e.g. argument/return type or import), then re-verify.',
  },
  PART_NOT_A_SHAPE: {
    fix: 'The default export must return a shape (or a Result of one). A Sketch or Drawing needs `.extrude(h)`, and several shapes go through `compound([...])` or `fuseAll([...])`.',
    nextStep: 'Return the finished shape from the part function, then re-verify.',
  },
  PART_NOT_3D: {
    fix: 'The part is a 2D or 1D shape (a face, wire, edge, or vertex), so it has no volume to check. A profile usually still needs `extrude`, `revolve`, or `thicken`.',
    nextStep: 'Turn the profile into a solid, then re-verify.',
  },
  EXPECTED_INVALID_VALUE: {
    fix: 'Every value in `expected` must be a plain number. `x.toFixed(1)` returns a string; write the arithmetic itself, such as `volume: Math.PI * r * r * h`.',
    nextStep: 'Make each flagged field a number, then re-verify.',
  },
  EXPECTED_UNKNOWN_KEY: {
    fix: 'Your `expected` block has keys the CLI does not assert (so the intended check never ran). Bounds must be `{ xMin, xMax, yMin, yMax, zMin, zMax }` — not `{ min, max }` or `{ x, y, z }`.',
    nextStep:
      'Rewrite `expected` using only volume, area, tolerancePct, and bounds.{xMin..zMax}, then re-verify.',
  },
};

/** The codes for a value that these operations refuse before they build anything. */
const REFUSED_VALUE_CODE =
  /^(EXTRUDE|TWIST|REVOLVE|OFFSET|THICKEN|DRILL|PATTERN|THREAD)_INVALID_(?!RESULT)/;

const REFUSED_VALUE_HINT = {
  fix: 'A value in the call is out of its range, or it is `NaN` or infinite. The message names the value.',
  nextStep:
    'For `NaN` or `Infinity`, look for a division by zero or a missing value in the calculation. Correct the value, then re-verify.',
};

/** Synthetic code attached to validity-check failures (validSolid returns a plain string error). */
export const VALIDITY_FAILURE_CODE = 'VALIDATION_FAILED';

export function hintFor(info: ErrorInfo): VerifyHint | null {
  if (!info.code) return null;
  const refused = REFUSED_VALUE_CODE.test(info.code) ? REFUSED_VALUE_HINT : undefined;
  const entry = HINT_TABLE[info.code] ?? refused;
  const fix =
    entry?.fix ??
    info.suggestion ??
    'No specific fix available; inspect the error and the operation that produced it.';
  const nextStep =
    entry?.nextStep ?? 'Adjust the failing operation per the message/suggestion, then re-verify.';
  return { code: info.code, message: info.message, fix, nextStep };
}

export function buildHints(r: VerifyReport): VerifyHint[] {
  const hints: VerifyHint[] = [];
  const seen = new Set<string>();
  for (const info of r.errorInfos) {
    const hint = hintFor(info);
    if (!hint) continue;
    const key = `${hint.code} ${hint.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hints.push(hint);
  }
  return hints;
}

export function serializeReport(r: VerifyReport): string {
  return JSON.stringify({ ok: reportOk(r), ...r }, null, 2);
}
