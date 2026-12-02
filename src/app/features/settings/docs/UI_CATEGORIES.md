# UI — Categorías y subcategorías

Diálogo `components/categories-dialog` (se abre desde Productos y desde la ficha de producto).

## 2026-12-02 — Árbol en un solo modal

Se quitaron las pestañas Categorías/Subcategorías: ahora es un árbol. Cada categoría se abre con su flecha (carga sus subcategorías) y las muestra indentadas debajo, con "Agregar subcategoría" al final.
Spec común de modales (`styles/_catalog-dialog.scss`): búsqueda (también en subcategorías ya cargadas) + "Nueva categoría", filas planas con estado y botones de 28px, formulario en línea para crear/editar (footer con Cancelar/Guardar), confirmación de borrado en la fila. Mismas llamadas al API.
