/**
 * Checks the built site in dist/ (run after `npm run build`; CI does):
 * both pages, the service worker and the manifest exist, and every local URL in
 * the pages, the manifest and the worker's precache list points to a real file.
 * Exits with code 1 and lists the problems otherwise.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const REQUIRED = ['index.html', 'app/index.html', 'sw.js', 'manifest.webmanifest'];

/** `href`/`src` values in an HTML file. */
export const htmlUrls = (html: string): string[] =>
  [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => m[1]!);

const isLocal = (url: string): boolean => url !== '' && !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url);

/** The dist-relative file a local URL in `fromFile` points to ('' for the site root). */
function target(fromFile: string, url: string): string {
  const path = url.split(/[?#]/)[0]!;
  const joined = posix.normalize(posix.join(posix.dirname(fromFile), path));
  return joined.endsWith('/') || joined === '.' ? posix.join(joined, 'index.html') : joined;
}

const isFile = (dir: string, rel: string): boolean => {
  const p = join(dir, rel);
  return existsSync(p) && statSync(p).isFile();
};

/** Problems found in `dir` (empty when the build is fine). */
export function checkDist(dir: string): string[] {
  const problems: string[] = [];
  for (const f of REQUIRED) if (!isFile(dir, f)) problems.push(`missing ${f}`);
  if (problems.length) return problems;

  const check = (from: string, url: string) => {
    if (!isLocal(url)) return;
    const rel = target(from, url);
    if (rel.startsWith('..')) problems.push(`${from}: ${url} leaves the site`);
    else if (!isFile(dir, rel)) problems.push(`${from}: ${url} → ${rel} not found`);
  };

  for (const page of ['index.html', 'app/index.html']) {
    const html = readFileSync(join(dir, page), 'utf8');
    for (const url of htmlUrls(html)) check(page, url);
  }

  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.webmanifest'), 'utf8')) as {
    start_url?: string;
    icons?: { src: string }[];
  };
  if (manifest.start_url) check('manifest.webmanifest', manifest.start_url);
  for (const i of manifest.icons ?? []) check('manifest.webmanifest', i.src);

  const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
  const files = /const FILES = (\[.*\]);/.exec(sw);
  if (!files) problems.push('sw.js: no FILES list');
  else {
    const list = JSON.parse(files[1]!) as string[];
    for (const f of list) check('sw.js', f);
    for (const page of ['index.html', 'app/index.html'])
      if (!list.includes(page)) problems.push(`sw.js does not precache ${page}`);
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = resolve(process.argv[2] ?? join(dirname(import.meta.dirname), 'dist'));
  const problems = checkDist(dir);
  if (problems.length) {
    console.error(`dist check failed (${dir}):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`dist check passed (${dir})`);
}
