# UI — Actualización de precios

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
