/**
 * Minimal offline support without extra dependencies: after `vite build`, write
 * `sw.js` into the output folder. It precaches every built file (JS, CSS, the ELK
 * worker, icons, manifest) under a cache named by a hash of their contents.
 *
 * Every URL is relative to the service worker's own location, so the site works
 * from any sub-path (GitHub Pages: https://<user>.github.io/<repo>/) with
 * `base: './'`. Strategy: navigations go network-first (fresh index.html when
 * online, the cached one offline); everything else is cache-first.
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

/** Files worth precaching: everything except the worker itself, source maps and dotfiles. */
export const precacheList = (files: readonly string[]): string[] =>
  files.filter(
    (f) => f !== SW_FILE && !f.endsWith('.map') && !f.split('/').some((s) => s.startsWith('.')),
  );

/** Source of the service worker for `files` (relative paths) and a cache `version`. */
export function buildServiceWorker(files: readonly string[], version: string): string {
  return `/* SketchFlow service worker (generated at build time; do not edit). */
const CACHE = ${JSON.stringify(`sketchflow-${version}`)};
const FILES = ${JSON.stringify(files)};
const url = (path) => new URL(path, self.registration.scope).href;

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
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(url('index.html')).then((hit) => hit || Response.error()),
      ),
    );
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
