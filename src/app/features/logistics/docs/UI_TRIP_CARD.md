# UI — Tarjeta de viaje (`components/trip-card/`)

Tarjeta de cada viaje en la vista Logística (`pages/logistics-board/`, abajo de 1280px).

## 2026-12-02 — Fecha estándar y señales

- La fecha de la tarjeta usa `MMM d yy` (p. ej. `Dec 2 26`). `TripCardModel` suma `summaryLine` (entregas + clientes) para la tabla.
- `shipping` es `input.required` y la tarjeta usa `computed` (app sin zone.js).

## 2026-12-02 — Tarjeta móvil unificada

- Usa la forma global `.lp-card` (`src/app/core/styles/_list-page.scss`): folio + origen → destino + estado (`.lp-status`); km + fecha; clientes/destinos · unidad · chofer.
- Se quitó el bloque de fecha grande y la píldora de color. `TripCardModel` suma `detailLine` (la línea gris sin km). Por qué: misma tarjeta en todas las listas.
