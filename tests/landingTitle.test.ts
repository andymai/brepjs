import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const LANDING = resolve(
  import.meta.dirname,
  '../apps/docs/.vitepress/theme/components/Landing.vue'
);

// The style sheet hides the line break of the title on small screens.
it('keeps a space in the title of the landing page before its line break', () => {
  expect(readFileSync(LANDING, 'utf8')).toMatch(/<h1>\s*Exact CAD geometry, <br[^>]*>/);
});
