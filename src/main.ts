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

// Alto de pantalla (--app-h; en CSS por defecto 100dvh). En el iPhone con la app instalada,
// innerHeight, 100dvh y `position: fixed` a veces no cuentan la barra de estado (franja gris
// abajo) y sumarla a mano se pasaba (la barra verde se iba con el scroll). Ahí la app
// siempre ocupa la pantalla completa, así que se toma el alto de `screen`. iPad (pantalla
// dividida, ventanas), Android y navegador se quedan con 100dvh.
// La app instalada se detecta también con display-mode: en iOS recientes navigator.standalone
// no siempre viene y el ajuste no se aplicaba (franja de ~59 pt abajo en todas las vistas).
const nav = navigator as Navigator & { standalone?: boolean };
const isIosPhone = /iPhone|iPod/.test(navigator.userAgent);
const isInstalledApp =
  nav.standalone === true ||
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: fullscreen)').matches;
if (isIosPhone && isInstalledApp && Math.min(screen.width, screen.height) < 768) {
  const fitAppHeight = () => {
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    const height = portrait
      ? Math.max(screen.width, screen.height)
      : Math.min(screen.width, screen.height);
    document.documentElement.style.setProperty('--app-h', `${height}px`);
  };
  fitAppHeight();
  window.addEventListener('resize', fitAppHeight);
  window.addEventListener('orientationchange', () => window.setTimeout(fitAppHeight, 150));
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
