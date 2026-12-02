# UI — CRM

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) la página no se desplaza: header, stats y filtros fijos; la tabla toma el alto libre con scroll propio, encabezado fijo y paginación debajo. La barra horizontal queda siempre visible. Regla `&:has(> app-crm-inbox)` en `main-layout.scss`; tarjetas sin cambios.

## 2026-12-02 — Limpiar filtros como ícono

Se quitó el texto "Limpiar todos" y el estilo local: queda el botón de ícono con tooltip.

## 2026-12-02 — Responsive

Tarjetas abajo de 1280px y filtros en 2 columnas en celular.
## 2026-12-01 — Estructura base

Header con periodo compacto, tira de 4 stats que filtran, filtros sin etiquetas de 28px, chips y tabla densa.

