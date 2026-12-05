# UI — POS: diálogos de caja con formato de modal

Diálogos de caja que usan el formato completo de "Crear cliente" en escritorio y celular: código de caja/vendedor (`components/seller-code-dialog/`) y corte parcial (`components/partial-shift-dialog/`).

Estilos: `sheet.pos-modal('<host>')` en `styles/_pos-modal.scss`, expuesto desde `styles/_pos-dialog-sheet.scss` (`@forward`). El mixin `pos-dialog-sheet` (solo celular) sigue igual para los demás diálogos.

## 2026-12-04 — Código de caja compacto en celular

- `seller-code-dialog`: en celular (< 640px) ya no es pantalla completa; es una tarjeta de ~420px arriba de la pantalla para que el teclado no la tape.
- El código se teclea grande y centrado (tipo PIN, 22–24px).

## 2026-12-02 — Modales con el formato nuevo

- Header de 56px (título + subtítulo, X fantasma de 32px), cuerpo 16px 20px como único scroll, etiquetas arriba (13px/500), campos `.pdm-input` de 34px (40px y letra de 16px en <640px), footer fijo con zona segura (Cancelar fantasma / primario), radio 14px y sombra suave; pantalla completa en <640px.
- Corte parcial: Pesos / Dólares como pestañas subrayadas fijas; los contadores de billetes no cambian (en celular crecen a 40px con letra de 16px).
- Ancho 480px en ambos (`maxWidth: '95vw'`, `maxHeight: '90vh'`). Siguen con `panelClass: 'pos-dialog-panel'` y dentro del overlay del POS; el panel se ubica con `:has(<host>)`.
- La X hace lo mismo que Cancelar. Validaciones, `disableClose` y resultados sin cambios.
