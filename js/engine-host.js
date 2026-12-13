// One shared Stockfish worker for the whole app (lazy).
import { Engine } from './engine.js';
let engine = null;
let ready = null;
export const engineState = { loading: false, ok: false, error: null };

export function getEngine() {
  // a worker that crashed or stopped answering is replaced, so one bad moment never locks the app for the rest of the visit
  if (ready && engine && engine.failed) { try { engine.terminate(); } catch (e) { /* ignore */ } engine = null; ready = null; engineState.ok = false; }
  if (!ready) {
    engineState.loading = true;
    try { engine = Engine.browser('engine/stockfish-19-lite-single.js'); } catch (e) { engineState.error = e; return Promise.reject(e); }
    ready = engine.init().then(() => { engineState.ok = true; engineState.loading = false; return engine; }).catch((e) => { engineState.error = e; engineState.loading = false; ready = null; throw e; });
  }
  return ready;
}
export function stopEngine() { if (engine && !engine.failed) engine.stop(); }
/** Leaving a page: stop the running search and drop the searches that page queued, so the next page never waits behind them. */
export function abandonEngineWork() { if (engine && !engine.failed) engine.abandonQueued(); }
