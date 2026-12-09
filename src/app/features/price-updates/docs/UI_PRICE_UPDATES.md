# UI — Actualización de precios

## 2026-12-09 — Verdulería: listas del Excel VTI (datos)

- Se borraron las listas viejas (Hoteleros, Precio Comercal, Precio Mayoreo, Menudeo, Especiales; 9 precios, sin clientes ni órdenes). El borrador Semana 49 queda con Lista 5–8 (L5–L8), Grupo Demaj, La Espadaña y Lion Fish, sembrado con sus precios actuales (1,650).

## 2026-12-09 — Menú del producto y precio actual

- Clic en el nombre del producto: menú con "Configuración de producto" (abre el modal del catálogo, como en Inventario).
- Si la versión no trae precio en una celda, se ve en gris el precio actual del catálogo (`actual $…`); al editar arranca con ese valor.
- "Vigente" sin PC muestra "Sin PC" (no hay versión vigente para ese producto).

## 2026-12-08 — Listas, nombre y margen desde el engrane "Listas"

Antes el margen solo se capturaba en Productos → Listas de precios y la hoja decía "Sin margen". Ahora, en borrador, el engrane **Listas** tiene por lista un botón de ajustes para cambiar **nombre** y **margen %** (vacío = sin margen), y abajo **Agregar lista**: agrega una lista activa que no esté en el borrador o crea una nueva con nombre y margen. La lista agregada queda visible y editable. El margen se guarda en la lista de precios; después se usa **Aplicar márgenes**.

## 2026-12-06 — Encabezados L1, L2… con nombre al tocar

Las listas salen como `L1`, `L2`… para no ocupar espacio. El nombre, el margen y si se modifica aparecen en un globo al pasar el mouse o al tocar el encabezado (iPad); un toque fuera lo cierra. En las tarjetas (celular/iPad) el nombre va junto a `L1`.

## 2026-12-06 — Paginación web en la hoja

En escritorio la hoja usaba el paginador de tarjetas (‹ Anterior · Siguiente ›). Ahora, desde 1280px, usa la paginación de tablas de `app-datatable-wrapper`: rango (`1–40 de 377 productos`), **Por página** (20/40/80/100) y ‹ 1 / 10 › pegado a la hoja. En celular y iPad se queda el paginador de tarjetas.

## 2026-12-06 — Hoja densa para hasta 7 listas

La hoja no cabía con muchas listas y el editor de precio crecía. Cambios:

- Producto en 12.5rem: nombre en una línea y abajo código · unidad base (Inactivo en gris).
- Costos en 4 columnas: Vigente, C1, C2 y PC con el Δ% debajo.
- **Una columna por lista** con sus unidades apiladas (unidad a la izquierda, precio a la derecha). Ya no hay sub-columnas Base / 2ª unidad. El precio anterior va en el tooltip y el cambio se marca con ▲/▼.
- Anchos fijos (`table-layout: fixed`): las listas se reparten el espacio. Con 7 listas cabe desde 1280px.
- El editor ocupa la misma línea del precio, sin crecer.
- Hover en filas, encabezados, costos y cada línea de precio.

## 2026-12-06 — Versiones de listas de precio

El módulo pasa de una hoja que escribía directo en `product_prices` a **versiones semanales** que incluyen todas las listas. Así se revisa en borrador y se publica de una vez.

- `/price-updates`: lista de versiones con pestañas **Versiones** y **Cómo funciona** (`?tab=guide`, guía dentro del módulo). Botón **Nueva versión** o **Continuar borrador**.
- `/price-updates/:id`: hoja de la versión con pestañas **Precios** y **Envíos** (`?tab=sends`).
  - Columnas: Vigente, C1, C2, PC, Δ y, por lista, Base y 2ª unidad. El precio anterior se ve tachado, con una flecha.
  - Filtros por stats: todos, costo cambió, precio cambió, sin compra, sin precio.
  - Engrane **Listas** (`list-picker`): el ojo muestra u oculta la lista (se guarda en `localStorage` `pu.visibleLists`). El lápiz o candado decide si se modifica en el borrador (se guarda en la versión).
  - Acciones: Actualizar costos, Aplicar márgenes, Descartar, Publicar, Enviar listas.
- **Envíos**: por lista se descarga PDF o Excel y se envía por correo a los clientes asignados o a un correo libre. Abajo queda la bitácora.
- Diálogos: `new-version-dialog`, `publish-dialog`, `send-dialog`, `confirm-dialog`. Debajo de 768px se abren como hoja inferior.
- Se eliminaron `price-update-page` y `price-update.service.ts`. La regla de `main-layout.scss` ahora apunta a `app-price-list-version-page`.
- Permisos nuevos en el front: `publish` y `send`.

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) la hoja llena el alto libre y la tabla se desplaza por dentro (barra horizontal visible abajo), sin los altos calculados con `100vh`. Regla `&:has(> app-price-update-page)` en `main-layout.scss`.
