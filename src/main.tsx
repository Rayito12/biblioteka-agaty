import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    const RELOAD_COOLDOWN_KEY = 'agaty_sw_reloaded_at';
    let reloading = false;

    const triggerSafeReload = () => {
      if (!hadController || reloading) return;
      const last = Number(sessionStorage.getItem(RELOAD_COOLDOWN_KEY) || 0);
      if (Date.now() - last <= 15000) return;
      reloading = true;
      sessionStorage.setItem(RELOAD_COOLDOWN_KEY, String(Date.now()));
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', triggerSafeReload);

    const activateWaiting = (reg: ServiceWorkerRegistration) => {
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            installing.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      });
    };

    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        activateWaiting(reg);
        reg.update().catch(() => undefined);

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => undefined);
          }
        });
        window.addEventListener('online', () => {
          reg.update().catch(() => undefined);
        });
        window.setInterval(() => {
          reg.update().catch(() => undefined);
        }, 15 * 60 * 1000);
      })
      .catch(() => {
        // Non-fatal if SW registration fails
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
