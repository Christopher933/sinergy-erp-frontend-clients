# UI — Reservaciones

## 2026-12-02 — Modales con el formato nuevo

- Nuevo / editar formato (880px, secciones con grid de 2 columnas), enviar por correo (520px) y eliminar (confirmación compacta de 420px) usan el formato de "Crear cliente" (`customers/styles/_modal.scss`).
- Fecha del modal de eliminar con formato `MMM d yy`.
- Por qué: unificar todos los modales con el formulario de cliente aprobado.

## 2026-12-02 — Tarjeta móvil unificada

Las tarjetas (<1280px) usan la forma global `.lp-card` de `_list-page.scss` (máx. 3 filas, borde fino, radio 10px, ~90px, 2 columnas desde 768px) para que todas las listas se vean iguales. Se borró el CSS propio de tarjetas. Filas: folio + comprador · estado; lote · fecha; correo · creador + acciones (enviar, editar, eliminar). Tocar la tarjeta abre el PDF, igual que la fila de la tabla. Paginador con `.lp-cards__pager`.

## 2026-12-02 — Limpiar filtros como ícono

Se quitó el texto "Limpiar todos" y el estilo local de botones en `.list-filters__meta`: queda el botón de ícono con tooltip.

## 2026-12-01 — Estructura base

Header con "Nuevo formato", filtros de 28px con chips, estatus con punto, acciones como íconos discretos y tarjetas abajo de 1280px.
