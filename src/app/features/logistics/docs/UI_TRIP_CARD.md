# UI — Tarjeta de viaje (`components/trip-card/`)

Tarjeta de cada viaje en Viajes (`pages/trips-list/`) y en el tablero de Logística (`pages/logistics-dashboard/`).

## 2026-12-02 — Tarjeta móvil unificada

- Usa la forma global `.lp-card` (`src/app/core/styles/_list-page.scss`): folio + origen → destino + estado (`.lp-status`); km + fecha; clientes/destinos · unidad · chofer.
- Se quitó el bloque de fecha grande y la píldora de color. `TripCardModel` suma `detailLine` (la línea gris sin km). Por qué: misma tarjeta en todas las listas.
