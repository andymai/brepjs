// Generate IFC from this checkout and compare the public import with authored data.
// Run after building brepjs, brepjs-families, and brepjs-bim.
import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import 'brepjs/quick';
import { IFCLABEL } from 'web-ifc';
import {
  box,
  clone,
  csg,
  cut,
  getSolids,
  getVertices,
  vertexPosition,
  rotate,
  translate,
  unwrap,
} from 'brepjs';
import { el, family, resolve, tTranslate } from 'brepjs-families';
import {
  BimDocument,
  deriveIfcGuidSync,
  familiesToBim,
  authoring,
  toIfcValidated,
  fromIfc,
  disposeImportedModel,
} from 'brepjs-bim';

const output = process.argv[2];
if (!output) throw Error('Pass an output directory for the IFC, expectations, and receipt.');
await mkdir(output, { recursive: true });
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const bundleHash = sha256(await readFile(new URL(import.meta.resolve('brepjs-bim'))));
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (process.argv[3] && !['bridge', 'building', 'members'].includes(process.argv[3]))
  throw Error('Unknown exchange fixture');
const frame = { origin: [0, 0, 0], axisX: [1, 0, 0], axisZ: [0, 0, 1] };
const placement = (relativeTo, changes = {}) => ({
  kind: 'LOCAL_FRAME',
  relativeTo,
  frame: { ...frame, ...changes },
});
const group = 'ExchangeProperties';
const material = 'Galvanised steel';
const color = { name: 'Safety orange', r: 1, g: 0.4, b: 0, transparency: 0.1 };
const reference = (edition) => ({
  system: 'Fixture classification',
  source: 'Example publisher',
  edition,
  editionDate: edition + '-01-01',
  location: 'https://example.org/class/' + edition,
  code: 'B.1',
  description: 'Panel',
  referenceLocation: 'https://example.org/class/' + edition + '/B.1',
  parent: { code: 'B', description: 'Equipment' },
});
const editions = ['2024', '2025'];
const key = (doc, ref) => unwrap(doc.record(ref)).guid;
const eta = (a, b, tolerance) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tolerance, a + ' vs ' + b);
const bbox = (b) => [b.xMin, b.yMin, b.zMin, b.xMax, b.yMax, b.zMax];

const fixtureCrs = {
  name: 'EPSG:25832',
  eastings: 401200,
  northings: 5701500,
  geodeticDatum: 'ETRS89',
  mapProjection: 'UTM',
  mapZone: '32N',
};

function hierarchy(doc, kind) {
  const a = authoring(doc);
  const project = unwrap(
    doc.init({
      name: 'Exchange ' + kind,
      projectId: 'exchange-' + kind,
      crs: fixtureCrs,
    })
  );
  const site = unwrap(
    a.addSite(
      { name: 'Site', origin: [7200000, 4900000, 2500], axisX: [0, 1, 0], axisZ: [0, 0, 1] },
      { stableKey: 'site' }
    )
  );
  const args = [
    { name: kind, origin: [300, 50, 10], axisX: [0.6, -0.8, 0], axisZ: [0, 0, 1] },
    { placementParent: site, stableKey: 'facility' },
  ];
  const facility = unwrap(kind === 'Bridge' ? a.addBridge(...args) : a.addBuilding(...args));
  const options = { placementParent: facility, stableKey: 'part' };
  const part = unwrap(
    kind === 'Bridge'
      ? a.addBridgePart({ name: 'Deck', usageType: 'REGION', predefinedType: 'DECK' }, options)
      : a.addStorey({ name: 'Ground', elevation: 0 }, options)
  );
  for (const [parent, child] of [
    [project, site],
    [site, facility],
    [facility, part],
  ])
    unwrap(doc.aggregate(parent, child));
  return { facility, part };
}

function remember(doc, ref, parent, container, details) {
  const bounds = bbox(unwrap(doc.bounds(ref, 'WORLD')).bounds);
  return {
    guid: key(doc, ref),
    placementParent: key(doc, parent),
    container: key(doc, container),
    bounds,
    matrix: [...unwrap(doc.frame(ref, 'WORLD')).frame.matrix],
    volume: unwrap(doc.materialVolume(ref)),
    ...details,
  };
}

function define(doc, name, category, role) {
  return unwrap(
    doc.defineType({
      definitionKey: name,
      category,
      name,
      role,
      properties: { [group]: { Finish: 'Factory finish' } },
      classifications: editions.map(reference),
    })
  );
}

function probes(doc, facility, part) {
  const expected = [];
  for (const [category, role] of [
    ['SIGN', 'PICTORAL'],
    ['MEMBER', 'BRACE'],
  ]) {
    const type = define(doc, category + ' definition', category, role);
    for (const count of [1, 2]) {
      const tag = category + '-' + count;
      const solids = [box(100, 40, 5)];
      if (count === 2) {
        using blank = box(30, 40, 5);
        using turned = rotate(blank, 90, { axis: [0, 0, 1], at: [10, 0, 0] });
        solids.push(translate(turned, [160, 20, 3]));
      }
      const ref = unwrap(
        doc.addAuthoredBody({
          category,
          stableKey: tag,
          solids,
          placement: placement(facility, { origin: [count * 50, 250, 80], axisZ: [0, -0.6, 0.8] }),
          definitionKey: type.definitionKey,
          role,
          metadata: { name: tag, description: 'Delivery sample', tag },
          properties: { [group]: { Finish: 'Field finish' } },
        })
      );
      unwrap(doc.assignContainer(ref, part));
      unwrap(doc.addMaterial({ materialName: material }, [ref]));
      for (const edition of editions) unwrap(doc.addClassification(reference(edition), [ref]));
      if (count === 2) unwrap(doc.setSurfaceStyle(ref, color));
      expected.push(
        remember(doc, ref, facility, part, {
          category,
          role,
          type: type.guid,
          count,
          tag,
          material,
          editions,
          finish: 'Field finish',
          styled: count === 2,
          itemBoxes: [
            [0, 0, 0, 100, 40, 5],
            [130, 10, 3, 170, 40, 8],
          ].slice(0, count),
        })
      );
    }
  }
  return expected;
}

function roofAndBeam(doc, part) {
  // A thin L-shaped panel has a through-hole at [30,20] and a notch at [80,60].
  using panel = box(100, 80, 0.75);
  using tool = box(20, 20, 4);
  using aperture = translate(tool, [20, 10, -1]);
  using corner = translate(tool, [80, 60, -1]);
  using holed = unwrap(cut(panel, aperture));
  using notched = unwrap(cut(holed, corner));
  assert.equal(getSolids(notched).length, 1);
  const roofBody = unwrap(clone(getSolids(notched)[0]));
  const { roof, opening } = unwrap(
    authoring(doc).addRoofWithOpening({
      stableKey: 'thin-roof',
      solids: [roofBody],
      placement: placement(part, { origin: [10, 40, 20], axisZ: [0, -0.6, 0.8] }),
      opening: {
        slot: 'skylight',
        frame: { ...frame, origin: [30, 20, 0] },
        definition: { kind: 'ROOF_OPENING', sizeX: 20, sizeY: 20, depth: 0.75 },
      },
    })
  );
  unwrap(doc.assignContainer(roof, part));
  const roofType = define(doc, 'Panel roof', 'ROOF', 'FLAT_ROOF');
  unwrap(doc.assignType(roof, roofType.definitionKey));
  const r = remember(doc, roof, part, part, {
    category: 'ROOF',
    count: 1,
    opening: key(doc, opening),
    openingMatrix: [...unwrap(doc.frame(opening, 'WORLD')).frame.matrix],
    role: roofType.role,
    type: roofType.guid,
    localSamples: [
      [0, 0, 0],
      [0, 0, 0.75],
      [20, 10, 0],
      [40, 30, 0.75],
      [80, 60, 0.75],
      [100, 60, 0],
    ],
  });
  eta(r.volume, (8000 - 400 - 400) * 0.75, 0.001);
  const points = [
    [0, 0],
    [-120, 0],
    [-100, 20],
    [-100, 180],
    [0, 160],
  ];
  const beam = unwrap(
    authoring(doc).addBeam(
      {
        length: 600,
        origin: [1000, 2000, 3000],
        axisX: [1, 0, 0],
        axisZ: [0, 0, 1],
        materialName: 'Steel',
        profile: { kind: 'ARBITRARY_CLOSED', points },
      },
      { stableKey: 'asymmetric-beam' }
    )
  );
  unwrap(doc.reparent(beam, part, 'KEEP_LOCAL'));
  unwrap(doc.assignContainer(beam, part));
  return [
    r,
    remember(doc, beam, part, part, {
      category: 'BEAM',
      count: 1,
      localSamples: [0, 600].flatMap((s) => points.map(([u, v]) => [s, u, v])),
    }),
  ];
}

const Member = family(
  'QualificationMember',
  ({ index }) => el('Box', { size: [20, 30, 40], transform: [tTranslate([100 * index, 0, 0])] }),
  {
    semantics: ({ index }) => {
      const tag = 'M-' + index;
      const name = index % 2 === 0 ? 'Type A' : 'Type B';
      return {
        kind: 'occurrence',
        category: 'MEMBER',
        role: 'BRACE',
        metadata: { name: tag, tag, ...(index === 0 && { description: 'Delivery sample' }) },
        definition: {
          key: name,
          name,
          role: 'BRACE',
          propertySets: { [group]: { Finish: 'Factory finish' } },
          classifications: editions.map(reference),
        },
        ...(index === 0 && { classifications: [reference(editions[0])] }),
        propertySets: { [group]: { Finish: tag } },
      };
    },
  }
);
function repeatedFamily() {
  using evaluator = new csg.Evaluator();
  const storey = family('Ground', ({ children }) => el('Group', {}, children), {
    archetype: 'storey',
  });
  const children = Array.from({ length: 100 }, (_, index) => Member({ index, key: 'M-' + index }));
  const { model, idByKeyPath } = unwrap(
    familiesToBim(resolve(storey({ key: 'ground', children })), {
      project: { name: 'Exchange Building', projectId: 'exchange-Building', crs: fixtureCrs },
      bodyEvaluator: evaluator,
    })
  );
  try {
    const guid = (domain, key) =>
      deriveIfcGuidSync(domain + ':' + JSON.stringify(['exchange-Building', key]));
    const part = guid('keyed', 'ground');
    const rows = children.map((_, index) => {
      const tag = 'M-' + index,
        x = 100 * index;
      const identity = guid('keyed', 'ground/' + tag);
      assert.equal(key(model, idByKeyPath.get('ground/' + tag)), identity);
      return {
        guid: identity,
        placementParent: part,
        container: part,
        category: 'MEMBER',
        count: 1,
        role: 'BRACE',
        type: guid('definition', index % 2 === 0 ? 'Type A' : 'Type B'),
        tag,
        finish: tag,
        editions: index === 0 ? [editions[0]] : [],
        volume: 24000,
        bounds: [x, 0, 0, x + 20, 30, 40],
        matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1],
      };
    });
    return { model, rows };
  } catch (error) {
    model[Symbol.dispose]();
    throw error;
  }
}

function checkFinish(product, value) {
  const pset = product.psets.find((p) => p.name === group);
  assert.equal(pset?.properties.Finish, value);
  assert.equal(pset?.measureTypes.Finish, IFCLABEL);
}

function checkClassifications(associations, expectedEditions) {
  const actual = associations
    .map(({ system, references }) => ({
      system: system.name,
      source: system.source,
      edition: system.edition,
      editionDate: system.editionDate,
      location: system.location,
      references: references.map((r) => [r.code, r.name, r.location]),
    }))
    .sort((a, b) => a.edition.localeCompare(b.edition));
  const expected = expectedEditions.map((edition) => {
    const c = reference(edition);
    return {
      system: c.system,
      source: c.source,
      edition: c.edition,
      editionDate: c.editionDate,
      location: c.location,
      references: [
        [c.code, c.description, c.referenceLocation],
        [c.parent.code, c.parent.description, undefined],
      ],
    };
  });
  assert.deepEqual(actual, expected);
}

function checkRead(model, rows) {
  assert.deepEqual(model.semantics, { completeness: 'COMPLETE', diagnostics: [] });
  assert.deepEqual(
    model.diagnostics.issues.filter((issue) => issue.severity === 'error'),
    []
  );
  const byGuid = new Map(model.elements.map((e) => [e.guid, e]));
  const spatial = new Map();
  function addSpatial(node) {
    spatial.set(node.guid, node);
    node.children.forEach(addSpatial);
  }
  addSpatial(model.spatialTree);
  assert.deepEqual(
    model.elements
      .filter((e) => e.category === 'OPENING')
      .map((e) => e.guid)
      .sort(),
    rows.flatMap((r) => (r.opening ? [r.opening] : [])).sort()
  );
  const physical = model.elements.filter((e) => e.category !== 'OPENING');
  assert.deepEqual(physical.map((e) => e.guid).sort(), rows.map((r) => r.guid).sort());
  const styles = new Map(model.styles.map((s) => [s.itemExpressId, s.surfaces]));
  for (const row of rows) {
    const e = byGuid.get(row.guid);
    assert.equal(e?.category, row.category);
    assert.equal(e.geometry.completeness, 'COMPLETE');
    assert.equal(e.geometry.items.length, row.count);
    assert.ok(e.geometry.items.every((x) => x.kind === 'SOLID'));
    bbox(e.geometry.bounds).forEach((v, i) => eta(v, row.bounds[i], 0.02));
    eta(e.geometry.volumeMm3, row.volume, Math.max(0.05, row.volume * 1e-6));
    e.placement.worldMatrix.forEach((v, i) => eta(v, row.matrix[i], 0.00001));
    assert.equal(
      e.placement.parentPlacementExpressId,
      spatial.get(row.placementParent).placement.expressId
    );
    assert.equal(e.spatialStructureExpressId, spatial.get(row.container).expressId);
    if (row.itemBoxes) {
      e.geometry.items.forEach((item, index) => {
        const vertices = item.solids.flatMap((s) => getVertices(s).map(vertexPosition));
        const m = row.matrix;
        // Rigid inverse: project each World offset onto the three authored basis vectors.
        const local = vertices.map((v) =>
          [0, 4, 8].map((j) => [0, 1, 2].reduce((sum, k) => sum + (v[k] - m[12 + k]) * m[j + k], 0))
        );
        const limits = [Math.min, Math.max].flatMap((extreme) =>
          [0, 1, 2].map((k) => extreme(...local.map((v) => v[k])))
        );
        limits.forEach((v, k) => eta(v, row.itemBoxes[index][k], 0.02));
      });
    }
    if (row.localSamples) {
      const vertices = e.geometry.solids.flatMap((solid) => getVertices(solid).map(vertexPosition));
      for (const [x, y, z] of row.localSamples) {
        const m = row.matrix;
        const target = [0, 1, 2].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
        assert.ok(
          vertices.some((v) => Math.hypot(...v.map((c, i) => c - target[i])) <= 0.02),
          'missing World surface vertex: ' + target
        );
      }
    }
    const type = model.types.get(e.typeExpressId);
    assert.equal(type?.guid, row.type);
    if (type) {
      checkFinish(type, 'Factory finish');
      checkClassifications(type.classifications, editions);
    }
    if (row.finish) checkFinish(e, row.finish);
    if (row.role) assert.equal(e.predefinedType, row.role);
    if (row.tag) assert.equal(e.tag, row.tag);
    if (row.material) assert.equal(e.material?.name, row.material);
    checkClassifications(e.classifications, row.editions ?? []);
    for (const item of e.geometry.items) {
      const surfaces = styles.get(item.expressId);
      if (row.styled) {
        assert.equal(surfaces?.length, 1);
        for (const [field, value] of Object.entries(color)) assert.equal(surfaces[0][field], value);
      } else assert.equal(surfaces, undefined);
    }
    if (row.opening) {
      const opening = byGuid.get(row.opening);
      assert.deepEqual(e.voidedBy, [opening.expressId]);
      assert.equal(opening.placement.parentPlacementExpressId, e.placement.expressId);
      opening.placement.worldMatrix.forEach((v, i) => eta(v, row.openingMatrix[i], 0.00001));
    }
  }
}

for (const [name, kind, schema] of [
  ['bridge', 'Bridge', 'IFC4X3'],
  ['building', 'Building', 'IFC4X3'],
  ['members', 'Building', 'IFC4'],
]) {
  if (process.argv[3] && name !== process.argv[3]) continue;
  const readReceipt = join(output, name + '.read.json');
  await rm(readReceipt, { force: true });
  const repeated = name === 'members' ? repeatedFamily() : undefined;
  using document = repeated?.model ?? new BimDocument();
  const rows =
    repeated?.rows ??
    (() => {
      const { facility, part } = hierarchy(document, kind);
      return [...probes(document, facility, part), ...roofAndBeam(document, part)];
    })();
  const { bytes, report } = unwrap(
    await toIfcValidated(document, {
      applicationName: 'Exchange qualification',
      applicationVersion: '1',
      ifcSchema: schema,
      requireStableKeys: true,
      typePolicy: name === 'members' ? 'REQUIRE_EXPLICIT' : 'PRESERVE',
    })
  );
  assert.deepEqual(
    report.issues.filter((i) => i.severity === 'error'),
    []
  );
  await writeFile(join(output, name + '.ifc'), bytes);
  await writeFile(
    join(output, name + '.json'),
    JSON.stringify({ name, kind, schema, rows, diagnostics: report.issues }, null, 2)
  );
  const model = unwrap(await fromIfc(bytes));
  try {
    assert.equal(model.schemaRelease, schema === 'IFC4X3' ? 'IFC4X3_ADD2' : 'IFC4');
    checkRead(model, rows);
    assert.equal(model.types.size, name === 'members' ? 2 : 3);
  } finally {
    disposeImportedModel(model);
  }
  await writeFile(
    readReceipt,
    JSON.stringify(
      {
        commit,
        node: process.version,
        bundleSha256: bundleHash,
        ifcSha256: sha256(bytes),
        expectationsSha256: sha256(await readFile(join(output, name + '.json'))),
        comparedSubjects: rows.length,
      },
      null,
      2
    )
  );
  console.log(name + ': ' + rows.length + ' authored products compared to public import');
}
