/**
 * Compiles the ```ts examples of apps/docs in strict mode against the types of this repo.
 *
 * An example that imports something, itself or in the setup of its page, is a complete program, so
 * the check compiles it. An example without an import is a fragment, and the check skips it.
 *
 * Markers (in an HTML comment directly above a fenced block):
 *   <!-- @setup -->    : put this block before each later example of the page
 *   <!-- @fragment --> : this example imports something, but it uses names from the page
 *
 * Run with `npm run check:doc-types`.
 */
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { extractSnippets, walkDocs, type Snippet } from './lib/docSnippets.js';

const ROOT = resolve(import.meta.dirname, '..');
const pkg = (path: string) => [join(ROOT, 'packages', path)];

const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2022.d.ts', 'lib.esnext.disposable.d.ts', 'lib.dom.d.ts'],
  types: ['node'],
  strict: true,
  noEmit: true,
  jsx: ts.JsxEmit.ReactJSX,
  skipLibCheck: true,
  paths: {
    '@/*': [join(ROOT, 'src/*')],
    brepjs: [join(ROOT, 'src/index.ts')],
    'brepjs/*': [join(ROOT, 'src/*.ts')],
    'brepjs-families': pkg('brepjs-families/src/index.ts'),
    'brepjs-sheetmetal': pkg('brepjs-sheetmetal/src/index.ts'),
    'brepjs-cad': pkg('brepjs-cad/src/index.ts'),
    'brepjs-mesh2solid': pkg('brepjs-mesh2solid/src/index.ts'),
    'brepjs-bim': pkg('brepjs-bim/src/index.ts'),
    'brepjs-bim/*': pkg('brepjs-bim/src/*.ts').concat(pkg('brepjs-bim/src/*/index.ts')),
  },
};

/** The virtual file of an example: its page and its first line. It sits in the docs folder for its imports. */
const fileOf = ({ file, startLine }: Snippet) => `${resolve(file)}.${startLine}.tsx`;

const snippets = [...walkDocs()]
  .flatMap(extractSnippets)
  .filter(({ setup, code, fragment }) => !fragment && /^\s*import\b/m.test(`${setup}\n${code}`));
const sources = new Map(
  snippets.map((s) => [
    fileOf(s),
    { snippet: s, text: [...(s.setup ? [s.setup] : []), s.code, 'export {};'].join('\n') },
  ])
);

/** What a bundler resolves, and packages that the pages name but this repo does not install. */
const AMBIENT = join(ROOT, 'apps/docs/ambient.d.ts');
const ambient = ['*?url', '*?worker', '@react-three/drei', 'next/dynamic', 'replicad']
  .concat('three-csg-ts')
  .map((name) => `declare module '${name}';`)
  .join('\n');

const host = ts.createCompilerHost(options);
const { fileExists, readFile } = host;
host.fileExists = (name) => name === AMBIENT || sources.has(name) || fileExists(name);
host.readFile = (name) =>
  name === AMBIENT ? ambient : (sources.get(name)?.text ?? readFile(name));

const program = ts.createProgram([AMBIENT, ...sources.keys()], options, host);
const errors = new Set<string>();
for (const source of program.getSourceFiles()) {
  const snippet = sources.get(source.fileName)?.snippet;
  if (!snippet) continue;
  const { file, startLine, setupLines } = snippet;
  for (const d of [
    ...program.getSyntacticDiagnostics(source),
    ...program.getSemanticDiagnostics(source),
  ]) {
    const line = source.getLineAndCharacterOfPosition(d.start ?? 0).line;
    const pageLine = setupLines[line] ?? startLine + line - setupLines.length;
    const message = ts.flattenDiagnosticMessageText(d.messageText, ' ');
    errors.add(`${relative(ROOT, file)}:${pageLine} TS${d.code}: ${message}`);
  }
}
if (errors.size > 0) {
  console.error([...errors].join('\n'));
  console.error(
    `\n${errors.size} error(s). Correct the example, or put <!-- @fragment --> above it when it uses names from its page.`
  );
  process.exit(1);
}
console.log(`${snippets.length} examples compile.`);
