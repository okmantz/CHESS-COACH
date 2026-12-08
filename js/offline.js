// Offline support: install the service worker, keep saved data from being evicted, and offer updates without surprise reloads.
import { h } from './ui.js';

export function setupOffline() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  const hadController = !!navigator.serviceWorker.controller;
  let asked = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    const offer = (worker) => {
      if (!worker || !hadController || document.querySelector('.update-bar')) return;
      document.body.append(h('div.update-bar', { role: 'status' }, h('span', 'New version ready'),
        h('button.btn.small.primary', { onclick: () => { asked = true; worker.postMessage('skip'); } }, 'Reload'),
        h('button.btn.small', { onclick: (e) => e.currentTarget.parentElement.remove() }, 'Later')));
    };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    });
  }).catch((e) => console.warn('SW', e));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

/** {ready, cached, total} for the build that is serving this page, or null if there is none yet. */
export async function offlineStatus() {
  const sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
  if (!sw) return null;
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(null), 2500);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve({ ...e.data, ready: e.data.cached >= e.data.total }); };
    sw.postMessage('status', [ch.port2]);
  });
}
