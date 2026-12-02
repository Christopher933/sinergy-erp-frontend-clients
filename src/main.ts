import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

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
