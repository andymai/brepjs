/**
 * Type-checks every playground example's `code` against the brepjs ambient
 * types — the same declarations the Monaco editor injects — using the same
 * compiler options the editor uses.
 *
 * This is the guard that flags an added or modified example whose code would
 * show red squiggles in the playground editor (implicit `any`, a missing
 * method, an argument-type mismatch, …) before it ships.
 *
 * Usage: npx tsx scripts/checkExamples.ts
 */

import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXAMPLES } from '../src/lib/examples/index.ts';
import { buildBrepjsModuleDts } from '../src/lib/ambientModule.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const AMBIENT = resolve(__dirname, '../src/types/brepjs-ambient.d.ts');
const SHEETMETAL_AMBIENT = resolve(__dirname, '../src/types/brepjs-sheetmetal-ambient.d.ts');
const BIM_AMBIENT = resolve(__dirname, '../src/types/brepjs-bim-ambient.d.ts');
const FAMILIES_AMBIENT = resolve(__dirname, '../src/types/brepjs-families-ambient.d.ts');

// Mirror the editor's compiler options (see src/lib/monacoSetup.ts). `lib` is
// omitted so the default lib for the target is used, exactly as Monaco does.
const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  noEmit: true,
  allowJs: true,
  skipLibCheck: true,
};

const MODULE_FILE = '/__brepjs_ambient__.d.ts';
const fileForExample = (id: string) => `/__example__/${id.replace(/[^a-zA-Z0-9]/g, '_')}.ts`;

// Every code snippet to guard: the picker examples plus the docs landing hero's
// hand-maintained `PLAYGROUND_PROGRAM`, which mirrors the gridfinity-bin example
// and is encoded into the hero's "Open in Playground" link — so it must
// type-check against the editor types just like a real example.
const snippets: { id: string; code: string }[] = EXAMPLES.map((ex) => ({
  id: ex.id,
  code: ex.code,
}));

const HERO_VUE = resolve(__dirname, '../../docs/.vitepress/theme/components/CodeCadHero.vue');
const heroProgram = readFileSync(HERO_VUE, 'utf-8').match(
  /const PLAYGROUND_PROGRAM = `([\s\S]*?)`;/
)?.[1];
if (heroProgram === undefined) {
  console.error(
    `Could not find the PLAYGROUND_PROGRAM template literal in ${HERO_VUE}.\n` +
      'If it was renamed or moved, update scripts/checkExamples.ts.'
  );
  process.exit(1);
}
snippets.push({ id: 'docs-hero:PLAYGROUND_PROGRAM', code: heroProgram });

snippets.push({
  id: 'typecheck:occurrence-intent',
  code: `import type { OccurrenceIntent } from 'brepjs-families';
declare function accept(intent: OccurrenceIntent): void;
// @ts-expect-error Property sets must have names and contain scalar values.
accept({kind:'occurrence',category:'MEMBER',propertySets:123});
// @ts-expect-error Classifications require a system and reference.
accept({kind:'occurrence',category:'MEMBER',classifications:[42]});
accept({kind:'occurrence',category:'MEMBER',classifications:[{system:'Plan',code:'M',parent:{code:'A'}}]});
// @ts-expect-error A classification must supply its reference code.
accept({kind:'occurrence',category:'MEMBER',classifications:[{system:'Plan'}]});
// @ts-expect-error Opening frame vectors must have three numeric components.
accept({kind:'occurrence',category:'ROOF',opening:{slot:'s',sizeX:1,sizeY:1,depth:1,frame:{origin:'bad',axisX:[1,0,0],axisZ:[0,0,1]}}});`,
});
snippets.push({
  id: 'typecheck:bim-entrypoints',
  code: `import { RecordRef } from 'brepjs-bim';
import { familiesToBim } from 'brepjs-bim/families';
import type { ResolvedElement } from 'brepjs-families';
// @ts-expect-error -- roofOpening is private to authoring.
import { roofOpening } from 'brepjs-bim/authoring';
// @ts-expect-error -- RecordRef is only exported as a type.
void RecordRef;
declare const tree: ResolvedElement;
const options = { project: { name: 'Demo' } };
familiesToBim(tree, options);
// @ts-expect-error -- Families projection requires a resolved element.
familiesToBim(42, options);`,
});
snippets.push({
  id: 'typecheck:validity-brands',
  code: `import { extrude, polygon, unwrap, type Solid, type Wire } from 'brepjs';
const profile = unwrap(polygon([[0,0,0],[10,0,0],[0,10,0]]));
const solid: Solid = unwrap(extrude(profile, 5));
// @ts-expect-error -- A face is not a wire.
const wire: Wire = profile;
export default [solid, wire];`,
});
snippets.push({
  id: 'typecheck:parameter-types',
  code: `import { defineParams, type NumberParamDef } from 'brepjs';
const { values } = defineParams({
  width: { type: 'number', default: 40, description: 'Width of the plate' },
  bolt: { type: 'choice', default: 'M4', options: ['M4', 'M5'] },
});
export const radius: number = { M4: 2.2, M5: 2.7 }[values.bolt];
export const width: NumberParamDef = { type: 'number', default: 40, description: 'Width of the plate' };
// @ts-expect-error -- The default of a number must be a number.
defineParams({ width: { type: 'number', default: 'x' } });
// @ts-expect-error -- The default of a choice must be one of its options.
defineParams({ bolt: { type: 'choice', default: 'M8', options: ['M4', 'M5'] } });`,
});
snippets.push({
  id: 'typecheck:operation-options',
  code: `import { box, cut, fillet, loft, mesh, transformCopy } from 'brepjs';
const block = box(10, 10, 10);
fillet(block, (edges) => edges, 1, { corners: [] });
// @ts-expect-error -- fillet() has no such option.
fillet(block, (edges) => edges, 1, { nonsense: 3 });
// @ts-expect-error -- cut() has no such option.
cut(block, block, { nonsense: 3 });
// @ts-expect-error -- mesh() has no such option.
mesh(block, { nonsense: 3 });
// @ts-expect-error -- loft() has no such option.
loft([], { nonsense: 3 });
// @ts-expect-error -- transformCopy() needs a composed transform.
transformCopy(block, { nonsense: 3 });`,
});
snippets.push({
  id: 'typecheck:private-names',
  code: `import { Drawing, booleans, isQueueEmpty, type csg } from 'brepjs';
export { booleans, isQueueEmpty };
// @ts-expect-error -- A brand symbol is private.
export { __valid } from 'brepjs';
// @ts-expect-error -- The base type of the parameter types is private.
export type { ParamDefBase } from 'brepjs';
// @ts-expect-error -- The base type of the finders is private.
export type { Finder } from 'brepjs';
// @ts-expect-error -- The base type of the nodes is private in the namespace.
export type NodeBase = csg.IRNodeBase;
// @ts-expect-error -- The type of the key property is private.
export type { WithKey } from 'brepjs-families';
// @ts-expect-error -- The package exports this class only as a type.
new Drawing();`,
});
const virtual = new Map<string, string>();
virtual.set(
  MODULE_FILE,
  buildBrepjsModuleDts(
    readFileSync(AMBIENT, 'utf-8'),
    readFileSync(SHEETMETAL_AMBIENT, 'utf-8'),
    readFileSync(BIM_AMBIENT, 'utf-8'),
    readFileSync(FAMILIES_AMBIENT, 'utf-8')
  )
);
for (const s of snippets) virtual.set(fileForExample(s.id), s.code);

const host = ts.createCompilerHost(OPTIONS, true);
const baseGetSourceFile = host.getSourceFile.bind(host);
host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) => {
  const text = virtual.get(fileName);
  if (text !== undefined) return ts.createSourceFile(fileName, text, languageVersion, true);
  return baseGetSourceFile(fileName, languageVersion, onError, shouldCreate);
};
const baseFileExists = host.fileExists.bind(host);
host.fileExists = (fileName) => virtual.has(fileName) || baseFileExists(fileName);
const baseReadFile = host.readFile.bind(host);
host.readFile = (fileName) => virtual.get(fileName) ?? baseReadFile(fileName);

const program = ts.createProgram([...virtual.keys()], OPTIONS, host);

// Map each snippet's virtual filename back to its id for reporting.
const idByFile = new Map(snippets.map((s) => [fileForExample(s.id), s.id]));

const failures = new Map<string, ts.Diagnostic[]>();
for (const diag of ts.getPreEmitDiagnostics(program)) {
  const file = diag.file?.fileName;
  if (!file || !idByFile.has(file)) continue; // ignore the ambient module file itself
  const id = idByFile.get(file)!;
  const list = failures.get(id) ?? [];
  list.push(diag);
  failures.set(id, list);
}

if (failures.size === 0) {
  console.log(
    `✓ All ${snippets.length} playground snippets (examples, docs hero and declaration checks) type-check cleanly.`
  );
  process.exit(0);
}

console.error(`✗ ${failures.size} playground example(s) have TypeScript errors:\n`);
for (const [id, diags] of failures) {
  console.error(`  ${id}:`);
  for (const diag of diags) {
    const msg = ts.flattenDiagnosticMessageText(diag.messageText, '\n').split('\n')[0];
    const where =
      diag.file && diag.start !== undefined
        ? (() => {
            const { line, character } = diag.file.getLineAndCharacterOfPosition(diag.start);
            return `line ${line + 1}:${character + 1}`;
          })()
        : '';
    console.error(`    - [TS${diag.code}] ${where} ${msg}`);
  }
  console.error('');
}
console.error('Fix the example code (or the brepjs types + `npm run generate-types`) so it');
console.error('type-checks the way it must in the editor.');
process.exit(1);
