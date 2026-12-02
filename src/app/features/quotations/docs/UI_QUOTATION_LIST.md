# UI — Listado de cotizaciones

## 2026-12-02 — Tarjeta móvil unificada

Tarjetas (< 1280px) con la forma global `.lp-card`: folio · cliente · estado; total MXN · "Vence/Venció" o fecha `MMM d yy` (rojo y barra `--alert` si venció); vendedor · tipo · sucursal · razón social en gris. Esqueletos al cargar en lugar del texto. Se borró `.qt-feed` / `.qt-card`. En el detalle, cada línea es una tarjeta separada (antes una lista con divisores) y documentos/correos usan el mismo padding y tipografía.

## 2026-12-02 — Limpiar filtros como ícono y tarjetas

"Limpiar filtros" queda solo como ícono (`aria-label` y `data-tip`), sin texto. Tarjetas móviles: padding 10/12px, foco visible y textos largos en una línea con "…".

## 2026-12-01 — Estructura base de vistas

Usa `app-page-header`, `app-stat-strip` y `app-filter-chips` (src/app/core/docs/UI_LIST_PAGE_STANDARD.md). Stats: Cotizaciones (total del filtro), Vigentes, Vencidas, Convertidas y Canceladas (de la página visible); las de estado filtran, Vencidas solo informa. Filtros en la fila (búsqueda, razón social, sucursal, estado, tipo, vendedor, fecha) y en hoja "Filtros" en táctil; ya no usa la barra de órdenes de venta. Tabla desde 1280px; si no cabe se ocultan Tipo → Vence → Sucursal → Vendedor y su dato pasa debajo de otra celda. Abajo de 1280px, tarjetas planas.

## 2026-11-27 — Vendedor sin código

La columna Vendedor, la tarjeta móvil y el filtro de vendedor muestran el nombre, sin el código entre paréntesis.

## 2026-11-25 — Búsqueda y filtros en la URL

Búsqueda, razón social, sucursal, estado, tipo, fechas, vendedor y página quedan en la query de `/quotations`. Al refrescar se restauran en la barra y en el listado.

## 2026-11-24 — Listado móvil como clientes

Misma estructura que órdenes de venta: título con crear en icono, búsqueda y Filtros en hoja, resumen en cards y cada cotización en tarjeta (cliente, estado, folio, vendedor, total, tipo y sucursal).

## 2026-11-23 — Franja como clientes

El resumen es una franja de cinco columnas: Cotizaciones, Creadas, Convertidas, POS y Manual. Mismo alto y skeleton que clientes. En tablet quedan en tres columnas y en móvil en dos.

La cantidad de Cotizaciones es el total del filtro. El monto de esa columna, y el conteo y el monto de las otras, salen de la página visible.
