# UI — Catálogo de unidades de medida

Diálogo `components/uoms-dialog` (se abre desde Productos y desde la ficha de producto).

## 2026-12-02 — Lista maestra en modal

Rediseño con el spec común de modales (`styles/_catalog-dialog.scss`): panel 14px, header 56px, footer fijo, pantalla completa en teléfono.
Búsqueda + "Nueva unidad" arriba; filas planas con nombre, abreviatura/descripción, estado (punto) y botones de 28px editar/eliminar.
Crear y editar abren un formulario en línea (sin modales extra); Cancelar/Guardar van en el footer y Enter guarda. Eliminar se confirma en la misma fila (antes `confirm()` del navegador). Mismas llamadas al API y validación (nombre requerido).
