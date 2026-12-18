/// <reference types="vite/client" />
// Needed for the `?url` import when tests type-check this file under tsconfig.node.json.
/**
 * ELK runtime. In the browser ELK runs in a Web Worker (the worker script ships as
 * a local asset, so it works offline), which keeps the UI responsive. Where no
 * Worker exists (Node, Vitest) or the worker fails to start, the bundled main-thread
 * ELK is used instead. Both are loaded lazily on the first layout.
 */
import type { ElkNode } from 'elkjs/lib/elk-api.js';

export type ElkLayout = (graph: ElkNode) => Promise<ElkNode>;

interface ElkInstance {
  layout(graph: ElkNode): Promise<ElkNode>;
  terminateWorker(): void;
}
type ElkCtor = new (args?: {
  workerUrl?: string;
  workerFactory?: (url?: string) => Worker;
}) => ElkInstance;

/** elkjs is CommonJS; depending on the bundler the class is `default` or `default.default`. */
const ctorOf = (mod: { default: unknown }): ElkCtor => {
  const d = mod.default as ElkCtor & { default?: ElkCtor };
  return typeof d.default === 'function' ? d.default : d;
};

async function bundledEngine(): Promise<ElkLayout> {
  const ELK = ctorOf(await import('elkjs/lib/elk.bundled.js'));
  const elk = new ELK();
  return (graph) => elk.layout(graph);
}

async function workerEngine(): Promise<ElkLayout> {
  const [api, url] = await Promise.all([
    import('elkjs/lib/elk-api.js'),
    import('elkjs/lib/elk-worker.min.js?url'),
  ]);
  const ELK = ctorOf(api);
  // elk-api does not report a worker that fails to load; watch for it ourselves.
  let failWorker: (err: Error) => void = () => {};
  const failed = new Promise<never>((_, reject) => {
    failWorker = reject;
  });
  failed.catch(() => {}); // only observed through Promise.race below
  const elk = new ELK({
    workerUrl: url.default,
    workerFactory: (workerUrl) => {
      const worker = new Worker(workerUrl!);
      worker.addEventListener('error', (e) => {
        failWorker(new Error(`ELK worker failed: ${e.message || 'could not start'}`));
      });
      return worker;
    },
  });
  return (graph) => Promise.race([elk.layout(graph), failed]);
}

const canUseWorker = (): boolean => typeof window !== 'undefined' && typeof Worker !== 'undefined';

let engine: Promise<ElkLayout> | null = null;
let fallback: Promise<ElkLayout> | null = null;

const getFallback = () => (fallback ??= bundledEngine());

/** Run ELK on `graph`; falls back to the main thread if the worker cannot run. */
export async function runElk(graph: ElkNode): Promise<ElkNode> {
  engine ??= canUseWorker() ? workerEngine().catch(getFallback) : getFallback();
  const layout = await engine;
  try {
    return await layout(graph);
  } catch (err) {
    if (!(err instanceof Error && err.message.startsWith('ELK worker failed'))) throw err;
    console.warn(`${err.message}; using main-thread ELK.`);
    engine = getFallback();
    return (await engine)(graph);
  }
}
