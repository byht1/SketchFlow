import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerServiceWorker } from './shared/serviceWorker.ts';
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

// Offline use: the worker sits at the site root, one folder up from the editor.
registerServiceWorker('../');
