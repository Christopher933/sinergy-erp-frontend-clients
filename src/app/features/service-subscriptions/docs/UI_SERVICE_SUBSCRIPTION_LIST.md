# UI — Suscripciones

## 2026-12-02 — Tarjeta móvil unificada

- Tarjetas con `.lp-card` abajo de 1280px (antes abajo de 800px; la tabla queda solo desde 1280px como en el resto): cliente + estado; mensual + meses cubiertos; servicio · razón social · vigencia. Se quitó la píldora de color y la barra de avance de la tarjeta.

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) el listado no desplaza la página: encabezado y filtros fijos, el panel de la tabla toma el alto libre con scroll propio, encabezado fijo y paginación debajo. Clases `sub-shell` / `sub-page--list` en el listado; regla `&:has(> app-service-subscription-list)` en `main-layout.scss`.
