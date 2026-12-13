# UI — POS: diálogos de caja con formato de modal

Diálogos de caja que usan el formato completo de "Crear cliente" en escritorio y celular: código de caja/vendedor (`components/seller-code-dialog/`) y corte parcial (`components/partial-shift-dialog/`).

Estilos: `sheet.pos-modal('<host>')` en `styles/_pos-modal.scss`, expuesto desde `styles/_pos-dialog-sheet.scss` (`@forward`). El mixin `pos-dialog-sheet` (solo celular) sigue igual para los demás diálogos.

## 2026-12-12 — Detalle del corte: ojito del ticket
- En «Movimientos de caja» y en las ventas de cada parcial, el folio lleva el ojito para ver el ticket (como en las demás tablas con órdenes).

## 2026-12-12 — Detalle del corte: MXN junto a los pesos
- Donde salen pesos y dólares juntos, los pesos llevan «MXN» («$1,000.00 MXN + USD 100.00»). Los importes grandes de la cuenta llevan «MXN» y las columnas de la tabla de movimientos dicen «(MXN)».

## 2026-12-12 — Caja según las notas de contabilidad
- Componentes nuevos:
  - `cash-count`: contador de efectivo con pestañas Pesos / Dólares y el total en cada pestaña; billetes, monedas MXN ($10, $5, $2, $1), centavos a mano e importe por fila. Sin texto de ayuda.
  - `cash-balance-table`: tabla Pesos | Dólares con Fondo (aparte) · + Entró · − Parciales · − Salidas = Saldo sin fondo · Debe haber con fondo. Si recibe lo contado agrega Contado, Diferencia por moneda y Se entrega (contado − fondo). Abajo, el total en pesos al TC.
- **Caja esperada** (POS › Cortes) usa la tabla: ahora salen fondo, cobrado y retiros en USD.
- **Corte parcial**: formato de modal con espacios, monedas y «Total retirado en pesos» (pesos + USD × TC). Las ventas desde el parcial anterior van plegadas.
- **Cerrar corte del día (final)**: paso 1, contar toda la caja (con el fondo); paso 2, la tabla compara pesos y dólares por separado. El fondo ya no se entrega ni cuenta en el saldo.
- **Salida de dinero**: separación entre campos y comentario de 3 renglones.
- Barra: «Corte parcial (retiro)» y «Cerrar corte del día» (resaltado), con tooltip de qué hace cada uno.
- Detalle del corte: cada parcial con dólares muestra también su total en pesos.

## 2026-12-12 — Detalle del corte más claro
- Petición: la vista confundía. `shift-ledger` ahora va en este orden:
  - El fondo, en una línea gris aparte.
  - La cuenta: **Entró en efectivo − Salidas − Retirado en parciales = Debe haber en caja** (sin fondo). Al cierre agrega «Se entregó» y «Diferencia».
  - **Movimientos de caja** con la columna «Saldo en caja» después de cada movimiento.
  - **Cortes parciales**, solo si los hay y plegables, con las ventas que cubre cada uno.
  - Al final, **Abonos a crédito**, en una caja punteada «Aparte · no suman al corte».
- Se quitaron el bloque «Después del último parcial» y la sección de salidas. Las salidas ya salen en los movimientos.

## 2026-12-11 — Cortes: fondo aparte, dólares y salida de dinero
- Barra de Caja: **Fondo** (pesos + USD, aparte) y **Saldo caja** (sin fondo, USD al tipo de cambio). Botón nuevo **Salida de dinero** (`cash-outflow-dialog`): pesos o dólares, motivo Gasto o Vale y comentario obligatorio; sin autorización.
- Abrir corte: el fondo viene en $1,000 y USD 100 para confirmar.
- Corte parcial: muestra pesos, dólares y **total en pesos** al tipo de cambio, y las órdenes que entraron desde el parcial anterior.
- Cerrar corte: fondo aparte, salidas restadas, saldo sin fondo y **se entrega** = contado − fondo.
- Pestaña Cortes: cada parcial con sus órdenes; bloques de salidas de dinero y abonos a crédito.
- Detalle del corte (`shift-ledger`): resumen, parciales con órdenes, salidas, abonos y movimientos de caja.

## 2026-12-04 — Código de caja compacto en celular

- `seller-code-dialog`: en celular (< 640px) ya no es pantalla completa; es una tarjeta de ~420px arriba de la pantalla para que el teclado no la tape.
- El código se teclea grande y centrado (tipo PIN, 22–24px).

## 2026-12-02 — Modales con el formato nuevo

- Header de 56px (título + subtítulo, X fantasma de 32px), cuerpo 16px 20px como único scroll, etiquetas arriba (13px/500), campos `.pdm-input` de 34px (40px y letra de 16px en <640px), footer fijo con zona segura (Cancelar fantasma / primario), radio 14px y sombra suave; pantalla completa en <640px.
- Corte parcial: Pesos / Dólares como pestañas subrayadas fijas; los contadores de billetes no cambian (en celular crecen a 40px con letra de 16px).
- Ancho 480px en ambos (`maxWidth: '95vw'`, `maxHeight: '90vh'`). Siguen con `panelClass: 'pos-dialog-panel'` y dentro del overlay del POS; el panel se ubica con `:has(<host>)`.
- La X hace lo mismo que Cancelar. Validaciones, `disableClose` y resultados sin cambios.
