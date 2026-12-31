import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const LANDING = resolve(
  import.meta.dirname,
  '../apps/docs/.vitepress/theme/components/Landing.vue'
);

// The style sheet hides the line break of the title on small screens.
it('keeps a space in the title of the landing page without its line break', () => {
  const [, title = ''] = /<h1>(.*?)<\/h1>/s.exec(readFileSync(LANDING, 'utf8')) ?? [];
  const text = title.replace(/<[^>]*>/g, '').trim();
  expect(text).toBe('Exact CAD geometry, written in TypeScript.');
});
