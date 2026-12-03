import assert from 'node:assert/strict';
import { BimDocument, type ProjectSpec } from 'brepjs-bim';
import { authoring } from 'brepjs-bim/authoring';
import { toIfc } from 'brepjs-bim/ifc';
import { familiesToBim } from 'brepjs-bim/families';
import { parseIdsXml } from 'brepjs-bim/ids';
import { parseBcfFiles } from 'brepjs-bim/bcf';
import { deriveCobieModel } from 'brepjs-bim/cobie';
// @ts-expect-error -- IFC functions belong to the IFC entrypoint.
export type Removed = typeof import('brepjs-bim').toIfc;

using doc = new BimDocument();
const project: ProjectSpec = { name: 'Consumer' };
assert(doc.init(project).ok);
assert(authoring(doc).addStorey({ name: 'Ground', elevation: 0 }).ok);
assert.equal(typeof toIfc, 'function');
assert.equal(typeof familiesToBim, 'function');
assert.equal(parseIdsXml('').ok, false);
assert.equal(parseBcfFiles(new Map()).ok, false);
assert.equal(deriveCobieModel(doc).floor.length, 1);
