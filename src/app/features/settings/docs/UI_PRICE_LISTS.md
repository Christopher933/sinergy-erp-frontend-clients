# UI — Listas de precio

## 2026-12-06 — Número automático (L1, L2…)

El número de lista ya no es libre. Al crear una lista toma el siguiente (L1, L2, L3…). Si se escribe otro, la lista entra en esa posición y las demás se recorren; al editar pasa lo mismo, y al eliminar se cierran los huecos. En el diálogo, el campo tiene el prefijo «L» y la lista muestra `L3`. La migración `1798500000000-number-price-lists` numeró las listas existentes en el orden en que se crearon.

Diálogo `components/price-lists-dialog` (se abre desde Productos).

## 2026-12-02 — Lista maestra en modal

Antes era una tabla de 6 columnas editable en la fila. Ahora usa el spec común de modales (`styles/_catalog-dialog.scss`).
Cada fila muestra número, nombre, regla ("30% sobre costo" o "Precio manual" si no tiene margen), descripción, interruptor "Márgenes" (lista predeterminada para márgenes) y estado Activa/Inactiva.
Crear/editar en un formulario en línea de 2 columnas (nombre, número, margen %, descripción; "usar en márgenes" solo al crear). Mismas validaciones (número 1–9999, margen −100 a 999.99 con 2 decimales) y llamadas al API. Eliminar con confirmación en la fila. Las listas no tienen moneda en el modelo, por eso no se muestra.
