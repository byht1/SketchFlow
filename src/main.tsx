import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installCanvasTextMeasurer } from './shared/text.ts';
import { App } from './ui/App.tsx';
import './ui/styles.css';

// Real text widths for label wrapping and node sizes (falls back to an estimate).
installCanvasTextMeasurer();

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline use: the production build ships a service worker next to index.html.
// A relative URL keeps it inside the site's sub-path (e.g. GitHub Pages).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err: unknown) => {
      console.warn('SketchFlow: service worker registration failed', err);
    });
  });
}
