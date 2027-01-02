/** Reads the code examples of apps/docs, for the docs tests and the docs type check. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const DOCS_DIR = 'apps/docs';

export interface Snippet {
  file: string;
  blockIndex: number;
  startLine: number;
  setup: string;
  /** The line in the page of each line of `setup`. */
  setupLines: readonly number[];
  code: string;
  run: boolean;
  fragment: boolean;
  volume: string | undefined;
}

/** Each Markdown page of the docs. */
export function* walkDocs(dir = DOCS_DIR): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (entry.name === 'node_modules' || entry.name === 'public') continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walkDocs(path);
    else if (entry.name.endsWith('.md')) yield path;
  }
}

function lookbackDirective(
  lines: string[],
  openIndex: number
): { run: boolean; setup: boolean; fragment: boolean; volume?: string | undefined } {
  let i = openIndex - 1;
  while (i >= 0 && lines[i]?.trim() === '') i--;
  if (i < 0) return { run: false, setup: false, fragment: false };
  const prev = lines[i] ?? '';
  const runTest = /<!-- @run-test(?: volume=([\d.]+))? -->/.exec(prev);
  return {
    run: runTest !== null,
    volume: runTest?.[1],
    setup: prev.includes('<!-- @setup -->'),
    fragment: prev.includes('<!-- @fragment -->'),
  };
}

/** The ```ts blocks of a page. */
export function extractSnippets(file: string): Snippet[] {
  const lines = readFileSync(file, 'utf8').split('\n');
  const snippets: Snippet[] = [];
  let cumulativeSetup = '';
  let setupLines: number[] = [];
  let blockIndex = 0;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (/^```(typescript|ts)\b/.test(line.trim())) {
      const codeStart = i + 1;
      let j = codeStart;
      while (j < lines.length && !(lines[j] ?? '').trim().startsWith('```')) j++;
      const code = lines.slice(codeStart, j).join('\n');
      const { run, setup, fragment, volume } = lookbackDirective(lines, i);
      if (setup) {
        cumulativeSetup += (cumulativeSetup ? '\n' : '') + code;
        setupLines = [...setupLines, ...code.split('\n').map((_, k) => codeStart + 1 + k)];
      } else {
        snippets.push({
          file,
          blockIndex: blockIndex++,
          startLine: codeStart + 1,
          setup: cumulativeSetup,
          setupLines,
          code,
          run,
          fragment,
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
