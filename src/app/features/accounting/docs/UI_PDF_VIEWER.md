# UI — Visor de PDF

## 2026-12-02 — Visor ajustado en iPad, iPhone y Android

- En táctil (`(hover: none), (pointer: coarse)`) el PDF ya no va en un iframe: Safari solo pintaba la primera hoja a su tamaño (chica a la izquierda, sin desplazar). Ahora se dibuja con pdf.js (`pdfjs-dist` 4.10.38, build legacy) en canvas, cada hoja ajustada al ancho del visor, con scroll y zoom (−, +, ajustar) en una barra flotante abajo. Se re-dibuja al girar la pantalla.
- El worker se sirve como asset (`angular.json` → `/assets/pdfjs/pdf.worker.min.mjs`). pdf.js se carga solo al abrir el visor en táctil (import dinámico). En computadora se queda el visor del navegador (iframe).
- Alto del visor en `dvh` y limitado por las áreas seguras: antes 92vh pasaba debajo de la barra de Safari en iPad (el ticket se cortaba abajo).
- Límite de 12 MP por canvas (Safari deja de pintar canvas muy grandes).
