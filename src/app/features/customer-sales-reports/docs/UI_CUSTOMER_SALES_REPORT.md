# UI — Reporte de ventas clientes

## 2026-12-02 — Tarjeta móvil unificada

- Tarjetas (< 1280px) con `.lp-card` de solo lectura: #lugar + cliente; comprado + órdenes; RFC · ticket.

## 2026-12-02 — Tabla con scroll interno

La tarjeta "Top de clientes" lleva `.sr-card--table`: en escritorio (≥1280px) la tabla toma el alto libre con scroll propio y la página no se desplaza (estilos compartidos de `zona-norte-reports/styles/_report-page.scss`).

## 2026-12-02 — Misma estructura que el Reporte de ventas

`app-page-header` con "Descargar Excel" (28px), barra de filtros con segmentado de periodo y razón social → sucursal, chips y "Limpiar todos", KPIs en `app-stat-strip` (Clientes con líder · Órdenes · Total comprado · Ticket promedio), barras por sucursal en tarjeta plana y top de clientes en tabla (≥1280px) o tarjetas. Estado en signals (zoneless). Estilos comunes en `zona-norte-reports/styles/_report-page.scss`. Mismos endpoints, cálculos y permisos.

Misma barra de periodo y combos que el reporte de ventas. Sin toggle de vistas.

- Título: **Reporte de ventas clientes**
- Subtítulo: `view_label` + `filters_applied.period_label`
- Métricas: ventas (órdenes) y total comprado. Sin unidades/consumo.
- Filtros: razón social → sucursal
- Periodo: `app-report-period-selector` con `includeYear` y `monthAsServerPreset`
- Excel: `GET /tenant/customer-sales-reports/export/excel`

Permiso de menú: `customer_sales_report:ViewMenu`.
