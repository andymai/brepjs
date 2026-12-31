/**
 * Extracts ```typescript / ```ts code blocks from apps/docs/**\/*.md and emits
 * tests/docs/extracted.test.ts. The generated test file initializes the test
 * kernel once, injects all brepjs exports onto globalThis, then evaluates each
 * snippet inside an AsyncFunction so `await` works. Satellite imports
 * (brepjs-families, brepjs-bim, brepjs-sheetmetal, zod) are rewritten into
 * destructures from injected namespaces, so satellite docs snippets can opt in
 * without their names colliding with root exports.
 *
 * Markers (placed in HTML comments immediately above a fenced block):
 *   <!-- @run-test --> : opt this block IN to the test suite (default: skipped)
 *   <!-- @run-test volume=851.95 --> : the same, and compare the volume of its default export
 *   <!-- @setup -->    : block is hidden setup; prepended to all later snippets in the same file
 *
 * The default-skip policy exists because OCCT WASM doesn't yield to the JS
 * event loop, so a stuck snippet hangs the whole worker — vitest's
 * `testTimeout` can't preempt synchronous WASM. Snippets are opted into the
 * test suite individually as their underlying brepjs APIs are verified to be
 * stable. Sucrase still parses every snippet at extraction time, so syntax
 * regressions surface even on opted-out blocks.
 *
 * Run via `npm run test:docs` (which calls this first, then vitest).
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { transform } from 'sucrase';

const DOCS_DIR = 'apps/docs';
const OUT_DIR = 'tests/docs';
const OUT_FILE = `${OUT_DIR}/extracted.test.ts`;

interface Snippet {
  file: string;
  blockIndex: number;
  startLine: number;
  setup: string;
  code: string;
  run: boolean;
  volume: string | undefined;
}

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (entry.name === 'node_modules' || entry.name === 'public') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.name.endsWith('.md')) yield path;
  }
}

function lookbackDirective(
  lines: string[],
  openIndex: number
): { run: boolean; setup: boolean; volume?: string | undefined } {
  let i = openIndex - 1;
  while (i >= 0 && lines[i]?.trim() === '') i--;
  if (i < 0) return { run: false, setup: false };
  const prev = lines[i] ?? '';
  const runTest = /<!-- @run-test(?: volume=([\d.]+))? -->/.exec(prev);
  return {
    run: runTest !== null,
    volume: runTest?.[1],
    setup: prev.includes('<!-- @setup -->'),
  };
}

function extractSnippets(file: string): Snippet[] {
  const lines = readFileSync(file, 'utf8').split('\n');
  const snippets: Snippet[] = [];
  let cumulativeSetup = '';
  let blockIndex = 0;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (/^```(typescript|ts)\b/.test(line.trim())) {
      const codeStart = i + 1;
      let j = codeStart;
      while (j < lines.length && !(lines[j] ?? '').trim().startsWith('```')) j++;
      const code = lines.slice(codeStart, j).join('\n');
      const { run, setup, volume } = lookbackDirective(lines, i);
      if (setup) {
        cumulativeSetup += (cumulativeSetup ? '\n' : '') + code;
      } else {
        snippets.push({
          file,
          blockIndex: blockIndex++,
          startLine: codeStart + 1,
          setup: cumulativeSetup,
          code,
          run,
          volume,
        });
      }
      i = j + 1;
    } else {
      i++;
    }
  }
  return snippets;
}

function generateTestFile(snippets: Snippet[]): string {
  const byFile = new Map<string, Snippet[]>();
  for (const s of snippets) {
    const key = relative(DOCS_DIR, s.file);
    if (!byFile.has(key)) byFile.set(key, []);
    byFile.get(key)?.push(s);
  }

  const blocks = Array.from(byFile.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, list]) => {
      const cases = list
        .map((s) => {
          const label = `${file}:${s.startLine}`;
          const fullCode = (s.setup ? `${s.setup}\n` : '') + s.code;
          // Pre-compile TypeScript → JavaScript so the runtime AsyncFunction
          // sees pure JS (it can't parse type annotations or `as` casts).
          // Sucrase preserves source layout; if it can't parse the snippet,
          // emit a failing test that surfaces the syntax error verbatim.
          let jsCode: string;
          let extractError: string | null = null;
          try {
            jsCode = transform(fullCode, {
              transforms: ['typescript'],
              disableESTransforms: true,
            }).code;
          } catch (e) {
            jsCode = '';
            extractError = e instanceof Error ? e.message : String(e);
          }
          const fn = s.run ? 'it' : 'it.skip';
          if (extractError) {
            return `  ${fn}(${JSON.stringify(label)}, () => {\n    throw new Error(${JSON.stringify(`Extraction failed: ${extractError}`)});\n  });`;
          }
          return `  ${fn}(${JSON.stringify(label)}, async () => {\n    await runSnippet(${JSON.stringify(jsCode)}${s.volume ? `, ${s.volume}` : ''});\n  });`;
        })
        .join('\n');
      return `describe(${JSON.stringify(file)}, () => {\n${cases}\n});`;
    })
    .join('\n\n');

  return `// AUTO-GENERATED by scripts/extract-doc-tests.ts. Do not edit.
// Regenerate with: npm run docs:extract-tests
/* eslint-disable */
import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from '../setup.js';
import * as brepjsExports from '@/index.js';
import * as familiesExports from 'brepjs-families';
import * as bimExports from 'brepjs-bim';
import * as authoringBim from 'brepjs-bim/authoring';
import * as ifcBim from 'brepjs-bim/ifc';
import * as familiesBim from 'brepjs-bim/families';
import * as idsBim from 'brepjs-bim/ids';
import * as bcfBim from 'brepjs-bim/bcf';
import * as cobieBim from 'brepjs-bim/cobie';
import * as sheetmetalExports from 'brepjs-sheetmetal';
import * as zodExports from 'zod';

// Satellite namespaces injected per snippet. Unlike root brepjs (whose exports
// land on globalThis), satellite imports are REWRITTEN into destructures from
// this map, so satellite names can never clobber root exports (families'
// resolve() vs topology's resolve(), for one).
const SATELLITE_NS: Record<string, unknown> = {
  'brepjs-families': familiesExports,
  'brepjs-bim': bimExports,
  'brepjs-bim/authoring': authoringBim,
  'brepjs-bim/ifc': ifcBim,
  'brepjs-bim/families': familiesBim,
  'brepjs-bim/ids': idsBim,
  'brepjs-bim/bcf': bcfBim,
  'brepjs-bim/cobie': cobieBim,
  'brepjs-sheetmetal': sheetmetalExports,
  zod: zodExports,
};

beforeAll(async () => {
  await initKernel();
  const g = globalThis as Record<string, unknown>;
  for (const [key, value] of Object.entries(brepjsExports)) {
    if (key !== 'default') g[key] = value;
  }
}, 30000);

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => Promise<unknown>;

function stripModuleSyntax(code: string): string {
  // Strip ESM \`import\` statements (single- and multi-line) and rewrite
  // top-level \`export default <expr>;\` into \`__out.value = <expr>;\`.
  // AsyncFunction bodies cannot contain \`export\` declarations, so without
  // the rewrite every snippet syntax-errors before execution. brepjs exports
  // are injected onto globalThis above, so imports become no-ops.
  const lines = code.split('\\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (/^[ \\t]*import\\b/.test(line)) {
      // Consume lines until we find one ending with \`from '...'\` (optionally
      // followed by \`;\`) or until the end of file. Side-effect imports
      // (\`import 'foo';\`) end on the same line.
      let j = i;
      while (j < lines.length) {
        const cur = lines[j] ?? '';
        if (/from\\s+['\"][^'\"]+['\"];?[ \\t]*$/.test(cur)) break;
        if (/^[ \\t]*import\\s+['\"][^'\"]+['\"];?[ \\t]*$/.test(cur)) break;
        j++;
      }
      // Satellite imports become destructures from the injected namespace map;
      // root brepjs imports stay no-ops (exports already live on globalThis).
      const stmt = lines.slice(i, j + 1).join(' ');
      const spec = stmt.match(/from\\s+['\"]([^'\"]+)['\"]/)?.[1];
      if (spec && Object.prototype.hasOwnProperty.call(SATELLITE_NS, spec)) {
        const named = stmt.match(/import\\s*\\{([^}]*)\\}/);
        const star = stmt.match(/import\\s*\\*\\s*as\\s+(\\w+)/);
        if (named) {
          const bindings = named[1].replace(/\\bas\\b/g, ':');
          out.push('const {' + bindings + '} = __ns[' + JSON.stringify(spec) + '];');
        } else if (star) {
          out.push('const ' + star[1] + ' = __ns[' + JSON.stringify(spec) + '];');
        }
      }
      i = j + 1;
      continue;
    }
    const exportDefault = line.match(/^([ \\t]*)export\\s+default\\s+(.+?);?[ \\t]*$/);
    if (exportDefault) {
      out.push(\`\${exportDefault[1]}__out.value = \${exportDefault[2]};\`);
      i++;
      continue;
    }
    out.push(line);
    i++;
  }
  return out.join('\\n');
}

async function runSnippet(code: string, volume?: number): Promise<void> {
  const out: { value?: unknown } = {};
  const fn = new AsyncFunction('__ns', '__out', stripModuleSyntax(code));
  await fn(SATELLITE_NS, out);
  if (volume === undefined) return;
  const measured = brepjsExports.measureVolume(out.value as brepjsExports.Shape3D);
  expect(brepjsExports.unwrap(measured) / volume).toBeCloseTo(1, 3);
}

${blocks || '// no snippets extracted'}
`;
}

function main(): void {
  const all: Snippet[] = [];
  for (const file of walk(DOCS_DIR)) {
    all.push(...extractSnippets(file));
  }
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_FILE, generateTestFile(all));
  console.log(`Extracted ${all.length} snippet(s) → ${OUT_FILE}`);
}

main();
