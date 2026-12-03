# UI — Listado de clientes

## 2026-12-02 — Sin doble carga

- La búsqueda emitía su valor inicial vacío y se recargaba la lista: ahora se ignora si no cambió.
- La lista compara la URL con los valores por defecto ya aplicados (page=1, límite, búsqueda vacía) para no recargar cuando solo se agregan a la URL.
- `datatable-wrapper` recuerda las filas que caben por vista y alto de pantalla (`rememberAutoFitLimit`); Clientes las usa como límite inicial, así la primera carga ya pide las filas correctas y no recarga al ajustar.
- Ficha: Actividades cargaba dos veces (ngOnChanges + ngOnInit); ahora una vez por cliente.

## 2026-12-02 — Tarjeta móvil unificada

Las tarjetas (<1280px) usan la forma global `.lp-card` de `_list-page.scss` (máx. 3 filas, borde fino, radio 10px, ~90px, 2 columnas desde 768px) para que todas las listas se vean iguales. Se borró el CSS propio de tarjetas. Filas: nombre · estado; teléfono · fecha de alta (`MMM d yy`); correo · grupo · razón social. Paginador con `.lp-cards__pager` y `lp-btn`.

## 2026-12-02 — Responsive móvil

- Tarjetas sobrias (~64px): sin avatar, sombra ni etiquetas de color. Nombre 14px, línea gris de 12px con teléfono · correo · grupo, estado con punto a la derecha.
- Celular: Exportar y Crear cliente como íconos de 34px; paginación a 34px.
- "Limpiar filtros" solo como ícono.

## 2026-12-01 — Estructura base

Header, tira de 5 stats que filtran, filtros de 28px, chips, tabla densa con estatus de punto y tarjetas abajo de 1280px.
