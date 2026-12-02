# UI — App instalable (PWA)

## 2026-12-02 — Pantalla completa en la app instalada (iOS)

- En la app instalada de iOS (barra de estado translúcida) `100vh`/`100dvh` no cuentan la barra de estado y dejaban una franja vacía abajo. Solo en modo app instalada (`display-mode: standalone` / `navigator.standalone`), `main.ts` guarda el alto real en `--app-h`; en Safari/Chrome normal no se define y queda `100dvh` (`window.innerHeight`, se actualiza al girar o redimensionar) y todos los estilos usan `var(--app-h, 100dvh)` (layout y modales a pantalla completa).
- Modales en celular: el panel deja libre la barra de estado (`env(safe-area-inset-top)`); antes el encabezado del detalle quedaba debajo del reloj. Solo paneles de diálogo; menús y autocompletes no se mueven. Los pies de modal ya libran la barra de inicio.

## 2026-12-02 — PWA ligera

- `public/manifest.webmanifest`, íconos en `public/icons/`, `public/sw.js`, `public/offline.html`; registro en `main.ts`.
- El service worker no guarda la app ni el API en caché: las versiones nuevas siguen llegando con `AppUpdateService`. Solo muestra `offline.html` sin internet.
- `app-install-app-hint`: botón "Instalar" (Android/Chrome) o instrucciones Compartir → Agregar a inicio (iOS). Se oculta 30 días al cerrarlo.
- En celular requiere HTTPS.
