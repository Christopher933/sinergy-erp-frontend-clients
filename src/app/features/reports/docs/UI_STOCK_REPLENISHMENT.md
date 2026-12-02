# UI — Reporte de requerimiento

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) la hoja toma el alto libre bajo encabezado, filtros y totales, con scroll propio (barra horizontal visible abajo). Antes usaba `max-height: calc(100dvh - 10.6rem)`, que no contaba las tarjetas de arriba y dejaba scroll de página. Regla `&:has(> app-stock-replenishment-page)` en `main-layout.scss`.
