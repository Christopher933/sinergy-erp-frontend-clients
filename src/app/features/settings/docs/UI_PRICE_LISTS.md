# UI — Listas de precio

Diálogo `components/price-lists-dialog` (se abre desde Productos).

## 2026-12-02 — Lista maestra en modal

Antes era una tabla de 6 columnas editable en la fila. Ahora usa el spec común de modales (`styles/_catalog-dialog.scss`).
Cada fila muestra número, nombre, regla ("30% sobre costo" o "Precio manual" si no tiene margen), descripción, interruptor "Márgenes" (lista predeterminada para márgenes) y estado Activa/Inactiva.
Crear/editar en un formulario en línea de 2 columnas (nombre, número, margen %, descripción; "usar en márgenes" solo al crear). Mismas validaciones (número 1–9999, margen −100 a 999.99 con 2 decimales) y llamadas al API. Eliminar con confirmación en la fila. Las listas no tienen moneda en el modelo, por eso no se muestra.
