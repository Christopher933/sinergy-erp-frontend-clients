# UI — Tarjeta de viaje (`components/trip-card/`)

Tarjeta de cada viaje en la vista Logística (`pages/logistics-board/`, abajo de 1280px).

## 2026-12-08 — Cancelar viaje suelta sus órdenes

- Al cancelar, las órdenes salen del viaje (se borran sus paradas) y quedan libres para otro viaje; en la nota del viaje queda qué órdenes llevaba. Camión y chofer ya no cuentan como ocupados.
- Si el chofer ya reportó entregas, no se puede cancelar: se cierra desde Retorno de unidad.
- La migración 1798970000000 soltó las órdenes de los 8 viajes que ya estaban cancelados.

## 2026-12-08 — Folio de la venta abre la orden encima

- En el itinerario del viaje, el folio de la orden (OSV-…) abre su detalle en ventana encima del viaje. Antes navegaba a Órdenes de venta con `openOrderId`.

## 2026-12-08 — Mapa del viaje más limpio y globo del cliente

- Mapa sin negocios, parques ni transporte de Google. Pines de gota chicos con el número (sucursal oscura, entregas índigo como el itinerario). El camión queda encima de la ruta y los pines.
- Globo de la entrega: número, folio y estado en la cabecera; nombre del cliente (abre su ficha en pestaña nueva), contacto, teléfono con WhatsApp, correo, dirección, notas, "Cómo llegar" y "Ver cliente". El contacto va solo en el globo, no en la lista.
- En el itinerario, el nombre del cliente abre su ficha en pestaña nueva.
- Tooltips largos (lo que falta de carta porte) ya bajan de línea en vez de cortarse (estilo global de `matTooltip`).

## 2026-12-08 — Folio de viaje legible

- Antes se mostraba el id corto (#d6dbc226). Ahora cada viaje tiene folio por día: MES + día + año corto, día de la semana y consecutivo, ej. **NOV926-LUN-1**.
- Se genera al crear el viaje (por organización y fecha de salida). La migración `1798940000000` renumeró todos los viajes existentes de todas las organizaciones.

## 2026-12-08 — Avance de la ruta

- Segunda fila: km · barra delgada con `entregadas/total` · fecha. `TripCardModel` suma `showProgress`, `progressLabel`, `progressPercent` y `progressNote` ("2 sin entregar · 3 por aprobar", en el tooltip). No se muestra en viajes cancelados ni sin órdenes.
- Por qué: ver de un vistazo cuánto lleva entregado cada ruta (LOG-03).

## 2026-12-02 — Fecha estándar y señales

- La fecha de la tarjeta usa `MMM d yy` (p. ej. `Dec 2 26`). `TripCardModel` suma `summaryLine` (entregas + clientes) para la tabla.
- `shipping` es `input.required` y la tarjeta usa `computed` (app sin zone.js).

## 2026-12-02 — Tarjeta móvil unificada

- Usa la forma global `.lp-card` (`src/app/core/styles/_list-page.scss`): folio + origen → destino + estado (`.lp-status`); km + fecha; clientes/destinos · unidad · chofer.
- Se quitó el bloque de fecha grande y la píldora de color. `TripCardModel` suma `detailLine` (la línea gris sin km). Por qué: misma tarjeta en todas las listas.
