# UI — Listado de órdenes de venta

## 2026-12-02 — Ajustes en celular

- "Limpiar filtros" solo con ícono (`.list-filters__clear` vacío, con `aria-label` y `data-tip`).
- < 640px: Tendencia y Descargar Excel solo con ícono; "Crear" conserva el texto. Cabe en 375px.
- Tarjetas: una columna en celular, folio tabular, pie con línea fina, sin sombra.

## 2026-12-02 — Estructura base y modal de filtros

- Afuera: búsqueda ("folio o cliente"), Estado, Pago, Fecha y Solo crédito. Razón social, Sucursal, Tipo y Origen del cobro en el modal "Filtros".
- Sin filtro de cliente: la búsqueda ya busca por cliente en el backend.
- "Tendencia" abre la gráfica bajo demanda. Stats: ver `UI_SALES_ORDER_LIST_STATS.md`.
