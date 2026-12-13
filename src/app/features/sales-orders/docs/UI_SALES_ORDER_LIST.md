# UI — Listado de órdenes de venta

## 2026-12-12 — Ojo de ticket junto al folio
- En la tabla, junto al folio va el ojo que abre la vista previa del ticket (`app-order-ticket-button`) sin abrir la orden. También se agregó en Órdenes del cliente y en Órdenes por vendedor (Zona Norte).

## 2026-12-05 — Buscar por UUID

El buscador del listado acepta el UUID de la factura (completo o un pedazo); placeholder "Buscar folio, cliente o UUID…". La búsqueda la hace el backend.

## 2026-12-02 — Tarjeta móvil unificada

- Las tarjetas (< 1280px) usan la forma global `.lp-cards` / `.lp-card` (`_list-page.scss`), igual que OC y cotizaciones.
- Fila 1: folio · cliente · estado (`lp-status`). Fila 2: total + moneda · fecha `MMM d yy`. Fila 3 (gris): pago · factura · tipo · sucursal.
- Se borró el CSS propio (`.so-feed`, `.so-card`); paginador con `.lp-cards__pager`.
- Detalle en celular: tarjetas de productos, pagos y documentos con el mismo borde, radio, padding (.65rem .8rem) y tipografía (título 14px/600, montos tabulares).

## 2026-12-02 — Ajustes en celular

- "Limpiar filtros" solo con ícono (`.list-filters__clear` vacío, con `aria-label` y `data-tip`).
- < 640px: Tendencia y Descargar Excel solo con ícono; "Crear" conserva el texto. Cabe en 375px.
- Tarjetas: una columna en celular, folio tabular, pie con línea fina, sin sombra.

## 2026-12-02 — Estructura base y modal de filtros

- Afuera: búsqueda ("folio o cliente"), Estado, Pago, Fecha y Solo crédito. Razón social, Sucursal, Tipo y Origen del cobro en el modal "Filtros".
- Sin filtro de cliente: la búsqueda ya busca por cliente en el backend.
- "Tendencia" abre la gráfica bajo demanda. Stats: ver `UI_SALES_ORDER_LIST_STATS.md`.
