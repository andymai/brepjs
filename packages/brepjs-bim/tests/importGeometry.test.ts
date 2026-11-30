import { authoring } from '../src/model/authoring.js';
import { assert, describe, it, expect, beforeAll } from 'vitest';
import * as WebIFC from 'web-ifc';
import { DisposalScope, measureVolume, unwrap } from 'brepjs';
import { initKernel } from '../../../tests/setup.js';
import { BimDocument } from '../src/model/bimDocument.js';
import { toIfc } from '../src/serialize/toIfc.js';
import { SpfReader } from '../src/import/spfReader.js';
import { readBodyItems } from '../src/import/geometryRead.js';
import { emptyReport } from '../src/validation/severity.js';
import type { ValidationIssue } from '../src/validation/severity.js';

beforeAll(async () => {
  await initKernel();
}, 30000);

const META = { applicationName: 'brepjs-bim', applicationVersion: '0.1.0' };

// METRE files: web-ifc reports geometry in metres; scale (metres-per-unit) = 1.0.
// geometryRead converts file units → mm via scale * 1000.
const SCALE_METRE = 1.0;

const WALL = { length: 5000, height: 3000, thickness: 200 } as const;

function buildWallModel(): BimDocument {
  const model = new BimDocument();
  const initResult = model.init({ name: 'Geometry RoundTrip' });
  if (!initResult.ok) throw new Error(initResult.error.message);
  const projectId = initResult.value;
  const siteId = unwrap(authoring(model).addSite({ name: 'Site' }));
  const buildingId = unwrap(authoring(model).addBuilding({ name: 'Building' }));
  const storeyId = unwrap(authoring(model).addStorey({ name: 'L1', elevation: 0 }));
  model.aggregate(projectId, siteId);
  model.aggregate(siteId, buildingId);
  model.aggregate(buildingId, storeyId);

  const wall = authoring(model).addWall({
    length: WALL.length,
    height: WALL.height,
    thickness: WALL.thickness,
    origin: [0, 0, 0],
    axisX: [1, 0, 0],
    axisZ: [0, 0, 1],
    materialName: 'Concrete',
  });
  if (!wall.ok) throw new Error(wall.error.message);
  model.placeIn(wall.value, storeyId);
  return model;
}

const CIRC_COLUMN = { radius: 150, height: 4000 } as const;
const IBEAM = {
  overallWidth: 200,
  overallDepth: 400,
  webThickness: 12,
  flangeThickness: 20,
  length: 6000,
} as const;

function buildCircularColumnModel(): BimDocument {
  const model = new BimDocument();
  const ir = model.init({ name: 'Column RoundTrip' });
  if (!ir.ok) throw new Error(ir.error.message);
  const pid = ir.value;
  const sid = unwrap(authoring(model).addSite({ name: 'Site' }));
  const bid = unwrap(authoring(model).addBuilding({ name: 'Building' }));
  const stid = unwrap(authoring(model).addStorey({ name: 'L1', elevation: 0 }));
  model.aggregate(pid, sid);
  model.aggregate(sid, bid);
  model.aggregate(bid, stid);
  const col = authoring(model).addColumn({
    height: CIRC_COLUMN.height,
    profile: { kind: 'CIRCULAR', radius: CIRC_COLUMN.radius },
    origin: [0, 0, 0],
    axisX: [1, 0, 0],
    axisZ: [0, 0, 1],
    materialName: 'Steel',
  });
  if (!col.ok) throw new Error(col.error.message);
  model.placeIn(col.value, stid);
  return model;
}

function buildIBeamModel(): BimDocument {
  const model = new BimDocument();
  const ir = model.init({ name: 'IBeam RoundTrip' });
  if (!ir.ok) throw new Error(ir.error.message);
  const pid = ir.value;
  const sid = unwrap(authoring(model).addSite({ name: 'Site' }));
  const bid = unwrap(authoring(model).addBuilding({ name: 'Building' }));
  const stid = unwrap(authoring(model).addStorey({ name: 'L1', elevation: 0 }));
  model.aggregate(pid, sid);
  model.aggregate(sid, bid);
  model.aggregate(bid, stid);
  const beam = authoring(model).addBeam({
    length: IBEAM.length,
    profile: {
      kind: 'I_BEAM',
      overallWidth: IBEAM.overallWidth,
      overallDepth: IBEAM.overallDepth,
      webThickness: IBEAM.webThickness,
      flangeThickness: IBEAM.flangeThickness,
    },
    origin: [0, 0, 0],
    axisX: [1, 0, 0],
    axisZ: [0, 0, 1],
    materialName: 'Steel',
  });
  if (!beam.ok) throw new Error(beam.error.message);
  model.placeIn(beam.value, stid);
  return model;
}

async function readFixtureBody(model: BimDocument, ifcClass: number, scope: DisposalScope) {
  using document = model;
  using reader = unwrap(await SpfReader.create(unwrap(await toIfc(document, META))));
  const [productId] = reader.getLinesOfType(ifcClass);
  assert.exists(productId);
  const diagnostics: ValidationIssue[] = [];
  const body = readBodyItems(reader, productId, SCALE_METRE, diagnostics);
  for (const item of body.items) if (item.kind === 'SOLID') scope.register(item.solid);
  return { body, diagnostics };
}

function singleSolidVolume(body: ReturnType<typeof readBodyItems>): number {
  expect(body.items).toHaveLength(1);
  const [item] = body.items;
  assert(item?.kind === 'SOLID');
  return unwrap(measureVolume(item.solid));
}

describe('geometryRead — extruded-solid round-trip', () => {
  it('reconstructs a wall with its original volume', async () => {
    using scope = new DisposalScope();
    const { body } = await readFixtureBody(buildWallModel(), WebIFC.IFCWALL, scope);
    const expected = WALL.length * WALL.height * WALL.thickness;
    expect(singleSolidVolume(body) / expected).toBeCloseTo(1, 3);
  });

  it('produces no error-severity diagnostics for a clean wall reconstruction', async () => {
    using scope = new DisposalScope();
    const { diagnostics } = await readFixtureBody(buildWallModel(), WebIFC.IFCWALL, scope);
    expect(diagnostics.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('returns no Body items for a site without a representation', async () => {
    using scope = new DisposalScope();
    const { body } = await readFixtureBody(buildWallModel(), WebIFC.IFCSITE, scope);
    expect(body.hasBody).toBe(false);
    expect(body.items).toEqual([]);
  });

  it('reconstructs a circular column whose volume matches the 32-gon extrusion', async () => {
    using scope = new DisposalScope();
    const { body } = await readFixtureBody(buildCircularColumnModel(), WebIFC.IFCCOLUMN, scope);
    const n = 32;
    const polyArea = 0.5 * n * CIRC_COLUMN.radius ** 2 * Math.sin((2 * Math.PI) / n);
    expect(singleSolidVolume(body) / (polyArea * CIRC_COLUMN.height)).toBeCloseTo(1, 2);
  });

  it('reconstructs an I-beam whose volume matches the analytic cross-section', async () => {
    using scope = new DisposalScope();
    const { body } = await readFixtureBody(buildIBeamModel(), WebIFC.IFCBEAM, scope);
    const flangeArea = 2 * IBEAM.overallWidth * IBEAM.flangeThickness;
    const webArea = (IBEAM.overallDepth - 2 * IBEAM.flangeThickness) * IBEAM.webThickness;
    expect(singleSolidVolume(body) / ((flangeArea + webArea) * IBEAM.length)).toBeCloseTo(1, 2);
  });

  // emptyReport is imported only to keep the report helper in scope for callers
  // that thread a ValidationReport rather than a raw issue list.
  it('exposes an empty-report helper for diagnostic accumulation', () => {
    expect(emptyReport().issues).toHaveLength(0);
  });
});
