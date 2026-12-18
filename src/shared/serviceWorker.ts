/**
 * Offline use: the production build ships `sw.js` at the site root. Both pages
 * register the same worker with the root as its scope, so it serves the landing
 * page (`./`) and the editor (`./app/`). `rootUrl` is the site root relative to
 * the calling page ('./' from the landing page, '../' from the editor). Relative
 * URLs keep everything inside the site's sub-path (e.g. GitHub Pages).
 */
export function registerServiceWorker(rootUrl: string): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${rootUrl}sw.js`, { scope: rootUrl })
      .catch((err: unknown) => {
        console.warn('SketchFlow: service worker registration failed', err);
      });
  });
}
