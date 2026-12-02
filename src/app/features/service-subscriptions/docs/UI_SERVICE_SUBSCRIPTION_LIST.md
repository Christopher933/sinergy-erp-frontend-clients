# UI — Suscripciones

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) el listado no desplaza la página: encabezado y filtros fijos, el panel de la tabla toma el alto libre con scroll propio, encabezado fijo y paginación debajo. Clases `sub-shell` / `sub-page--list` en el listado; regla `&:has(> app-service-subscription-list)` en `main-layout.scss`.
