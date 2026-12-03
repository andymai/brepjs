import { mkdirSync, writeFileSync } from 'node:fs';
import { init, unwrap, csg } from 'brepjs';
import { resolve } from 'brepjs-families';
import { familiesToBim } from 'brepjs-bim/families';
import { toIfc } from 'brepjs-bim/ifc';
import model from '../src/main.tsx';

await init();
const tree = resolve(model);
using evaluator = new csg.Evaluator();
const projected = unwrap(
  familiesToBim(tree, {
    project: { name: 'brepjs-app', projectId: 'brepjs-app' },
    bodyEvaluator: evaluator,
  })
);
using bim = projected.model;
const bytes = unwrap(await toIfc(bim, { applicationName: 'brepjs-app', applicationVersion: '0' }));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/model.ifc', Buffer.from(bytes));
console.log(`wrote dist/model.ifc (${projected.idByKeyPath.size} elements)`);
