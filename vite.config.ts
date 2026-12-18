import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { landingPlugin } from './scripts/vite-plugin-landing.ts';
import { serviceWorkerPlugin } from './scripts/vite-plugin-sw.ts';

const root = import.meta.dirname;

// `base: './'` keeps asset URLs relative so the build works from any
// sub-path, e.g. GitHub Pages (https://<user>.github.io/SketchFlow/).
export default defineConfig({
  base: './',
  // The landing page is rendered at build time; the service worker (offline use)
  // is generated after the build. See the plugins.
  plugins: [react(), landingPlugin(), serviceWorkerPlugin()],
  build: {
    // ELK (~1.5 MB) loads lazily: as a worker script, or as the main-thread
    // fallback chunk only if the worker cannot start.
    chunkSizeWarningLimit: 1700,
    rollupOptions: {
      // Two pages: the landing page at the site root, the editor under app/.
      input: {
        landing: resolve(root, 'index.html'),
        app: resolve(root, 'app/index.html'),
      },
    },
  },
  test: {
    environment: 'node',
    // Show the per-kind recognition accuracy report even when tests pass.
    silent: false,
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
