import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));

// PWA ligera: permite instalar la app con ícono. El service worker no guarda la app
// en caché (las versiones nuevas siguen llegando con AppUpdateService); ver public/sw.js.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('No se registró el service worker', err));
  });
}
