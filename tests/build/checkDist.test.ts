import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkDist, htmlUrls } from '../../scripts/check-dist';

const dir = mkdtempSync(join(tmpdir(), 'sf-dist-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function site(appHtml: string) {
  mkdirSync(join(dir, 'app'), { recursive: true });
  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(
    join(dir, 'index.html'),
    '<link href="./favicon.svg"><a href="./app/"></a><a href="https://x.dev"></a><a href="#main"></a><script src="./assets/l.js"></script>',
  );
  writeFileSync(join(dir, 'app', 'index.html'), appHtml);
  writeFileSync(join(dir, 'favicon.svg'), '');
  writeFileSync(join(dir, 'assets', 'l.js'), '');
  writeFileSync(join(dir, 'assets', 'a.js'), '');
  writeFileSync(
    join(dir, 'manifest.webmanifest'),
    JSON.stringify({ start_url: './app/', icons: [{ src: 'favicon.svg' }] }),
  );
  writeFileSync(
    join(dir, 'sw.js'),
    `const FILES = ${JSON.stringify(['index.html', 'app/index.html', 'assets/a.js'])};`,
  );
}

describe('dist check', () => {
  it('reads href and src values', () => {
    expect(htmlUrls('<a href="a"></a><img src="b.png"><x data-href="no">')).toEqual(['a', 'b.png']);
  });

  it('passes a complete site', () => {
    site('<link href="../favicon.svg"><script src="../assets/a.js?v=1"></script>');
    expect(checkDist(dir)).toEqual([]);
  });

  it('reports broken and escaping paths', () => {
    site('<link href="./favicon.svg"><script src="../../x.js"></script>');
    expect(checkDist(dir)).toEqual([
      'app/index.html: ./favicon.svg → app/favicon.svg not found',
      'app/index.html: ../../x.js leaves the site',
    ]);
  });

  it('reports missing required files', () => {
    rmSync(join(dir, 'sw.js'));
    expect(checkDist(dir)).toEqual(['missing sw.js']);
  });
});
