# UI — App instalable (PWA)

## 2026-12-02 — PWA ligera

- `public/manifest.webmanifest`, íconos en `public/icons/`, `public/sw.js`, `public/offline.html`; registro en `main.ts`.
- El service worker no guarda la app ni el API en caché: las versiones nuevas siguen llegando con `AppUpdateService`. Solo muestra `offline.html` sin internet.
- `app-install-app-hint`: botón "Instalar" (Android/Chrome) o instrucciones Compartir → Agregar a inicio (iOS). Se oculta 30 días al cerrarlo.
- En celular requiere HTTPS.
