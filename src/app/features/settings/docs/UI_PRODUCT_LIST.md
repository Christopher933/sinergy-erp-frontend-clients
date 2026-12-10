# UI — Catálogo de productos (/products)

## 2026-12-09 — Columna y filtro "Báscula"

Solo con Configuración › Punto de venta › "Pesar productos" prendido (La Verdulería).
- Columna **Báscula**: switch "Se pesa / No se pesa" por producto, sin abrir el detalle (permiso de editar productos). Productos sin unidad de kilo muestran "—": nunca se pesan.
- Filtro **Báscula**: "Se pesan" o "En kilo sin pesar" (los que tienen kilo y no se pesan: sirve para revisar productos nuevos).
- Tarjetas (< 1280px): etiqueta "Se pesa".
- API: `GET /tenant/products?weigh=yes|no`; cada fila trae `has_weight_uom`.

## 2026-12-02 — Tarjeta móvil unificada

- Tarjetas (< 1280px) con la forma global `.lp-card` (`_list-page.scss`): foto de 40px + nombre + estado; SKU y tipo; categoría · subcategoría · SKU externo. Skeleton de tarjetas al cargar y paginador `.lp-cards__pager`.
- Se borró el CSS propio de tarjetas (`product-card`, `product-feed`). Por qué: cada lista tenía su tarjeta y la app se veía dispareja.

## 2026-12-02 — Estructura base

- Header "Productos" con "Nuevo producto o servicio" como botón principal. Unidades, Listas de precio y Categorías, y Descargar / Importar (según permiso), como botones de ícono de 28px con tooltip (`data-tip`).
- Tira de stats sin llamadas extra: Catálogo / Productos / Servicios / Deshabilitados filtran y muestran el total del API en la celda del filtro activo; "En esta página" resume fotos y productos sin categoría de la página visible.
- Filtros de 28px en línea (búsqueda, Tipo, Estado) con chips y "Limpiar filtros" de ícono. Se quitó la hoja de filtros móvil.
- Tabla desde 1280px: miniatura de 32px (carga diferida, tamaño fijo), nombre + SKU, Tipo, Categoría (+ subcategoría), Clave SAT, SKU externo, Actualizado (`MMM d yy`) y Estado con punto. Si no cabe, se ocultan columnas en este orden: Actualizado → SKU externo → Clave SAT → Tipo → Categoría; su dato pasa debajo de otra celda.
- Tarjetas abajo de 1280px con foto a la izquierda y paginación Anterior / Siguiente.
- Filtros y estado de la plantilla pasaron a signals (la app no usa zone.js).
