/**
 * Minimal offline support without extra dependencies: after `vite build`, write
 * `sw.js` into the output folder. It precaches every built file (JS, CSS, the ELK
 * worker, icons, manifest) under a cache named by a hash of their contents.
 *
 * Every URL is relative to the service worker's own location, so the site works
 * from any sub-path (GitHub Pages: https://<user>.github.io/<repo>/) with
 * `base: './'`. The worker sits at the site root, so its scope covers both pages:
 * the landing page (`index.html`) and the editor (`app/index.html`).
 * Strategy: navigations go network-first (fresh HTML when online, the cached page
 * of that path offline, see `fallbackPaths`); everything else is cache-first.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

export const SW_FILE = 'sw.js';

/** All files under `dir`, as `/`-separated paths relative to it, sorted. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** Files only crawlers fetch (the Open Graph preview image): not worth caching. */
const NOT_PRECACHED = new Set([SW_FILE, 'og.png']);

/** Files worth precaching: everything except the worker itself, crawler-only files, source maps and dotfiles. */
export const precacheList = (files: readonly string[]): string[] =>
  files.filter(
    (f) =>
      !NOT_PRECACHED.has(f) && !f.endsWith('.map') && !f.split('/').some((s) => s.startsWith('.')),
  );

/**
 * Cached pages to try, in order, for an offline navigation to `rel` (the path
 * relative to the worker's scope, without query or hash): the page itself, its
 * folder's index.html, and the landing page as the last resort.
 * Embedded into sw.js as source, so it must stay plain, self-contained code.
 */
export function fallbackPaths(rel: string): string[] {
  const path = rel.replace(/^\/+/, '');
  if (path === '' || path === 'index.html') return ['index.html'];
  const pages = path.endsWith('/') ? [path + 'index.html'] : [path, path + '/index.html'];
  return pages.concat('index.html');
}

/** Source of the service worker for `files` (relative paths) and a cache `version`. */
export function buildServiceWorker(files: readonly string[], version: string): string {
  return `/* SketchFlow service worker (generated at build time; do not edit). */
const CACHE = ${JSON.stringify(`sketchflow-${version}`)};
const FILES = ${JSON.stringify(files)};
const url = (path) => new URL(path, self.registration.scope).href;
const fallbackPaths = ${fallbackPaths.toString()};

/** The first cached page for an offline navigation to \`requestUrl\`. */
async function cachedPage(requestUrl) {
  const scope = self.registration.scope;
  const plain = requestUrl.split(/[?#]/)[0];
  const rel = plain.startsWith(scope) ? plain.slice(scope.length) : '';
  for (const path of fallbackPaths(rel)) {
    const hit = await caches.match(url(path));
    if (hit) return hit;
  }
  return Response.error();
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map(url))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('sketchflow-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => cachedPage(request.url)));
    return;
  }
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
});
`;
}

/** Short hash of the files' paths and contents. */
export function contentVersion(dir: string, files: readonly string[]): string {
  const hash = createHash('sha256');
  for (const f of files) {
    hash.update(f);
    hash.update(readFileSync(join(dir, f)));
  }
  return hash.digest('hex').slice(0, 12);
}

export function serviceWorkerPlugin(): Plugin {
  return {
    name: 'sketchflow-service-worker',
    apply: 'build',
    writeBundle(options) {
      const dir = options.dir;
      if (!dir) return;
      const files = precacheList(listFiles(dir));
      writeFileSync(join(dir, SW_FILE), buildServiceWorker(files, contentVersion(dir, files)));
    },
  };
}
