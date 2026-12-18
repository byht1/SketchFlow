import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  buildServiceWorker,
  contentVersion,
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

  it('precaches everything except itself, source maps and dotfiles', () => {
    expect(precacheList(['index.html', 'sw.js', 'a.js.map', '.nojekyll', 'assets/x.js'])).toEqual([
      'index.html',
      'assets/x.js',
    ]);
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
});
