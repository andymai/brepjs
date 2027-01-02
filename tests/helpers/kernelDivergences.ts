/**
 * Divergence registry -- single source of truth for all kernel-specific test differences.
 *
 * Each entry maps a divergence key (operation.specificCase) to its kind and reason.
 * Test files use `skipIfDiverges(ctx, key)` instead of inline `if (isBrepkit) ctx.skip()`.
 */
import { expect } from 'vitest';
import type { TestContext } from 'vitest';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type DivergenceKind = 'not-implemented' | 'skip' | 'tolerance' | 'topology-differs';

interface BaseDivergence {
  readonly kind: DivergenceKind;
  readonly reason: string;
  readonly since?: string | undefined;
  readonly tracking?: string | undefined;
}

export interface ToleranceDivergence extends BaseDivergence {
  readonly kind: 'tolerance';
  readonly relativeTol: number;
  readonly absoluteTol?: number | undefined;
  readonly metric: 'volume' | 'area' | 'distance' | 'angle' | 'count';
}

export type Divergence = BaseDivergence | ToleranceDivergence;

type DivergenceMap = Record<string, Record<string, Divergence>>;

// ---------------------------------------------------------------------------
// Current kernel detection
// ---------------------------------------------------------------------------

export const currentKernelId: string = process.env['TEST_KERNEL'] ?? 'occt';
export const isBrepkit: boolean = currentKernelId === 'brepkit';

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const divergences: DivergenceMap = {
  manifold: {
    'textCrossingOutlines.a parabola': {
      kind: 'skip',
      reason: 'Manifold makes flat facets from a curve, so the volume is not exact.',
    },
    // multiSweepFns.test.ts
    'multiSweepFns.places': {
      kind: 'not-implemented',
      reason: 'manifold: positionOnCurve is not implemented.',
    },
    // checkBoolean.test.ts
    'checkBoolean.notValid': {
      kind: 'not-implemented',
      reason: 'The Manifold checkBoolean only reports empty operands.',
    },
    // primitiveFns.test.ts: N-sided filling, edges on a surface and exact NURBS surfaces need occt-wasm
    'primitiveFns.nSidedFace': {
      kind: 'not-implemented',
      reason: 'fillNSided is only available with the occt-wasm kernel.',
    },
    'primitiveFns.edgeOnFace': {
      kind: 'not-implemented',
      reason: 'edgeOnSurface is only available with the occt-wasm kernel.',
    },
    'primitiveFns.nurbsSurface': {
      kind: 'not-implemented',
      reason: 'nurbsSurface is only available with the occt-wasm kernel.',
    },
    // nurbsFns.test.ts: reading a B-spline face
    'nurbsFns.bsplineSurface': {
      kind: 'not-implemented',
      reason: 'manifold is a mesh kernel, so surfaceFromGrid gives no B-spline face to read.',
    },
    // moveFaces.test.ts: moving selected faces needs occt-wasm >= 5.26.0
    'moveFaces.occtWasm': {
      kind: 'not-implemented',
      reason: 'moveFaces is only available with the occt-wasm kernel.',
    },
    // stretch.test.ts: stretching a shape needs occt-wasm >= 5.27.0
    'stretch.occtWasm': {
      kind: 'not-implemented',
      reason: 'stretch is only available with the occt-wasm kernel.',
    },
    // -----------------------------------------------------------------------
    // csgPath.test.ts — no B-rep wire/edge vocabulary on the mesh kernel
    // -----------------------------------------------------------------------
    'csgPath.orientationProbes': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel with no B-rep wire/edge vocabulary; Path evaluation and edge curve queries are out of scope (same class as the feature-node skips).',
    },
    // -----------------------------------------------------------------------
    // shapeRefExtrudeRoles.test.ts
    // -----------------------------------------------------------------------
    'shapeRefExtrudeRoles.recorded': {
      kind: 'not-implemented',
      reason:
        'extrude records face roles only on exact B-rep kernels (capabilities.exact); on the mesh kernel assignRoles keeps positional extrude:face_N names.',
    },
    // -----------------------------------------------------------------------
    // modifierFns.test.ts
    // -----------------------------------------------------------------------
    'modifierFns.defeatureFilletFace': {
      kind: 'not-implemented',
      reason:
        'manifold has no B-rep feature recognition; its defeature clones the input unchanged, so no face removal restores the original volume.',
    },
    // -----------------------------------------------------------------------
    // projection.test.ts — manifold has no HLR
    // -----------------------------------------------------------------------
    'projection.makeProjectedEdges': {
      kind: 'not-implemented',
      reason: 'manifold is a mesh kernel with no hidden-line-removal projection (projectEdges).',
    },
    // drawFaceOutline.test.ts
    'drawFaceOutline.exactCurves': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel: the flat faces of a cylinder are its facets, the face of a sketch has no edges to read, and projectEdges is not implemented.',
    },
    // -----------------------------------------------------------------------
    // originGeometricFallback.test.ts — mesh CSG splits/attributes faces its own way
    // -----------------------------------------------------------------------
    'origins.coplanarSplitMatch': {
      kind: 'skip',
      reason:
        'The mesh CSG kernel re-tessellates and attributes split coplanar faces through its own path, not the B-rep hash/geometric origin fallback; a split floor piece can pick up the neighbour tool origin. Exercised on the B-rep kernels (occt/brepkit/opencascade) that gridfinity ships.',
    },
    // -----------------------------------------------------------------------
    // booleanFns.test.ts — simplify (SimplifyResult) is occt-only on fuse
    // -----------------------------------------------------------------------
    'booleanFns.pairwiseSimplifyFaceMerge': {
      kind: 'skip',
      reason:
        'fuse ignores the simplify option on manifold; only the occt (opencascade.js) kernel applies SimplifyResult to merge coplanar faces, so the fused solid face count is unchanged by simplify:true.',
    },
    'booleanFns.kernelFailure': {
      kind: 'skip',
      reason: 'manifold does not fail on the solids that make occt-wasm throw.',
    },
    'booleanFns.kernelFailurePattern': {
      kind: 'skip',
      reason: 'manifold fuses the five lofts of the pattern.',
    },
    'booleans.cutFuseRecombine': {
      kind: 'skip',
      reason:
        'Mesh CSG is ambiguous at exactly-coincident faces — fast-check generates concentric, equal-size cubes whose intersection collapses to empty (100% volume loss) where B-rep resolves it exactly. The identity holds on manifold for realistic non-coincident geometry; real designs avoid coincident faces via clearance margins.',
    },
    'meshFns.exportStlTolerance': {
      kind: 'skip',
      reason:
        'manifold sphere is a fixed-segment primitive — tolerance/angularTolerance do not change its facet count, so coarse and fine STL exports are identical.',
    },
    'meshFns.igesExport': {
      kind: 'not-implemented',
      reason: 'manifold has no IGES writer: exportIGES returns UNSUPPORTED_CAPABILITY.',
    },
    'extrudeFns.shellModeWires': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel with no B-rep wires: a shell-mode sweep hands back the input profile as its start/end cap rather than real wires, so the tuple cast fails with SWEEP_START_NOT_WIRE.',
    },
    'extrudeFns.complexExtrudeLaw': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel with no scaling-law sweep: complexExtrude returns the unscaled prism whatever endFactor asks for.',
    },
    'blueprint.punchHole': {
      kind: 'not-implemented',
      reason:
        'manifold answers no geometry query for the face of a solid, so there is no plane to put the profile on.',
    },
    guidedSweepFns: {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel with no BRepOffsetAPI_MakePipeShell: a circular profile wire sweeps to a near-empty volume and an auxiliary guide does not orient the section at all.',
    },
    'curves.cylinderUnwrapOriginal': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel: a cylinder tessellates to planar facets, so surfaceType never reports a cylindrical face to unwrap onto',
    },
    'mateFns.coneAxis': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel: a cone tessellates to planar facets, so there is no analytic cone face to extract an axis from',
    },
    'booleanFns.sectionOffOrigin': {
      kind: 'not-implemented',
      reason:
        "manifold's section requires a plane carrying normal+origin params, not the bounded cutting face section() builds, so it errors for any box (verified at-origin too) — a pre-existing gap unrelated to the plane-sizing fix this test guards.",
    },

    // -----------------------------------------------------------------------
    // measureFns.test.ts — null-shape helpers and analytic-surface measurement
    // -----------------------------------------------------------------------
    'measureFns.nullShapeValidation': {
      kind: 'not-implemented',
      reason:
        'Tests construct null shapes via raw OCCT API (oc.TopoDS_Solid/oc.TopoDS_Face), unavailable in the manifold kernel.',
    },
    'booleanFns.nullShapeValidation': {
      kind: 'not-implemented',
      reason:
        'Tests construct null shapes via raw OCCT API (oc.TopoDS_Solid/oc.TopoDS_Face), unavailable in the manifold kernel.',
    },
    'modifierFns.nullShapeValidation': {
      kind: 'not-implemented',
      reason:
        'Tests construct null shapes via raw OCCT API (oc.TopoDS_Solid/oc.TopoDS_Face), unavailable in the manifold kernel.',
    },
    'cast.nullShape': {
      kind: 'not-implemented',
      reason:
        'Tests construct null shapes via raw OCCT API (oc.TopoDS_Solid/oc.TopoDS_Face), unavailable in the manifold kernel.',
    },
    'cast.downcastNull': {
      kind: 'not-implemented',
      reason:
        'Tests construct null shapes via raw OCCT API (oc.TopoDS_Solid/oc.TopoDS_Face), unavailable in the manifold kernel.',
    },
    'measureFns.analyticFaceMeasurement': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel: a sketched rectangle / sphere / cylinder tessellates to planar facets, so there is no single analytic face to extract for area, surface centroid, or principal-curvature measurement.',
    },
    'measurement.faceMeasurement': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel: a sketched-rectangle face does not round-trip to a single analytic face for area / surface-property measurement.',
    },
    'measurement.wireLength': {
      kind: 'not-implemented',
      reason:
        'manifold does not implement length() for curved wires (e.g. a circle wire) — only straight edges measure.',
    },
    'principalBoxFns.inertia': {
      kind: 'not-implemented',
      reason:
        'manifold is a mesh kernel with no matrix-of-inertia query, so the adapter has no inertia() and principalBoundingBox returns UNSUPPORTED.',
    },
    // -----------------------------------------------------------------------
    // kernelDivergenceCoverage.test.ts
    // -----------------------------------------------------------------------
    'modifierFns.filletCylindricalEdge': {
      kind: 'skip',
      reason:
        'manifold is a mesh kernel. Each test allows ±0.1% around the B-rep volume of its own fillet. The fillet of 2 (6164.80) is 0.25% below 6180.134. The fillet of 0.5 (6275.454) is 0.02% below 6276.519.',
    },
    'extrudeFns.revolveCircularProfile': {
      kind: 'skip',
      reason:
        'manifold is a mesh kernel. Its revolved circle and its torus primitive (789.5287) are 0.04 below 2π²Rr², and the tolerance of that test is 0.005. Its washer (376.9817) is 0.009 below its analytic volume, and the tolerance of that test is 0.05.',
    },
    // -----------------------------------------------------------------------
    // modifierFns / draftFns / chamferAngle exact edge treatments
    // -----------------------------------------------------------------------
    'modifierFns.perEdgeValues': {
      kind: 'not-implemented',
      reason:
        'manifold rejects a per-edge radius callback ("fillet (per-edge radius callback) is not implemented") and treats an [r1, r2] pair as r1.',
    },
    filletClosedEdge: {
      kind: 'skip',
      reason:
        'The rim of a cylinder is many short straight edges on manifold, and not one closed edge. A fillet of each of them takes minutes.',
    },
    'modifierFns.offsetSphereInward': {
      kind: 'skip',
      reason:
        'An inward offset of a sphere takes 7 minutes on manifold, and a test timeout cannot stop it.',
    },
    'modifierFns.filletRadiusToZero': {
      kind: 'not-implemented',
      reason:
        'manifold treats an [r1, r2] pair as r1 and rejects a per-edge radius callback (see modifierFns.perEdgeValues).',
    },
    'modifierFns.perEdgeChamfers': {
      kind: 'not-implemented',
      reason:
        'manifold rejects a per-edge distance callback ("fillet (per-edge radius callback) is not implemented").',
    },
    'modifierFns.asymmetricChamferVolume': {
      kind: 'skip',
      reason:
        'manifold approximates a [1, 2] chamfer on a 10 mm cube edge at 973.31 mm3 against the exact 990.',
    },
    'modifierFns.edgeTreatmentFailedEdges': {
      kind: 'not-implemented',
      reason:
        'Only occt-wasm 5.8+ names the edges a fillet or chamfer failed on; the mesh chamfer on a 20x20x2 plate succeeds where the exact one fails.',
    },
    'chamferAngle.exactVolume': {
      kind: 'skip',
      reason:
        'manifold approximates a distance-angle chamfer on its mesh: four box edges at 1 mm / 30 degrees read 973.31 mm3 against the exact 988.45.',
    },
    'chamferAngle.perEdge': {
      kind: 'not-implemented',
      reason:
        'manifold has no per-edge distance-angle chamfer (no chamferDistAngles): chamfer returns UNSUPPORTED_CAPABILITY unless every edge takes the same { distance, angle }.',
    },
    'chamferAngle.faceHistory': {
      kind: 'not-implemented',
      reason:
        'manifold reports no face history for a distance-angle chamfer (no chamferDistAnglesWithHistory), so only face origins carry over, matched by hash and geometry; face tags and colors are lost.',
    },
    'draftFns.neutralPlane': {
      kind: 'not-implemented',
      reason: 'manifold leaves a drafted box at its full 1000 mm3.',
    },
    'draftFns.perFaceAngles': {
      kind: 'not-implemented',
      reason: 'manifold rejects a per-face draft angle callback.',
    },
    'draftFns.roundedCorners': {
      kind: 'not-implemented',
      reason: 'manifold ignores the draft: a rounded plate keeps its full volume.',
    },
    'draftFns.replacedResult': {
      kind: 'not-implemented',
      reason:
        'manifold ignores the draft, its iterShapes gives no shell, and it reads a compound of two boxes as one solid.',
    },
  },
  brepkit: {
    // -----------------------------------------------------------------------
    // svgImport.test.ts
    // -----------------------------------------------------------------------
    'svgImport.separateLoops': {
      kind: 'skip',
      reason: 'brepkit cannot make a face from a wire with separate loops.',
    },
    // curves.test.ts
    'curves.fullCircleStart': {
      kind: 'skip',
      reason: 'brepkit starts a full circle on its own X axis when it puts the circle on a plane.',
    },
    // primitiveFns.test.ts: N-sided filling, edges on a surface and exact NURBS surfaces need occt-wasm
    'primitiveFns.nSidedFace': {
      kind: 'not-implemented',
      reason: 'fillNSided is only available with the occt-wasm kernel.',
    },
    'primitiveFns.edgeOnFace': {
      kind: 'not-implemented',
      reason: 'edgeOnSurface is only available with the occt-wasm kernel.',
    },
    'primitiveFns.nurbsSurface': {
      kind: 'not-implemented',
      reason: 'nurbsSurface is only available with the occt-wasm kernel.',
    },
    // booleanFns.test.ts: a plain fuse merges coplanar faces already
    'booleanFns.pairwiseSimplifyFaceMerge': {
      kind: 'skip',
      reason:
        'brepkit merges the coplanar faces of two joined boxes with simplify:false too, so simplify:true cannot lower the face count.',
    },
    // moveFaces.test.ts: moving selected faces needs occt-wasm >= 5.26.0
    'moveFaces.occtWasm': {
      kind: 'not-implemented',
      reason: 'moveFaces is only available with the occt-wasm kernel.',
    },
    // stretch.test.ts: stretching a shape needs occt-wasm >= 5.27.0
    'stretch.occtWasm': {
      kind: 'not-implemented',
      reason: 'stretch is only available with the occt-wasm kernel.',
    },
    // -----------------------------------------------------------------------
    // csgPath.test.ts: a clockwise ellipse arc keeps its curve's direction
    // -----------------------------------------------------------------------
    'csgPath.clockwiseEllipseArc': {
      kind: 'skip',
      reason:
        'A clockwise ellipseArcTo path segment is a B-spline edge that runs from the end of the segment to its start: curveStartPoint of the [30, 0] -> [-30, 0] clockwise arc is [-30, 0, 0]. Counterclockwise ellipse arcs and circular arcs either way read in path order.',
    },
    // -----------------------------------------------------------------------
    // curves.test.ts: UV bounds of a trimmed face
    // -----------------------------------------------------------------------
    'curves.trimmedFaceUvBounds': {
      kind: 'not-implemented',
      reason:
        'brepkit getSurfaceDomain gives the domain of the surface, not of the trimmed face: -1e6..1e6 for a plane, and 0..2pi in u for the side of a half cylinder.',
    },
    // -----------------------------------------------------------------------
    // projection.test.ts — brepkit HLR (projectEdges) is partial
    // -----------------------------------------------------------------------
    'projection.hiddenLines': {
      kind: 'skip',
      reason:
        "brepkit's exact point-in-solid occlusion does not flag a box's back-face edges as hidden when they project exactly onto the front silhouette; OCCT's HLR reports them as hidden, so the hidden set is empty here.",
    },
    'projection.curvedSilhouette': {
      kind: 'skip',
      reason:
        'brepkit projectEdges projects topological B-rep edges only and does not synthesize view-dependent silhouettes for smooth surfaces, so a sphere yields no projected outline.',
    },
    // -----------------------------------------------------------------------
    // booleanFns.test.ts
    // -----------------------------------------------------------------------
    'booleanFns.sectionToFaceSphere': {
      kind: 'skip',
      reason: 'brepkit sectionToFace produces degenerate face for sphere cross-sections',
    },
    'booleanFns.kernelFailure': {
      kind: 'skip',
      reason: 'brepkit does not fail on the solids that make occt-wasm throw.',
    },
    'booleanFns.nullShapeValidation': {
      kind: 'not-implemented',
      reason:
        'Tests use raw OCCT API (oc.TopoDS_Solid) to construct null shapes; unavailable in brepkit',
    },
    // -----------------------------------------------------------------------
    // meshFns.test.ts, csg/csgMeshScale.test.ts
    // -----------------------------------------------------------------------
    'meshFns.sphereTriangleCount': {
      kind: 'skip',
      reason:
        'At the scale-relative default, brepkit meshes a sphere of radius 2000 into 113412 triangles where occt-wasm makes 29086, past the 100000 bound. The count follows the deflection (157416 at 0.5, 3844 at 50), so the default does scale.',
      since: '4.11.5',
    },
    // -----------------------------------------------------------------------
    // measureFns.test.ts
    // -----------------------------------------------------------------------
    'measureFns.distinctEdgeLength': {
      kind: 'not-implemented',
      reason:
        "brepkit's length() takes one edge, wire or face. measureLinearProps measures a face or a solid as a compound of its distinct edges, which length() rejects.",
    },
    // -----------------------------------------------------------------------
    // packages/brepjs-bim/tests/familiesSampleBuilding.test.ts
    // -----------------------------------------------------------------------
    'familiesSampleBuilding.ifcFixture': {
      kind: 'skip',
      reason:
        "The committed IFC fixture holds occt-wasm's triangulation of each body. brepkit triangulates the same faces in another vertex and triangle order, so four IFCTRIANGULATEDFACESET bodies differ.",
    },
    // -----------------------------------------------------------------------
    // playgroundExamplesMechanicalAL.test.ts (helpers/playgroundExampleSuite.ts)
    // -----------------------------------------------------------------------
    'playgroundExamples.benchVise': {
      kind: 'skip',
      reason:
        'The bench-vise example does not return on brepkit: the worker runs at 100% CPU until it is stopped. The kernel call is synchronous, so a test timeout cannot stop it.',
      since: '4.6.20',
      tracking: 'andymai/brepkit#2372',
    },

    // -----------------------------------------------------------------------
    // brepkitExtended.test.ts
    // -----------------------------------------------------------------------
    'brepkitExtended.defeatureNonPlanarFace': {
      kind: 'not-implemented',
      reason:
        'brepkit defeature rejects non-planar input with "invalid input: defeaturing currently only supports planar faces", so a fillet (cylindrical) face cannot be removed. Passed on 2.127.10.',
      since: '2.128.20',
    },
    'modifierFns.defeatureFilletFace': {
      kind: 'not-implemented',
      reason:
        'Same planar-only restriction as brepkitExtended.defeatureNonPlanarFace: removing a fillet surface raises "defeaturing currently only supports planar faces".',
      since: '2.128.20',
    },
    'modifierFns.edgeTreatmentFailedEdges': {
      kind: 'not-implemented',
      reason:
        'Only occt-wasm 5.8+ names the edges a fillet or chamfer failed on; this kernel reports FILLET_FAILED / CHAMFER_FAILED without metadata.failedEdges.',
    },
    'modifierFns.removeFacesCurved': {
      kind: 'not-implemented',
      reason:
        'Same planar-only restriction as brepkitExtended.defeatureNonPlanarFace: a cylindrical hole face cannot be removed.',
    },
    'modifierFns.removeFacesKept': {
      kind: 'skip',
      reason:
        'brepkit defeature does not refuse a face its neighbours cannot close: removing the bottom of a pocketed 20x20x10 box (3920 mm3) returns a valid-looking 4026.7 mm3 solid, larger than the uncut box, with no picked face left to detect.',
    },

    // -----------------------------------------------------------------------
    // modifierFns.test.ts
    // -----------------------------------------------------------------------
    'chamferAngle.perEdge': {
      kind: 'not-implemented',
      reason:
        'brepkit has no per-edge distance-angle chamfer (no chamferDistAngles): chamfer returns UNSUPPORTED_CAPABILITY unless every edge takes the same { distance, angle }.',
    },
    'modifierFns.perEdgeChamfers': {
      kind: 'not-implemented',
      reason:
        'brepkit takes one chamfer setback per call, so different distances on different edges return UNSUPPORTED_CAPABILITY: a second call on the first one\'s result cannot name the input\'s other edges ("no manifold edges to chamfer").',
    },
    'chamferAngle.meetingEdges': {
      kind: 'not-implemented',
      reason:
        'brepkit two-distance and distance-angle chamfers fail where chamfered edges meet at a vertex ("blend: trimming failure on face"): four bottom edges of a 10 mm cube at 1 mm / 30 degrees, or two adjacent edges at [1, 2]. The same edges take a symmetric chamfer, and edges that share no vertex are cut exactly.',
    },
    'chamferAngle.faceHistory': {
      kind: 'not-implemented',
      reason:
        'brepkit reports no face history for a distance-angle chamfer (no chamferDistAnglesWithHistory), so only face origins carry over to the result: face tags and colors are lost.',
    },
    'draftFns.perFaceAngles': {
      kind: 'not-implemented',
      reason: 'brepkit rejects several distinct draft angles in one call.',
    },
    'draftFns.roundedCorners': {
      kind: 'not-implemented',
      reason:
        'brepkit rejects a draft of one side next to a round corner. A draft of all the sides in one call works.',
    },
    'stepConfigFns.units': {
      kind: 'not-implemented',
      reason: 'brepkit writes STEP in millimeters whatever unit or modelUnit asks for.',
    },
    'stepConfigFns.schema': {
      kind: 'not-implemented',
      reason: 'brepkit writes one STEP schema whatever schema asks for.',
    },
    'exporterFns.assemblyUnits': {
      kind: 'not-implemented',
      reason: 'brepkit writes STEP in millimeters whatever unit or modelUnit asks for.',
    },
    'exporterFns.partNames': {
      kind: 'not-implemented',
      reason:
        "brepkit writes named parts (exportAssemblySTEP, exportSTEPConfigured) as plain STEP: every part goes under one product named 'brepkit_solid', without its name or color.",
    },
    'modifierFns.nullShapeValidation': {
      kind: 'not-implemented',
      reason:
        'Tests use raw OCCT API (oc.TopoDS_Solid) to construct null shapes; unavailable in brepkit',
    },
    'modifierFns.shellNoEffect': {
      kind: 'skip',
      reason:
        'brepkit does not hand back the input for a wall the body cannot take: a 10 mm box shelled at wall 6 comes back as an inverted body larger than the input (1005 vs 1000 mm3), which shell rejects as SHELL_INVALID_RESULT, not SHELL_NO_EFFECT.',
    },
    'modifierFns.shellOverThickWall': {
      kind: 'skip',
      reason:
        'brepkit shells a 10 mm box at wall 5 into a valid-looking 667 mm3 body. Its history is rebuilt by geometric matching (no nativeHistory capability), so the wall-distance check that exposes such results does not run.',
    },
    'modifierFns.shellInvertedCurvedWall': {
      kind: 'skip',
      reason:
        'brepkit shells an r=5 cylinder at wall 6 into a valid-looking 515 mm3 body; without nativeHistory the wall-distance check does not run.',
    },
    'modifierFns.offsetConsumesBody': {
      kind: 'skip',
      reason:
        'brepkit offsets a 10 mm box by -6 into an inverted 2 mm box (8 mm3) that passes the volume and validity checks; without nativeHistory the wall-distance check does not run.',
    },

    // -----------------------------------------------------------------------
    // compoundOpsFns.test.ts
    // -----------------------------------------------------------------------
    'compoundOpsFns.noFacesShape': {
      kind: 'skip',
      reason:
        'Uses raw OCCT API (oc.gp_Pnt_3, BRepBuilderAPI_MakeEdge_3) to construct edge-only shape',
    },
    'compoundOpsFns.pocketVolume': {
      kind: 'skip',
      reason:
        'brepkit: translate on faces requires copyFace/transformFace WASM exports not yet available',
    },
    'compoundOpsFns.bossVolume': {
      kind: 'skip',
      reason:
        'brepkit: translate on faces requires copyFace/transformFace WASM exports not yet available',
    },

    // -----------------------------------------------------------------------
    // boolean2dRegression.test.ts
    // -----------------------------------------------------------------------
    'boolean2dRegression.arcCrossings': {
      kind: 'skip',
      reason:
        "brepkit's 2D curve ops keep the wrong arc when a circle is split at its crossings: " +
        'a rectangle fused with a half-outside circle traces 1466.3 instead of 1600.5, and ' +
        'one radius-5 circle cut from another 69.8 instead of 56.2. Cuts of a circle from a ' +
        'rectangle match the analytic area within 2e-3.',
    },

    // -----------------------------------------------------------------------
    // gridfinity-smoke.test.ts
    // -----------------------------------------------------------------------
    'gridfinity.rectLipSweep': {
      kind: 'skip',
      reason:
        'brepkit: withContact sweepSketch on a non-square rounded-rect spine mis-orients the ' +
        'cross-section frame, so the lip blows out to xMax ~105 vs the expected ~24 (the square ' +
        '84x84 lip case passes). Square spines are symmetric in the frame xDir; rectangular ' +
        'spines expose the orientation bug on the long vs short edges.',
    },

    // sketcher2d.test.ts
    // -----------------------------------------------------------------------
    'sketcher2d.faceOnCylinder': {
      kind: 'skip',
      reason:
        'brepkit cannot trim a cylinder, so it fills the outline with a surface of its own: a circle of 12.566 mm2 on a cylinder of radius 5 measures 12.524.',
    },
    'sketcher2d.ringOnCone': {
      kind: 'skip',
      reason:
        'The height parameter of a cone has a different scale in brepkit: the ring at 0.4 of a cone with radii 5 and 2 has a length of 19.258, not 23.876.',
    },
    // -----------------------------------------------------------------------
    // sketcher3d.test.ts
    // -----------------------------------------------------------------------
    'sketcher3d.openOutlineSheet': {
      kind: 'skip',
      reason:
        'brepkit has no sweep along an auxiliary spine, so a twist or a taper of an open outline is an error.',
    },
    'sketcher3d.touchesAxisInTheMiddle': {
      kind: 'skip',
      reason:
        'brepkit cannot revolve a curve that touches the axis at its middle point, also when the outline is closed.',
    },
    // -----------------------------------------------------------------------
    // sketchFns.test.ts
    // -----------------------------------------------------------------------
    'sketchFns.revolveHoled': {
      kind: 'skip',
      reason:
        'brepkit measures a revolved ring with a hole at 21580.40 where Pappus gives 21579.68 ' +
        '(3.3e-5 relative); occt and occt-wasm match it within 0.005.',
    },

    // -----------------------------------------------------------------------
    // faceFinder.test.ts (topology-differs, not a skip)
    // -----------------------------------------------------------------------
    'faceFinder.sphereFaceCount': {
      kind: 'topology-differs',
      reason: 'brepkit reports 2 sphere faces vs OCCT 1 (different tessellation topology)',
    },

    // -----------------------------------------------------------------------
    // draftFns.test.ts (OCCT draft test skipped on brepkit)
    // -----------------------------------------------------------------------
    'draftFns.occtDraft': {
      kind: 'skip',
      reason: 'OCCT draft test -- skipped on brepkit; brepkit has its own draft tests',
    },

    // -----------------------------------------------------------------------
    // cast.test.ts
    // -----------------------------------------------------------------------
    'cast.nullShape': {
      kind: 'not-implemented',
      reason:
        'Tests use raw OCCT API (oc.TopoDS_Solid) to construct null shapes; unavailable in brepkit',
    },
    'cast.downcastNull': {
      kind: 'not-implemented',
      reason:
        'Tests use raw OCCT API (oc.TopoDS_Solid) to construct null shapes; unavailable in brepkit',
    },
    'cast.toBREPRoundTrip': {
      kind: 'not-implemented',
      reason: 'BREP round-trip via oc.TopoDS_Solid unavailable in brepkit',
    },
    'cast.garbageInput': {
      kind: 'not-implemented',
      reason: 'BREP garbage input test uses raw OCCT API; unavailable in brepkit',
    },

    // -----------------------------------------------------------------------
    // extrudeFns.test.ts
    // -----------------------------------------------------------------------
    'extrudeFns.complexExtrudeLaw': {
      kind: 'not-implemented',
      reason:
        'brepkit has no scaling-law sweep: the adapter throws UnsupportedKernelOperationError for a law, so complexExtrude and a profiled sketch extrude return UNSUPPORTED_CAPABILITY. brepkit-wasm sweepWithOptions takes a scale law, but a circle of radius 10 scaled to 0.5 over 40 sweeps 94 flat faces measuring 7239.547 mm3 where the frustum is 7330.383.',
    },
    'extrudeFns.twistExtrudeVolume': {
      kind: 'tolerance',
      relativeTol: 1e-3,
      metric: 'volume',
      reason:
        "brepkit's guided sweep rules flat between sections, so a twist is exact at each section and short of the true twisted volume between them: a 10 mm square turned 45 degrees over 40 mm measures 3999.150 mm3 where it holds 4000.",
    },
    'extrudeFns.circleExtrude': {
      kind: 'not-implemented',
      reason: 'brepkit circle extrude uses sketchCircle + castShape path that differs from OCCT',
    },
    'extrudeFns.nullFace': {
      kind: 'not-implemented',
      reason: 'Tests use raw OCCT API to construct null face; unavailable in brepkit',
    },
    'extrudeFns.revolveNullFace': {
      kind: 'not-implemented',
      reason: 'Tests use raw OCCT API to construct null face; unavailable in brepkit',
    },

    // -----------------------------------------------------------------------
    // shapeRef.test.ts
    // -----------------------------------------------------------------------
    // shapeRefIntegration.test.ts — the remaining two are not evolution gaps:
    'shapeRefIntegration.geometricFallback': {
      kind: 'skip',
      reason:
        'brepkit: filletWithEvolution uses the geometry heuristic (fillets are not ' +
        'GFA booleans, so faithful provenance does not apply); a filleted cylinder ' +
        'resolves fewer than the expected >=2 roles.',
    },
    'shapeRefIntegration.brokenRef': {
      kind: 'skip',
      reason:
        'brepkit represents a sphere with 2 faces (vs 1), so assignRoles returns 2 ' +
        'roles instead of 1 — a primitive-topology difference, not an evolution gap.',
    },
    // -----------------------------------------------------------------------
    // meshFns.test.ts
    // -----------------------------------------------------------------------
    'meshFns.stepReadError': {
      kind: 'not-implemented',
      reason: 'Tests patch oc.FS.readFile -- OCCT FS API not available in brepkit',
    },
    'meshFns.meshDeflection': {
      kind: 'not-implemented',
      reason: 'Mesh deflection control uses OCCT-specific API',
    },
    'meshFns.deflectionDensity': {
      kind: 'skip',
      reason:
        'brepkit tessellation/wireframe density is not driven by linear deflection, so relative-vs-absolute density comparisons do not hold',
    },
    'meshFns.edgesOnFaceMesh': {
      kind: 'skip',
      reason:
        'brepkit samples edge polylines independently of the face tessellation, so edge points are not face mesh vertices',
    },

    // -----------------------------------------------------------------------
    // Whole-suite OCCT-only (describe.skipIf)
    // -----------------------------------------------------------------------
    variableFillet: {
      kind: 'not-implemented',
      reason:
        'The kernel fillet with [r1, r2] throws UnsupportedKernelOperationError on brepkit (see modifierFns.variableFilletRadius).',
    },
    multiSweepFns: {
      kind: 'not-implemented',
      reason: 'Multi-sweep (pipe with multiple profiles) not implemented in brepkit kernel',
    },
    interferenceFns: {
      kind: 'not-implemented',
      reason: 'Interference detection not implemented in brepkit kernel',
    },
    hullFns: {
      kind: 'not-implemented',
      reason: 'Convex hull not implemented in brepkit kernel',
    },
    'geometry.findCurveType': {
      kind: 'not-implemented',
      reason: 'findCurveType uses OCCT-specific curve classification API',
    },
    'batchOps.cacheReset': {
      kind: 'not-implemented',
      reason: 'OCCT-specific cache reset mechanism not available in brepkit',
    },
    disposal: {
      kind: 'not-implemented',
      reason: 'OCCT-specific disposal/handle tracking not available in brepkit',
    },
    'booleanFns.propertyTests': {
      kind: 'not-implemented',
      reason: 'Property-based boolean tests use OCCT-specific volume precision',
    },
    occtBoundary: {
      kind: 'not-implemented',
      reason: 'toKernelVec / fromKernelVec are OCCT-specific boundary layer functions',
    },
    minkowskiFns: {
      kind: 'not-implemented',
      reason: 'Minkowski sum not implemented in brepkit kernel',
    },
    'measureFns.nullShapeValidation': {
      kind: 'not-implemented',
      reason: 'Null-shape pre-validation tests use OCCT-specific raw API',
    },
    'measureFns.faceDistance': {
      kind: 'not-implemented',
      reason:
        'brepkit-wasm measures distance from a point to a solid, face or edge, and between two solids, and nothing else: a face, edge or solid against a face or edge returns UNSUPPORTED_CAPABILITY.',
    },
    'principalBoxFns.inertia': {
      kind: 'not-implemented',
      reason:
        'brepkit-wasm exposes no matrix-of-inertia query, so the adapter has no inertia() and principalBoundingBox returns UNSUPPORTED.',
    },
  },

  occt: {
    cutTouchingPockets: {
      kind: 'skip',
      reason:
        'opencascade.js: a second cut can remove nothing when its tool touches the hole of the first cut.',
    },
    'hullFns.thinSide': {
      kind: 'skip',
      reason:
        'opencascade.js: hull() removes points that are nearer to each other than the tolerance.',
    },
    'hullFns.edges': {
      kind: 'not-implemented',
      reason: 'opencascade.js: hull() reads only faces.',
    },
    // -----------------------------------------------------------------------
    // svgImport.test.ts
    // -----------------------------------------------------------------------
    'svgImport.openPart': {
      kind: 'skip',
      reason: 'opencascade.js cannot put separate parts in one wire.',
    },
    'svgImport.separateLoops': {
      kind: 'skip',
      reason: 'opencascade.js cannot put separate loops in one wire.',
    },
    'wrapperFns.fuseAll': {
      kind: 'skip',
      reason: 'fuseAll() of opencascade.js gives solids that touch each other, not one solid.',
    },
    'textCrossingOutlines.opposite directions': {
      kind: 'skip',
      reason: 'opencascade.js makes a cut that is not valid if two solids share only an edge.',
    },
    // booleanFns.test.ts
    'booleanFns.kernelFailure': {
      kind: 'skip',
      reason: 'opencascade.js does not fail on the solids that make occt-wasm throw.',
    },
    // positionFns.test.ts
    'positionFns.tangent': {
      kind: 'skip',
      reason: 'opencascade.js always turns the Z axis of the shape to the X axis.',
    },
    // multiSweepFns.test.ts
    'multiSweepFns.places': {
      kind: 'skip',
      reason: 'opencascade.js always turns the Z axis of a section to the X axis.',
    },
    // primitiveFns.test.ts: N-sided filling, edges on a surface and exact NURBS surfaces need occt-wasm
    'primitiveFns.nSidedFace': {
      kind: 'not-implemented',
      reason: 'fillNSided is only available with the occt-wasm kernel.',
    },
    'primitiveFns.edgeOnFace': {
      kind: 'not-implemented',
      reason: 'edgeOnSurface is only available with the occt-wasm kernel.',
    },
    'primitiveFns.nurbsSurface': {
      kind: 'not-implemented',
      reason: 'nurbsSurface is only available with the occt-wasm kernel.',
    },
    // nurbsFns.test.ts: reading a B-spline face
    'nurbsFns.bsplineSurface': {
      kind: 'not-implemented',
      reason: 'opencascade.js builds the surfaceFromGrid result from triangles, not as a B-spline.',
    },
    // moveFaces.test.ts: moving selected faces needs occt-wasm >= 5.26.0
    'moveFaces.occtWasm': {
      kind: 'not-implemented',
      reason: 'moveFaces is only available with the occt-wasm kernel.',
    },
    // stretch.test.ts: stretching a shape needs occt-wasm >= 5.27.0
    'stretch.occtWasm': {
      kind: 'not-implemented',
      reason: 'stretch is only available with the occt-wasm kernel.',
    },
    // -----------------------------------------------------------------------
    // dxfImport.test.ts
    // -----------------------------------------------------------------------
    'dxfImport.shallowBulgeArc': {
      kind: 'skip',
      reason:
        'The occt (OpenCascade.js) three-point arc builder throws on an arc of radius about 2.5e10 (a 1e-7 bulge over a 10000 chord), which occt-wasm builds.',
    },
    // -----------------------------------------------------------------------
    // modifierFns.test.ts
    // -----------------------------------------------------------------------
    'modifierFns.defeatureFilletFace': {
      kind: 'not-implemented',
      reason:
        'The occt (OpenCascade.js) adapter has no defeature binding and raises UnsupportedKernelOperationError.',
    },
    'modifierFns.edgeTreatmentFailedEdges': {
      kind: 'not-implemented',
      reason:
        'Only occt-wasm 5.8+ names the edges a fillet or chamfer failed on; this kernel reports FILLET_FAILED / CHAMFER_FAILED without metadata.failedEdges.',
    },
    'chamferAngle.perEdge': {
      kind: 'not-implemented',
      reason:
        'The deprecated opencascade.js adapter has no per-edge distance-angle chamfer (no chamferDistAngles): chamfer returns UNSUPPORTED_CAPABILITY unless every edge takes the same { distance, angle }.',
    },
    'chamferAngle.faceHistory': {
      kind: 'not-implemented',
      reason:
        'The deprecated opencascade.js adapter reports no face history for a distance-angle chamfer (no chamferDistAnglesWithHistory), so only face origins carry over, matched by hash and geometry; face tags and colors are lost.',
    },
    'stepConfigFns.units': {
      kind: 'not-implemented',
      reason:
        'In this opencascade.js build exportSTEPConfigured fails ("null function or function signature mismatch") and exportSTEPAssembly calls a missing STEPCAFControl_Writer.Write_1.',
    },
    'stepConfigFns.schema': {
      kind: 'not-implemented',
      reason:
        'In this opencascade.js build exportSTEPConfigured fails ("null function or function signature mismatch"), and the adapter passes schema to write.step.schema unmapped.',
    },
    'modifierFns.removeFaces': {
      kind: 'not-implemented',
      reason:
        'Same missing defeature binding as modifierFns.defeatureFilletFace: removeFaces returns UNSUPPORTED_CAPABILITY.',
    },
    // -----------------------------------------------------------------------
    // importFns.test.ts / kernel-ops.test.ts
    // -----------------------------------------------------------------------
    'importFns.stlImport': {
      kind: 'not-implemented',
      reason:
        'occt (OpenCascade.js) StlAPI_Reader.Read returns no shape, so importSTL yields Err; occt-wasm 3.4.0 and brepkit import STL correctly',
    },
    'meshFns.igesExport': {
      kind: 'not-implemented',
      reason:
        'This opencascade.js build has no IGESControl_Writer, so exportIGES returns IGES_EXPORT_FAILED.',
    },
    'principalBoxFns.inertia': {
      kind: 'not-implemented',
      reason:
        'gp_Mat is not bound in the brepjs-opencascade WASM build, so GProp_GProps.MatrixOfInertia() throws an UnboundTypeError; the adapter has no inertia() and principalBoundingBox returns UNSUPPORTED.',
    },
    // -----------------------------------------------------------------------
    // brepkit-only suites (descBk pattern)
    // -----------------------------------------------------------------------
    brepkitSketchArc: {
      kind: 'not-implemented',
      reason: 'Sketch arc entity and constraints are brepkit-only features',
    },
    brepkitOffsetV2: {
      kind: 'not-implemented',
      reason: 'offsetSolidV2 (intersection-based offset engine) is brepkit-only',
    },
    brepkitBooleanEdgeCases: {
      kind: 'not-implemented',
      reason: 'GFA hardening edge cases are brepkit-specific boolean tests',
    },
    brepkitExtended: {
      kind: 'not-implemented',
      reason:
        'Extended I/O, advanced modeling, validation, point classification, mesh boolean, batch execution are brepkit-only (occt-wasm >= 3.7.0 also has arena checkpoint/releaseSince — covered in wasmArenaDisposal.test.ts)',
    },
    gltfRoundTrip: {
      kind: 'not-implemented',
      reason: 'GLB round-trip is brepkit-only (OCCT does not support GLTF export natively)',
    },

    // -----------------------------------------------------------------------
    // draftFns.test.ts -- brepkit-only draft operations
    // -----------------------------------------------------------------------
    'draftFns.brepkitUniform': {
      kind: 'not-implemented',
      reason:
        'brepkit draft operations use brepkit-native API; OCCT needs WASM rebuild with BRepOffsetAPI_DraftAngle',
    },
    'draftFns.brepkitCallback': {
      kind: 'not-implemented',
      reason: 'brepkit draft callback API not available in OCCT',
    },
    'draftFns.brepkitMultiAngle': {
      kind: 'not-implemented',
      reason: 'brepkit multi-angle callback draft rejection not available in OCCT',
    },
    'draftFns.brepkitFinderFn': {
      kind: 'not-implemented',
      reason: 'brepkit draft with FinderFn selection not available in OCCT',
    },
    'draftFns.brepkitNegativeAngle': {
      kind: 'not-implemented',
      reason: 'brepkit negative angle draft not available in OCCT',
    },
    // geometry2d migration: sampled B-spline bridge loses analytic precision
    'sketcher3d.halfEllipseTo': {
      kind: 'skip',
      reason:
        'Sampled B-spline approximation of ellipse arcs has lower precision than native OCCT Geom2d',
    },
    'sketcher3d.ellipseTo': {
      kind: 'skip',
      reason:
        'Sampled B-spline approximation of ellipse arcs has lower precision than native OCCT Geom2d',
    },
    'mateFns.coneAxis': {
      kind: 'not-implemented',
      reason:
        'gp_Cone is not bound in the brepjs-opencascade WASM build, so getSurfaceAxis returns null for cone faces on occt',
    },
  },

  // occt-wasm is near-identical to occt; divergences are tracked via
  // excludeTests in kernelRegistry.ts. Add entries here when specific
  // tests need per-test skipping rather than whole-file exclusion.
  'occt-wasm': {
    // curves.test.ts
    'curves.fullCircleStart': {
      kind: 'skip',
      reason:
        'occt-wasm starts a full circle on its own X axis when it puts the circle on a plane.',
    },
    // ---------------------------------------------------------------------
    // modifierFns.test.ts
    // ---------------------------------------------------------------------
    'modifierFns.filletRadiusToZero': {
      kind: 'not-implemented',
      reason:
        "occt-wasm's fillet entry points (filletRadii, filletRadiiWithHistory) refuse a radius of 0, so fillet with a radius that runs to 0 returns UNSUPPORTED_CAPABILITY. Its single-edge filletVariable builds one: variableFillet rounding a 40 mm box edge from 4 to 0 measures 23951.389.",
    },
    // ---------------------------------------------------------------------
    // booleanFns.test.ts — occt-wasm fuse ignores the simplify option
    // ---------------------------------------------------------------------
    'booleanFns.pairwiseSimplifyFaceMerge': {
      kind: 'skip',
      reason:
        'occt-wasm fuse does not apply the simplify option (no SimplifyResult); only the occt (opencascade.js) kernel merges coplanar faces, so the fused solid face count is unchanged by simplify:true.',
    },
    // ---------------------------------------------------------------------
    // Raw-OCCT-API tests: exercise the Emscripten `oc` object (gp_Vec,
    // TopoDS_*, FS.readFile, raw BREP) that occt-wasm does not expose by
    // design. Same class brepkit skips; not a geometry-parity gap.
    // ---------------------------------------------------------------------
    occtBoundary: {
      kind: 'not-implemented',
      reason: 'toKernelVec / fromKernelVec are raw-OCCT boundary helpers; occt-wasm has no `oc`',
    },
    disposal: {
      kind: 'not-implemented',
      reason: 'createHandle tests wrap raw `oc` shapes; occt-wasm exposes no raw `oc` instance',
    },
    'meshFns.stepReadError': {
      kind: 'not-implemented',
      reason: 'Patches oc.FS.readFile — OCCT Emscripten FS API not exposed by occt-wasm',
    },
    'meshFns.igesExport': {
      kind: 'not-implemented',
      reason:
        'occt-wasm is built without an IGES translator: exportIGES returns UNSUPPORTED_CAPABILITY.',
    },
    'meshFns.meshDeflection': {
      kind: 'not-implemented',
      reason: 'STL read-error test patches oc.FS.readFile — not exposed by occt-wasm',
    },
    'cast.garbageInput': {
      kind: 'not-implemented',
      reason: 'BREP garbage-input test uses raw `oc` API; occt-wasm exposes no raw `oc`',
    },
    'geometry.findCurveType': {
      kind: 'not-implemented',
      reason: 'Test feeds raw oc.GeomAbs_CurveType enums; getKernel().curveType works on occt-wasm',
    },
    multiSweepFns: {
      kind: 'not-implemented',
      reason: 'Test builds sections via raw `oc` (gp_Circ_2/BRepBuilderAPI_MakeEdge); no `oc`',
    },
    // ---------------------------------------------------------------------
    // Already divergent on `occt` too: the sampled B-spline 2D bridge loses
    // analytic precision vs native Geom2d (see the `occt` entries above).
    // ---------------------------------------------------------------------
    'sketcher3d.halfEllipseTo': {
      kind: 'skip',
      reason:
        'Sampled B-spline approximation of ellipse arcs is lower-precision than native Geom2d',
    },
    'sketcher3d.ellipseTo': {
      kind: 'skip',
      reason:
        'Sampled B-spline approximation of ellipse arcs is lower-precision than native Geom2d',
    },
    brepkitSketchArc: {
      kind: 'not-implemented',
      reason: 'Sketch arc entity and constraints are brepkit-only features',
    },
    'draftFns.brepkitMultiAngle': {
      kind: 'not-implemented',
      reason:
        'Asserts brepkit rejects several draft angles in one call; occt-wasm drafts each face at its own angle',
    },
  },
};

// ---------------------------------------------------------------------------
// Lookup helpers
// ---------------------------------------------------------------------------

/**
 * Look up a divergence entry for a given key and kernel.
 * Returns `undefined` if no divergence is registered.
 */
export function getDivergence(
  key: string,
  kernelId: string = currentKernelId
): Divergence | undefined {
  return divergences[kernelId]?.[key];
}

/**
 * Look up a tolerance divergence. Returns `undefined` if the divergence
 * exists but is not of kind `'tolerance'`, or if no divergence is registered.
 */
export function getToleranceFor(
  key: string,
  kernelId: string = currentKernelId
): ToleranceDivergence | undefined {
  const div = getDivergence(key, kernelId);
  return div?.kind === 'tolerance' ? (div as ToleranceDivergence) : undefined;
}

/**
 * Return the full divergence map (all kernels).
 */
export function getAllDivergences(): DivergenceMap {
  return divergences;
}

/**
 * Returns `true` if the given key is registered as `not-implemented` or `skip`
 * for the specified kernel, meaning the entire suite/test should be skipped.
 */
export function shouldSkipSuite(key: string, kernelId: string = currentKernelId): boolean {
  const div = getDivergence(key, kernelId);
  return div?.kind === 'not-implemented' || div?.kind === 'skip';
}

/**
 * Skip the current test if a divergence with kind `not-implemented` or `skip`
 * is registered for the given key and kernel.
 *
 * For `tolerance` and `topology-differs` divergences this is a no-op --
 * the test still runs; the divergence is informational only.
 */
export function skipIfDiverges(
  ctx: TestContext,
  key: string,
  kernelId: string = currentKernelId
): void {
  if (shouldSkipSuite(key, kernelId)) {
    ctx.skip();
  }
}

// ---------------------------------------------------------------------------
// Cross-kernel comparison helpers
// ---------------------------------------------------------------------------

/**
 * Assert a value is close to expected within tolerance.
 * Supports both relative and absolute tolerance.
 */
export function expectClose(actual: number, expected: number, relTol = 1e-4, absTol = 1e-10): void {
  const diff = Math.abs(actual - expected);
  const tol = Math.max(absTol, Math.abs(expected) * relTol);
  expect(diff).toBeLessThanOrEqual(tol);
}

/**
 * Compare values from two kernels and assert they agree within tolerance.
 */
export function expectKernelsAgree(
  valA: number,
  valB: number,
  label: string,
  relTol = 1e-4,
  absTol = 1e-10
): void {
  const diff = Math.abs(valA - valB);
  const ref = Math.max(Math.abs(valA), Math.abs(valB));
  const tol = Math.max(absTol, ref * relTol);
  expect(
    diff,
    `Cross-kernel disagreement on ${label}: OCCT=${valA}, brepkit=${valB}, diff=${diff}, tol=${tol}`
  ).toBeLessThanOrEqual(tol);
}
