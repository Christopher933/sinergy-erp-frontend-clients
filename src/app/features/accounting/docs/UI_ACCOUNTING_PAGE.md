# UI — Caja y cuentas

Página `pages/accounting-page` con pestañas: Caja del día, Ventas cobradas, Cuentas por pagar, Cuentas por cobrar, Flujo de deuda, Rep. Vent. Cost. Prom y Factura público en general. Estándar de vistas: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`. API: `src/api/accounting/docs/UI_ACCOUNTING.md` del backend.

## 2026-12-03 — Rediseño con la estructura base

A petición ("los stats sí, pero más chicos"):

- **Página:** `app-page-header` con las secciones como pestañas del header (la explicación de cada una en el tooltip). Filtros sin etiqueta de 28px (34px en táctil): búsqueda, razón social o sucursal, periodo y Actualizar. El resumen del día de caja pasa a `app-stat-strip`.
- **Pestañas:** los números grandes con barras pasan a `app-stat-strip` compacto; el selector de moneda y botones a 28/34px; los textos largos de ayuda quedan en tooltip. Tabla a partir de 1280px y tarjetas `.lp-card` con paginador abajo. Fechas `MMM d yy`.
  - Cuentas por cobrar y por pagar: tira con saldos MXN/USD, total en pesos y TC; tabla con montos a la derecha y número de órdenes debajo.
  - Caja del día: una tira con cobrado, público en general, facturadas, cortes y corte abierto (cada celda abre su diálogo). Ventas cobradas: la tira por forma de pago también filtra; filtros activos como chips.
  - Flujo de deuda, costo promedio y factura global: misma estructura; leyendas e información en el botón "i" o tooltip.
- Solo presentación: servicios, exportaciones, diálogos y filtros siguen igual.
