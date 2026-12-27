import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chmodSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  startStaticServer,
  SERVER_API_VERSION,
  type StaticServer,
  type ServerDescriptor,
} from '../../src/snapshot/static.js';
import { startPreviewServer } from '../../src/preview/server.js';
import { acquireServer } from '../../src/snapshot/registry.js';

let server: StaticServer;
let modelRoot: string;
beforeEach(async () => {
  modelRoot = mkdtempSync(join(tmpdir(), 'brepjs-agent-static-'));
  mkdirSync(join(modelRoot, 'sub'), { recursive: true });
  writeFileSync(join(modelRoot, 'sub', 'part.step'), 'ISO-10303-21;\n');
  server = await startStaticServer({ port: 0 });
});
afterEach(async () => {
  await server.close();
  rmSync(modelRoot, { recursive: true, force: true });
});
const enc = encodeURIComponent;
async function get(path: string) {
  const r = await fetch(`http://127.0.0.1:${server.port}${path}`);
  return {
    status: r.status,
    body: await r.text(),
    contentType: r.headers.get('content-type') ?? undefined,
  };
}

// fetch does not let a caller set the Host header.
function statusForHost(port: number, path: string, host: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port, path, headers: { host } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    })
      .on('error', reject)
      .end();
  });
}

describe('static server', () => {
  it('exposes a compatible registry descriptor', async () => {
    const { status, body, contentType } = await get('/__cad/server');
    expect(status).toBe(200);
    expect(contentType).toContain('application/json');
    const d = JSON.parse(body) as ServerDescriptor;
    expect(d.app).toBe('brepjs-viewer');
    expect(d.port).toBe(server.port);
    expect(d.dynamicRoot).toBe(true);
    expect(d.serverApiVersion).toBeGreaterThanOrEqual(SERVER_API_VERSION);
  });
  it('serves a model file under an absolute ?dir= root with MIME', async () => {
    const { status, body, contentType } = await get(`/__model/sub/part.step?dir=${enc(modelRoot)}`);
    expect(status).toBe(200);
    expect(body).toContain('ISO-10303-21');
    expect(contentType).toContain('application/step');
  });
  it('rejects path traversal with 403', async () => {
    expect((await get(`/__model/../../../../etc/passwd?dir=${enc(modelRoot)}`)).status).toBe(403);
  });
  it('404s an unknown model file', async () => {
    expect((await get(`/__model/nope.glb?dir=${enc(modelRoot)}`)).status).toBe(404);
  });
  it('serves the SPA on the root page even with a ?dir=&file= query (not 403)', async () => {
    // Regression: the viewer's own page URL is `/?dir=<abs>&file=<rel>`; an over-broad guard
    // 403'd it, so the app never loaded. Root page must not be rejected for carrying the query.
    // (200 when viewer/dist is built, 404 when not — never 403.)
    const { status } = await get(`/?dir=${enc(modelRoot)}&file=sub/part.step`);
    expect(status).not.toBe(403);
  });
  it('serves a model only to a loopback Host', async () => {
    const path = `/__model/sub/part.step?dir=${enc(modelRoot)}`;
    const { port } = server;
    expect(await statusForHost(port, path, `127.0.0.1:${port}`)).toBe(200);
    expect(await statusForHost(port, path, `localhost:${port}`)).toBe(200);
    expect(await statusForHost(port, path, 'localhost:1')).toBe(200);
    expect(await statusForHost(port, path, `localhost.:${port}`)).toBe(200);
    expect(await statusForHost(port, path, `rebound.example:${port}`)).toBe(403);
    expect(await statusForHost(port, path, 'rebound.example')).toBe(403);
    expect(await statusForHost(port, path, `localhost.rebound.example:${port}`)).toBe(403);
  });
});

describe('static server resilience', () => {
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'answers 404 for an unreadable file and keeps serving',
    async () => {
      const locked = join(modelRoot, 'sub', 'locked.step');
      writeFileSync(locked, 'ISO-10303-21;\n');
      chmodSync(locked, 0o000);
      expect((await get(`/__model/sub/locked.step?dir=${enc(modelRoot)}`)).status).toBe(404);
      expect((await get('/__cad/server')).status).toBe(200);
    }
  );

  // Linux opens /proc/self/mem as a regular file, and a read at offset 0 fails with EIO.
  it.skipIf(process.platform !== 'linux')('survives a read error after the headers', async () => {
    await get(`/__model/mem?dir=${enc('/proc/self')}`).catch(() => undefined);
    expect((await get('/__cad/server')).status).toBe(200);
  });

  it('answers 400 for a request target that is not a URL and keeps serving', async () => {
    const { port } = server;
    expect(await statusForHost(port, '//', `127.0.0.1:${port}`)).toBe(400);
    expect((await get('/__cad/server')).status).toBe(200);
  });
});

describe('acquireServer', () => {
  it('does not reuse a server from before the Host check', async () => {
    const old = createServer((_req, res) => {
      res.end(JSON.stringify({ app: 'brepjs-viewer', dynamicRoot: true, serverApiVersion: 1 }));
    });
    await new Promise<void>((resolve) => old.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = old.address() as AddressInfo;
      await expect(acquireServer({ port })).rejects.toThrow('no free port');
    } finally {
      old.close();
    }
  });
});

describe('preview server', () => {
  it('serves the model only to a loopback Host', async () => {
    const preview = await startPreviewServer(new ArrayBuffer(4));
    const { port } = preview;
    try {
      expect(await statusForHost(port, '/__preview/model', `127.0.0.1:${port}`)).toBe(200);
      expect(await statusForHost(port, '/__preview/model', `localhost:${port}`)).toBe(200);
      expect(await statusForHost(port, '/__preview/model', `rebound.example:${port}`)).toBe(403);
    } finally {
      await preview.close();
    }
  });

  it('answers 400 for a request target that is not a URL and keeps serving', async () => {
    const preview = await startPreviewServer(new ArrayBuffer(4));
    const { port } = preview;
    try {
      expect(await statusForHost(port, '//', `127.0.0.1:${port}`)).toBe(400);
      expect(await statusForHost(port, '/__preview/model', `127.0.0.1:${port}`)).toBe(200);
    } finally {
      await preview.close();
    }
  });
});
