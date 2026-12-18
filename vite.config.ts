import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `base: './'` keeps asset URLs relative so the build works from any
// sub-path, e.g. GitHub Pages (https://<user>.github.io/sketchflow/).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    // ELK (~1.5 MB) loads lazily: as a worker script, or as the main-thread
    // fallback chunk only if the worker cannot start.
    chunkSizeWarningLimit: 1700,
  },
  test: {
    environment: 'node',
    // Show the per-kind recognition accuracy report even when tests pass.
    silent: false,
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
