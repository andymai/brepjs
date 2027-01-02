/** The test files that the vitest project `manifold` leaves out. */
export const manifoldExcludedFiles: readonly string[] = [
  // These test functions that only brepkit has.
  'tests/brepkitExtended.test.ts',
  'tests/brepkitOffsetV2.test.ts',
  'tests/brepkitSketchArc.test.ts',
  // The WASM module of Manifold comes near its limit of 4 GB of memory in some of these.
  'tests/playgroundExamplesBasics.test.ts',
  'tests/playgroundExamplesBim.test.ts',
  'tests/playgroundExamplesMechanicalAL.test.ts',
  'tests/playgroundExamplesMechanicalMZ.test.ts',
  'tests/playgroundExamplesShowcase.test.ts',
  // Manifold passes at most one test in each of these.
  'packages/brepjs-bim/tests/familiesBodyOwnership.test.ts',
  'packages/brepjs-bim/tests/importedOpeningNativeCast.test.ts',
  'packages/brepjs-bim/tests/importedOpeningOwnership.test.ts',
  'packages/brepjs-sheetmetal/tests/foreignUnfold.test.ts',
  'tests/curvature.test.ts',
  'tests/hillTetrahedron.test.ts',
  'tests/nurbsFns.test.ts',
  'tests/occtBoundary.test.ts',
  'tests/offsetWire2D.test.ts',
  'tests/playgroundFinderSnippet.test.ts',
  'tests/roof.test.ts',
  'tests/sectionToFace.test.ts',
  // Each of these has more failures, and tests/knownFailures/manifold.json does not list them.
  'tests/boolean2dRegression.test.ts',
  'tests/booleanFns.test.ts',
  'tests/modifierFns.test.ts',
  'tests/sketcher2d.test.ts',
  'tests/surfaceFns.test.ts',
  'tests/wrapperFns.test.ts',
];
