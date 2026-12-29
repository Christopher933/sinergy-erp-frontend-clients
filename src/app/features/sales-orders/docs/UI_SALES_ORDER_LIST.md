# UI — Listado de órdenes de venta

## 2026-12-28 — Crédito por autorizar
- Etiqueta «Crédito por autorizar» o «Crédito no autorizado» en la lista y en el detalle.

## 2026-12-28 — Filtro Cliente
- En Filtros, un campo busca por razón social, nombre, teléfono, RFC o correo (`components/customer-filter/`). Se elige un cliente o la razón social completa, con todos los clientes que la comparten.
- Por qué: varios clientes tienen la misma razón social y la búsqueda por texto los mezclaba.
- «Razón social» pasa a «Razón social que vende» para no confundirla con la del cliente. El Excel y las tarjetas respetan el filtro.

## 2026-12-28 — Filtro Documento de entrega
- En Filtros: RE, CN, CR o N. La búsqueda acepta el folio completo («CR-201202») y cada orden muestra los suyos. El Excel respeta el filtro.
- Solo aparece si la empresa usa Facturación antes de salir.

## 2026-12-23 — Colores por usuario, marca IA y remisiones

- **Colores** (`row_colors`): botón de paleta en el encabezado y en el detalle. Cada usuario elige color por valor (celda o fila) o por columna; se guarda en su cuenta (`GET/PUT tenant/user-view-settings/:viewKey`).
- **IA** (`list_ai`): marca «IA» bajo el folio y filtro «Con IA / A mano».
- **Factura**: se agregan «Remisiones sin factura» y «Remisiones facturadas» (`remissions`). Una factura de varias remisiones cuenta para todas sus órdenes.
- Corregido: «Sin factura» devolvía las que sí tenían.

## 2026-12-23 — Lista según las reglas de la organización

- Las columnas salen de `rules` (`GET creation-settings`): sin `list_branch` se quita Sucursal (queda como filtro), sin `list_scope` se quita Inventario/Servicios, `list_notes` agrega Notas y `list_created_time` pone «Dec 3 4:32 PM» bajo el folio.
- `min_order_amount`: la orden que no lo cubre lleva «Bajo mínimo». Solo avisa.
- Filtro Factura: con o sin factura (`invoiced`), también en el Excel.
- Sin reglas (las demás organizaciones) la lista queda igual.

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
