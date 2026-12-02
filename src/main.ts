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
document.addEventListener(
  'touchmove',
  (event: TouchEvent) => {
    if (event.touches.length > 1) blockPinch(event);
  },
  { passive: false },
);

// Alto real de la pantalla, SOLO en la app instalada (PWA). Ahí iOS no cuenta la barra
// de estado en 100vh/100dvh y quedaba una franja vacía abajo; innerHeight sí es el alto
// completo. En Safari/Chrome normal no se toca nada: los estilos usan 100dvh como siempre
// (`var(--app-h, 100dvh)`), que ya sigue a la barra del navegador.
const isInstalledApp =
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
if (isInstalledApp) {
  const setAppHeight = () => document.documentElement.style.setProperty('--app-h', `${window.innerHeight}px`);
  setAppHeight();
  window.addEventListener('resize', setAppHeight);
  window.addEventListener('orientationchange', () => setTimeout(setAppHeight, 250));
}

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));

// PWA ligera: permite instalar la app con ícono. El service worker no guarda la app
// en caché (las versiones nuevas siguen llegando con AppUpdateService); ver public/sw.js.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('No se registró el service worker', err));
  });
}
