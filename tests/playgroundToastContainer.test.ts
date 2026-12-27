import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const COMPONENT_MODULE = '../apps/playground/src/components/shared/ToastContainer.js';

interface Toast {
  id: string;
  message: string;
}

const store = vi.hoisted(() => ({ toasts: [] as Toast[] }));

vi.mock('../apps/playground/src/stores/toastStore.js', () => ({
  useToastStore: (select: (state: object) => unknown) =>
    select({ toasts: store.toasts, removeToast: () => undefined }),
}));

// The playground has its own React copy, which must match its react-dom.
const playgroundRequire = createRequire(
  new URL('../apps/playground/package.json', import.meta.url)
);

async function renderToasts(messages: string[]): Promise<string> {
  store.toasts = messages.map((message) => ({ id: message, message }));
  const { createElement } = playgroundRequire('react');
  const { renderToStaticMarkup } = playgroundRequire('react-dom/server');
  const { default: ToastContainer } = await import(COMPONENT_MODULE);
  return renderToStaticMarkup(createElement(ToastContainer)) as string;
}

describe('playground toast container', () => {
  it('has a live region before the first toast', async () => {
    expect(await renderToasts([])).toMatch(/^<div [^>]*role="status"[^>]*><\/div>$/);
  });

  it('puts every toast in that one live region', async () => {
    const html = await renderToasts(['Link copied', 'Exporting STL...']);
    expect(html).toMatch(/^<div [^>]*role="status"[^>]*aria-live="polite"/);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html.match(/aria-live=/g)).toHaveLength(1);
    expect(html).toContain('aria-atomic="false"');
    expect(html).toContain('<span>Link copied</span>');
    expect(html).toContain('<span>Exporting STL...</span>');
  });
});
