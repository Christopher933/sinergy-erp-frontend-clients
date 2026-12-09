# UI — Inventario

## 2026-12-08 — Razón social inicial y códigos de lote

- Al entrar, la razón social se elige así: 1) la de las sucursales asignadas al empleado (primero la principal); 2) la predeterminada de la organización; 3) la primera. Un empleado con sucursales de otra razón social conserva la suya.
- Los lotes demo de Verdulería (DEMO-17b9-…) se renombraron con la nomenclatura estándar `{razón}-{sucursal}-{almacén}-00001` (VTI-TIJ-SECO-00001). La sucursal TIJ-1 recibió el prefijo TIJ para que las recepciones nuevas sigan la serie.

## 2026-12-02 — Celular sin scroll lateral

- El header (avisos "lotes sin costo" / "productos sin precio" + 4 botones) no se acomodaba y hacía la página más ancha que la pantalla: todo se veía corrido de lado. Abajo de 720px: título y pestañas en una línea (las pestañas se deslizan), avisos y botones (solo ícono, a la derecha) en la siguiente, y la página no pasa del ancho. En las stats, la última tarjeta sola ocupa todo el ancho.

## 2026-12-02 — Medidas resumidas y lotes a la vista

- Producto con lotes de varias medidas: en vez de listar todas (ahogaba la fila, p. ej. pino), junto al SKU dice "5 medidas" con el detalle en tooltip; cada medida se ve al expandir los lotes. Con una sola medida se ve "SKU · 8 Largo". La columna Disponible queda en una línea (cantidad + unidad). En tarjetas pasa lo mismo en la línea gris.
- Al expandir los lotes de un producto que está abajo, la lista sube lo necesario para que se vean (sin que la fila se salga por arriba ni quede bajo el encabezado fijo). Aplica a la tabla (computadora) y a las tarjetas (iPad y celular).

## 2026-12-02 — Tarjeta móvil unificada

- Resumen y Lotes ahora muestran tarjetas `.lp-card` abajo de 1280px (antes la tabla se desplazaba de lado en iPad/celular).
- Resumen: SKU + producto + nº de lotes; disponible + precio; sucursal · almacén · razón social · medidas. Tocar la tarjeta despliega sus lotes (cada lote abre su detalle).
- Lotes: lote + producto; cantidad + fecha; sucursal · almacén · folio OC · tag · medida. Tocar abre el detalle del lote.

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) la página ya no se desplaza: header, stats y filtros quedan fijos y la tabla de la pestaña toma el alto libre con su propio scroll, así la barra horizontal siempre está visible abajo.

- Totalizado: encabezado fijo (sticky) y paginación visible debajo de la tabla.
- Por lotes: `[autoFitRows]` en el datatable-wrapper (ajusta filas y scroll al alto libre).
- Por sucursal: la hoja de sucursales se desplaza dentro de la tarjeta con encabezado fijo.
- `main-layout.scss` vuelve flex a `.main-workspace` con `app-inventory-batch-list`. Tarjetas (<1280px) sin cambios.

## 2026-12-02 — Estructura base

- Header con línea: título, tabs Totalizado / Por lotes / Por sucursal y acciones (Descargar Excel, Existencia, Transferencias, Auditorías; solo ícono en laptops).
- Avisos "N lotes sin costo" y "N productos sin precio" pasan al header, con el detalle en tooltip.
- Filtros de 28px (34px en táctil), chips de sucursal, almacén y búsqueda, y "Limpiar filtros" como ícono.
- Selects deshabilitados (sucursal/almacén sin elegir el nivel anterior) en blanco con borde punteado, ya no grises.
