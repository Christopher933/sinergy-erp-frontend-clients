import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Instalación (Android/Chrome/Edge): el navegador avisa una sola vez y puede ser antes de
// que Angular arranque o estando en el login. Se guarda aquí para PwaInstallService.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  (window as unknown as { __pwaInstallPrompt?: Event | null }).__pwaInstallPrompt = event;
});

// Sin zoom: la app debe sentirse nativa. El viewport ya lleva maximum-scale=1 (sin zoom al
// enfocar un input) y user-scalable=no; iOS ignora esto último, así que se cancela el
// gesto de pellizco. Visores de PDF (iframe) o cualquier zona con [data-allow-zoom] sí hacen zoom.
const blockPinch = (event: Event) => {
  const target = event.target as Element | null;
  if (target?.closest?.('[data-allow-zoom]')) return;
  event.preventDefault();
};
document.addEventListener('gesturestart', blockPinch, { passive: false });
document.addEventListener('gesturechange', blockPinch, { passive: false });
// Sin listener de `touchmove` no pasivo: obligaba al navegador a esperar a JS en cada
// desplazamiento y el scroll se trababa (sobre todo al abrir el teclado en el login).
// El pellizco ya lo cubren `gesturestart/gesturechange` (iOS) y user-scalable=no (Android).

// Alto de pantalla: se usa 100dvh (CSS). En la app instalada de iOS, innerHeight y los
// elementos `position: fixed` miden menos que la pantalla (no cuentan la barra de estado)
// y dejaban una franja abajo; 100dvh sí llega hasta abajo. Por eso no se calcula aquí.

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));

// PWA ligera: permite instalar la app con ícono. El service worker no guarda la app
// en caché (las versiones nuevas siguen llegando con AppUpdateService); ver public/sw.js.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('No se registró el service worker', err));
  });
}
