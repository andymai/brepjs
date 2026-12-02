// Authors a small but representative IFC4 building with brepjs-bim and writes it
// to examples/sample-building.ifc. The output is the fixture validated by an
// independent toolchain (IfcOpenShell) in scripts/validateIfc.py — see
// VALIDATION.md. Run: `node examples/sampleBuilding.mjs`.
//
// Importing 'brepjs/quick' initialises the OCCT-WASM kernel (top-level await)
// before any geometry is built; brepjs-bim shares that same kernel singleton.
import 'brepjs/quick';
import { unwrap } from 'brepjs';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { BimDocument } from 'brepjs-bim';
import { toIfcValidated } from 'brepjs-bim/ifc';
import { authoring } from 'brepjs-bim/authoring';

const outFile =
  process.argv[2] ?? resolve(dirname(fileURLToPath(import.meta.url)), 'sample-building.ifc');

/**
 * @template T
 * @param {import('brepjs').Result<T, import('brepjs-bim').BimError>} result
 * @param {string} label
 * @returns {T}
 */
function expect(result, label) {
  if (!result.ok) throw new Error(`${label} failed: ${result.error.code} ${result.error.message}`);
  return result.value;
}

const model = new BimDocument();
model.init({
  name: 'brepjs-bim Sample Office',
  crs: {
    name: 'EPSG:25832',
    geodeticDatum: 'ETRS89',
    mapProjection: 'UTM',
    mapZone: '32N',
    eastings: 400000,
    northings: 5700000,
  },
});

// Spatial structure: project → site → building → two storeys.
const project = model.getProject();
const create = authoring(model);
const siteId = unwrap(create.addSite({ name: 'Riverside Plot' }));
const buildingId = unwrap(create.addBuilding({ name: 'Office Block A' }));
const groundId = unwrap(create.addStorey({ name: 'Ground Floor', elevation: 0 }));
const firstId = unwrap(create.addStorey({ name: 'First Floor', elevation: 3200 }));
if (project) model.aggregate(project.localId, siteId);
unwrap(model.aggregate(siteId, buildingId));
unwrap(model.reparent(buildingId, siteId, 'KEEP_LOCAL'));
unwrap(model.aggregate(buildingId, groundId));
unwrap(model.reparent(groundId, buildingId, 'KEEP_LOCAL'));
unwrap(model.aggregate(buildingId, firstId));
unwrap(model.reparent(firstId, buildingId, 'KEEP_LOCAL'));

// A 6 m × 4 m room on the ground floor: four perimeter walls.
const L = 6000;
const W = 4000;
const H = 3000;
const T = 200;
/** @type {Array<Pick<import('brepjs-bim/authoring').WallSpec, 'origin' | 'axisX' | 'length'> & { external: boolean }>} */
const wallDefs = [
  { origin: [0, 0, 0], axisX: [1, 0, 0], length: L, external: true },
  { origin: [L, 0, 0], axisX: [0, 1, 0], length: W, external: true },
  { origin: [L, W, 0], axisX: [-1, 0, 0], length: L, external: true },
  { origin: [0, W, 0], axisX: [0, -1, 0], length: W, external: true },
];
const wallIds = wallDefs.map((d, i) =>
  expect(
    create.addWall({
      length: d.length,
      height: H,
      thickness: T,
      origin: d.origin,
      axisX: d.axisX,
      axisZ: [0, 0, 1],
      materialName: 'Concrete',
      isExternal: d.external,
      loadBearing: true,
      fireRating: 'REI 120',
    }),
    `addWall[${i}]`
  )
);
for (const id of wallIds) {
  unwrap(model.placeIn(id, groundId));
  unwrap(model.reparent(id, groundId, 'KEEP_LOCAL'));
}

const [frontWallId, sideWallId] = wallIds;
if (frontWallId === undefined || sideWallId === undefined)
  throw new Error('Expected perimeter walls');

// A window in the front wall and a door in the side wall.
const windowId = expect(
  create.addWindowAndCutWall({
    width: 1500,
    height: 1200,
    offsetAlongWall: 2250,
    offsetFromFloor: 900,
    wallLocalId: frontWallId,
    materialName: 'Aluminium + Glazing',
    isExternal: true,
    thermalTransmittance: 1.4,
  }),
  'addWindowAndCutWall'
);
const doorId = expect(
  create.addDoorAndCutWall({
    width: 1000,
    height: 2100,
    offsetAlongWall: 1500,
    offsetFromFloor: 0,
    wallLocalId: sideWallId,
    materialName: 'Timber',
    isExternal: true,
    fireRating: 'EI 60',
  }),
  'addDoorAndCutWall'
);
model.placeIn(windowId, groundId);
model.placeIn(doorId, groundId);

// Floor slab + first-floor slab.
const slabGround = expect(
  create.addSlab({
    length: L,
    width: W,
    thickness: 250,
    origin: [0, 0, -250],
    axisX: [1, 0, 0],
    axisZ: [0, 0, 1],
    predefinedType: 'FLOOR',
    materialName: 'Concrete',
    isExternal: false,
    loadBearing: true,
  }),
  'addSlab[ground]'
);
unwrap(model.placeIn(slabGround, groundId));
unwrap(model.reparent(slabGround, groundId, 'KEEP_LOCAL'));
const slabFirst = expect(
  create.addSlab({
    length: L,
    width: W,
    thickness: 250,
    origin: [0, 0, H],
    axisX: [1, 0, 0],
    axisZ: [0, 0, 1],
    predefinedType: 'FLOOR',
    materialName: 'Concrete',
    loadBearing: true,
  }),
  'addSlab[first]'
);
unwrap(model.placeIn(slabFirst, firstId));
unwrap(model.reparent(slabFirst, firstId, 'KEEP_LOCAL'));

// Two structural columns.
/** @type {Array<[number, number]>} */
const columnPositions = [
  [1000, 1000],
  [L - 1000, W - 1000],
];
for (const [cx, cy] of columnPositions) {
  const col = expect(
    create.addColumn({
      height: H,
      profile: { kind: 'RECTANGULAR', width: 300, height: 300 },
      origin: [cx, cy, 0],
      axisX: [1, 0, 0],
      axisZ: [0, 0, 1],
      materialName: 'Steel',
      loadBearing: true,
    }),
    'addColumn'
  );
  unwrap(model.placeIn(col, groundId));
  unwrap(model.reparent(col, groundId, 'KEEP_LOCAL'));
}

// Uniclass classification on the external walls.
model.addClassification(
  {
    system: 'Uniclass 2015',
    code: 'EF_25_10',
    description: 'Walls',
  },
  wallIds
);

const result = await toIfcValidated(model, {
  applicationName: 'brepjs-bim',
  applicationVersion: '0.1.0',
  organizationName: 'brepjs',
  author: { givenName: 'Andy', familyName: 'Aragon' },
  ifcSchema: 'IFC4',
  mvdViewDefinition: 'CoordinationView',
});

if (!result.ok) {
  const detail = Array.isArray(result.error.cause)
    ? '\n' + result.error.cause.map((d) => `  - ${d.code}: ${d.message}`).join('\n')
    : '';
  throw new Error(`toIfcValidated failed: ${result.error.code} ${result.error.message}${detail}`);
}

const { bytes, report } = result.value;
await writeFile(outFile, bytes);

const errors = report.issues.filter((i) => i.severity === 'error');
const warnings = report.issues.filter((i) => i.severity === 'warning');
console.log(`Wrote ${outFile} (${bytes.byteLength} bytes)`);
console.log(`Internal self-validation: ${errors.length} errors, ${warnings.length} warnings`);
for (const i of report.issues) console.log(`  [${i.severity}] ${i.code}: ${i.message}`);
if (errors.length > 0) process.exitCode = 1;

model[Symbol.dispose]();
