# UI — App instalable (PWA)

## 2026-12-04 — Franja abajo: bug de iOS 26 (WebKit 301108)

El ajuste anterior no bastó: en iOS 26 la app instalada con `viewport-fit=cover` y barra translúcida deja el viewport corto por el alto de la barra de estado mientras el documento mida menos que la pantalla, y WebKit recorta todo lo que pase de ahí (por eso estirar el marco o el menú no servía: el menú se cortaba en la misma línea). Ahora `styles.scss` hace más alto el `<html>` solo en `display-mode: standalone/fullscreen`: `min-height: min(100lvh, calc(100% + env(safe-area-inset-top)))`. Con el tope de 100lvh no hay scroll donde el bug no existe. Solo se puede comprobar en un iPhone real (Chrome no reproduce el viewport corto).

## 2026-12-04 — Franja abajo en el iPhone instalado

- `main.ts` detecta la app instalada también con `display-mode: standalone/fullscreen` (y solo en iPhone). En iOS recientes `navigator.standalone` no siempre viene, `--app-h` se quedaba en 100dvh y todas las vistas terminaban unos 59 pt antes del borde.
- El menú móvil (`.layout-sidebar`) usa `height: var(--app-h)` en lugar de `inset: 0`, que seguía al viewport corto.

## 2026-12-03 — Sin contenido cortado abajo (iPhone instalado)

- `.layout-shell` ahora es `position: fixed` (arriba, a lo ancho): con `html`/`body` en `overflow: hidden`, el marco en el flujo quedaba recortado al alto que reporta iOS y lo último de cada vista no se veía.
- `.main-workspace` en celular deja abajo `env(safe-area-inset-bottom)` para que el paginador y las últimas tarjetas no queden bajo la barra de inicio.

## 2026-12-03 — La barra verde ya no se desplaza (iPhone instalado)

- Sumar la barra de estado a `100dvh` hacía el marco más alto que la pantalla: la página se desplazaba y la barra verde quedaba bajo la hora.
- Ahora `--app-h` es `100dvh` y, solo en iPhone con la app instalada, `main.ts` lo fija con el alto de `screen` (la app siempre ocupa la pantalla completa). iPad, Android y navegador se quedan en `100dvh`.
- Con el marco de la app (`.has-app-chrome`), `html` y `body` no se desplazan (`overflow: hidden`); cada vista tiene su propio scroll.

## 2026-12-02 — Sin franja gris abajo en iOS instalado (todas las vistas)

- Causa: en iPhone/iPad con la app instalada `100dvh` no incluye la barra de estado, así que el marco de la app (y el menú en celular) terminaba ~55pt arriba del borde y se veía el fondo gris de la página. Ahora hay una variable `--app-h` en `styles.scss` (100dvh; en iOS instalado `100dvh + env(safe-area-inset-top)`), que usa `.layout-shell` y las reglas que ya leían `var(--app-h, 100dvh)` (menú, modales a pantalla completa). Navegador y Android sin cambio.

## 2026-12-02 — Overlay hasta el borde inferior en iOS instalado

- En iPhone/iPad con la app instalada (barra translúcida) el alto reportado no incluye la barra de estado: el fondo oscuro de los modales y las hojas inferiores se quedaban ~50pt arriba del borde. Solo en iOS instalado (`@supports (-webkit-touch-callout: none)` + `display-mode: standalone`) el contenedor de modales mide `100dvh + env(safe-area-inset-top)`.

## 2026-12-02 — Modales sin pisar la hora (iPad y celular)

- iPad/tablets táctiles (≥769px): el contenedor del overlay deja libres las áreas seguras + 8px y el modal se centra ahí, con alto máximo de ese espacio (`styles.scss`).
- Detalles de OC y cotización (y el de lote): ocupaban casi toda la altura con posición fija y el borde de arriba quedaba bajo la hora; ahora descuentan las áreas seguras. La OV recibe el mismo tope.
- Celular: la regla de `padding-top` con el área segura en los modales sube de ≤767px a ≤768px.

## 2026-12-02 — iPad / tablet: espacio para la barra de estado

En iPad con la app instalada (≥1024px usa el layout de escritorio, sin la barra móvil) la hora, señal y batería se dibujaban encima de la app. `.layout-shell` deja `env(safe-area-inset-top/left/right)` de relleno desde 1024px; en computadora vale 0 y en celular ya lo resolvía la barra móvil. Android (Samsung) normalmente reporta 0 porque su barra de estado no se superpone.

## 2026-12-02 — Franja verde abajo: fondo partido

El alto del layout es el mismo que en la 0.0.243 (`100dvh`), pero iOS a veces mide la app instalada más corta que la pantalla y asomaba el fondo de la página, que era verde. En celular el fondo de `html/body` (`has-app-chrome`) ahora es gris (`#f3f4f6`, el del contenido) con solo la mitad de arriba verde (detrás del reloj y la barra). Lo que asome abajo se confunde con la página. No depende de medir la pantalla.

## 2026-12-02 — Corrección: franja verde abajo (se revierte innerHeight)

- El cálculo con `innerHeight` (`--app-h`) y el marco `position: fixed; inset: 0` empeoraron la app instalada en iPhone: ambos miden menos que la pantalla (no cuentan la barra de estado) y aparecía la franja verde abajo en todas las vistas. Antes, con `100dvh`, el layout sí llenaba la pantalla (Clientes se veía completo).
- Se quitó el cálculo de `main.ts` y el marco fijo: `--app-h` ya no se define, así que todos los `var(--app-h, 100dvh)` vuelven a ser `100dvh` (y los `100vh`, `100vh`), igual que antes.
- Lo que sí fallaba eran los modales: el contenedor de la CDK (`.cdk-overlay-container`, `position: fixed; height: 100%`) medía menos que la pantalla. Ahora mide `100dvh`.
- Se mantiene el espacio para la barra de estado en modales a pantalla completa.

## 2026-12-02 — Instalar en Android sin perder el aviso

- `beforeinstallprompt` (Android / Chrome / Edge) llega una sola vez y muchas veces antes de entrar (en el login), cuando el aviso todavía no existía: se perdía y nunca salía "Instalar". Ahora `main.ts` lo guarda desde el arranque y `PwaInstallService` (`core/services/pwa-install.service.ts`) lo usa: `platform()` = `native` (diálogo nativo) / `ios` (instrucciones) / `null`.
- `app-install-app-hint` usa el servicio. Si el usuario lo cerró, puede instalar desde el menú: botón "Instalar app" arriba del usuario (solo si se puede instalar y aún no está instalada). En iPhone abre las instrucciones Compartir → Agregar a inicio (Apple no permite abrir la instalación desde código).
- Manifiesto: `display_override` solo `standalone` (se quitó `window-controls-overlay`, que en escritorio cambiaba la barra de título).
- Verificado en local: manifiesto `application/manifest+json`, íconos 192/512/maskable y `sw.js` responden 200.

## 2026-12-02 — Pantalla completa en la app instalada (iOS)

- En la app instalada de iOS (barra de estado translúcida) `100vh`/`100dvh` no cuentan la barra de estado y dejaban una franja vacía abajo. Solo en modo app instalada (`display-mode: standalone` / `navigator.standalone`), `main.ts` guarda el alto real en `--app-h`; en Safari/Chrome normal no se define y queda `100dvh` (`window.innerHeight`, se actualiza al girar o redimensionar) y todos los estilos usan `var(--app-h, 100dvh)` (layout y modales a pantalla completa). Se extendió a toda la app: los 29 usos restantes de `100vh` (POS, Contabilidad, Usuarios, Leads, Mesa de control, modales de compra/venta, etc.) también usan `var(--app-h, 100vh)`; fuera de la app instalada el valor no cambia.
- Respaldo: en la app instalada el marco principal (`.layout-shell`) va `position: fixed; inset: 0`, pegado a las 4 orillas; no depende de `100dvh` ni de `innerHeight` (en iPhone seguía viéndose la franja verde abajo).
- Modales en celular: el panel deja libre la barra de estado (`env(safe-area-inset-top)`); antes el encabezado del detalle quedaba debajo del reloj. Solo paneles de diálogo; menús y autocompletes no se mueven. Los pies de modal ya libran la barra de inicio.

## 2026-12-02 — PWA ligera

- `public/manifest.webmanifest`, íconos en `public/icons/`, `public/sw.js`, `public/offline.html`; registro en `main.ts`.
- El service worker no guarda la app ni el API en caché: las versiones nuevas siguen llegando con `AppUpdateService`. Solo muestra `offline.html` sin internet.
- `app-install-app-hint`: botón "Instalar" (Android/Chrome) o instrucciones Compartir → Agregar a inicio (iOS). Se oculta 30 días al cerrarlo.
- En celular requiere HTTPS.
