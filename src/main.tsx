import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { dismissBootSplash, SPLASH_MAX_WAIT_MS } from './lib/splash';

// Filet de sécurité absolu : garantit que le splash ne peut jamais rester bloqué
window.setTimeout(() => {
  dismissBootSplash();
}, SPLASH_MAX_WAIT_MS + 1000);

// Rechargement automatique unique si un chunk lazy a été remplacé par un nouveau déploiement
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const key = 'tee2beer:preload-reloaded';
    const last = Number(window.sessionStorage.getItem(key) ?? '0');
    if (Date.now() - last > 15_000) {
      window.sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        const notifyUpdate = () => {
          window.dispatchEvent(new CustomEvent('tee2beer-sw-update', { detail: registration }));
        };

        if (registration.waiting && navigator.serviceWorker.controller) {
          notifyUpdate();
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdate();
            }
          });
        });
      })
      .catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
);
