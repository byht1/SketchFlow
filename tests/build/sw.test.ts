import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  buildServiceWorker,
  contentVersion,
  fallbackPaths,
  listFiles,
  precacheList,
} from '../../scripts/vite-plugin-sw';

const dir = mkdtempSync(join(tmpdir(), 'sf-sw-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

mkdirSync(join(dir, 'assets'));
writeFileSync(join(dir, 'index.html'), '<html></html>');
writeFileSync(join(dir, 'assets', 'index-abc.js'), 'console.log(1)');
writeFileSync(join(dir, 'assets', 'index-abc.js.map'), '{}');
writeFileSync(join(dir, 'sw.js'), 'old');

describe('service worker generation', () => {
  it('lists built files relative to the output folder, with forward slashes', () => {
    expect(listFiles(dir)).toEqual([
      'assets/index-abc.js',
      'assets/index-abc.js.map',
      'index.html',
      'sw.js',
    ]);
  });

  it('precaches everything except itself, og.png, source maps and dotfiles', () => {
    expect(
      precacheList(['index.html', 'sw.js', 'og.png', 'a.js.map', '.nojekyll', 'assets/x.js']),
    ).toEqual(['index.html', 'assets/x.js']);
  });

  it('versions the cache by content', () => {
    const files = ['index.html', 'assets/index-abc.js'];
    const v1 = contentVersion(dir, files);
    writeFileSync(join(dir, 'index.html'), '<html>changed</html>');
    expect(contentVersion(dir, files)).not.toBe(v1);
    expect(v1).toMatch(/^[0-9a-f]{12}$/);
  });

  it('writes a worker with relative URLs and a named cache', () => {
    const src = buildServiceWorker(['index.html', 'assets/a.js'], 'abc123');
    expect(src).toContain('"sketchflow-abc123"');
    expect(src).toContain('["index.html","assets/a.js"]');
    expect(src).toContain('self.registration.scope');
    expect(src).not.toMatch(/["']\/assets/); // no absolute paths
    // It is valid JavaScript.
    expect(() => new Function(src)).not.toThrow();
  });

  it('falls back to the cached page of the path, then to the landing page', () => {
    expect(fallbackPaths('')).toEqual(['index.html']);
    expect(fallbackPaths('index.html')).toEqual(['index.html']);
    expect(fallbackPaths('app/')).toEqual(['app/index.html', 'index.html']);
    expect(fallbackPaths('app')).toEqual(['app', 'app/index.html', 'index.html']);
    expect(fallbackPaths('app/index.html')).toEqual([
      'app/index.html',
      'app/index.html/index.html',
      'index.html',
    ]);
  });
});

describe('generated service worker (simulated)', () => {
  const SCOPE = 'https://example.github.io/SketchFlow/';
  const FILES = ['index.html', 'app/index.html', 'assets/app.js'];

  /** Run sw.js against fake browser globals; return its fetch handler and the cache. */
  function load() {
    const cache = new Map<string, string>();
    const handlers: Record<string, (event: unknown) => void> = {};
    const self = {
      registration: { scope: SCOPE },
      location: { origin: 'https://example.github.io' },
      clients: { claim: () => Promise.resolve() },
      addEventListener: (type: string, fn: (event: unknown) => void) => (handlers[type] = fn),
    };
    const caches = {
      open: () =>
        Promise.resolve({ addAll: (urls: string[]) => urls.forEach((u) => cache.set(u, u)) }),
      keys: () => Promise.resolve([]),
      match: (req: string | { url: string }) =>
        Promise.resolve(cache.get(typeof req === 'string' ? req : req.url)),
    };
    const offline = () => Promise.reject(new TypeError('offline'));
    const ResponseStub = { error: () => 'error' };
    new Function('self', 'caches', 'fetch', 'Response', buildServiceWorker(FILES, 'v1'))(
      self,
      caches,
      offline,
      ResponseStub,
    );
    return { handlers, cache };
  }

  async function install(handlers: Record<string, (event: unknown) => void>) {
    let done: Promise<unknown> = Promise.resolve();
    handlers.install!({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  }

  async function navigate(path: string): Promise<unknown> {
    const { handlers } = load();
    await install(handlers);
    let response: Promise<unknown> = Promise.resolve();
    handlers.fetch!({
      request: { method: 'GET', mode: 'navigate', url: SCOPE + path },
      respondWith: (p: Promise<unknown>) => (response = p),
    });
    return response;
  }

  it('precaches both pages under the scope', async () => {
    const { handlers, cache } = load();
    await install(handlers);
    expect([...cache.keys()]).toEqual(FILES.map((f) => SCOPE + f));
  });

  it('serves each page from the cache when offline', async () => {
    expect(await navigate('')).toBe(SCOPE + 'index.html');
    expect(await navigate('?utm=x')).toBe(SCOPE + 'index.html');
    expect(await navigate('app/')).toBe(SCOPE + 'app/index.html');
    expect(await navigate('app')).toBe(SCOPE + 'app/index.html');
    expect(await navigate('app/#x')).toBe(SCOPE + 'app/index.html');
    expect(await navigate('unknown/')).toBe(SCOPE + 'index.html');
  });
});
