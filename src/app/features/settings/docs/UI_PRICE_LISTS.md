# UI — Listas de precio

## 2026-12-16 — Modal ancho en tabla y filtro por razón social

- El modal pasa a 1080px (`catalog-modal-panel--wide`) y las listas van en tabla con columnas: No., Lista, Razón social, Precio, Márgenes, Estado y acciones. Antes eran renglones con etiquetas y se veían apretados.
- Barra: búsqueda (la lupa ya no tapa el texto), filtro por razón social («Todas las razones», «Solo listas Todas» o una razón) y «Nueva lista» a la derecha. El pie dice «X de N listas» cuando hay filtro.
- Menos de 960px: cada lista pasa a tarjeta.

## 2026-12-16 — Razón social de la lista y Duplicar

- Con el submódulo «Listas por razón social» (`SUBMODULES.priceListsByFiscal`), **Listas de precio** pide la razón social al crear o editar y la muestra como etiqueta en cada lista («Todas» si no tiene).
- Botón **Duplicar** (icono copiar) en cada lista: nombre y razón social de la copia; copia todos los precios.
- Alta de orden (y la IA, que usa el mismo modal): solo cuentan las listas del cliente de la razón social de la orden; si su predeterminada es de otra razón, toma la primera de esa razón. Las opciones de precio ya llegan filtradas del backend; el punto de venta también.
- Cliente › Listas de precio: etiqueta con la razón social de cada lista.
- Actualización de precio: la razón social sale junto al nombre de la lista.

## 2026-12-06 — Número automático (L1, L2…)

El número de lista ya no es libre. Al crear una lista toma el siguiente (L1, L2, L3…). Si se escribe otro, la lista entra en esa posición y las demás se recorren; al editar pasa lo mismo, y al eliminar se cierran los huecos. En el diálogo, el campo tiene el prefijo «L» y la lista muestra `L3`. La migración `1798500000000-number-price-lists` numeró las listas existentes en el orden en que se crearon.

Diálogo `components/price-lists-dialog` (se abre desde Productos).

## 2026-12-02 — Lista maestra en modal

Antes era una tabla de 6 columnas editable en la fila. Ahora usa el spec común de modales (`styles/_catalog-dialog.scss`).
Cada fila muestra número, nombre, regla ("30% sobre costo" o "Precio manual" si no tiene margen), descripción, interruptor "Márgenes" (lista predeterminada para márgenes) y estado Activa/Inactiva.
Crear/editar en un formulario en línea de 2 columnas (nombre, número, margen %, descripción; "usar en márgenes" solo al crear). Mismas validaciones (número 1–9999, margen −100 a 999.99 con 2 decimales) y llamadas al API. Eliminar con confirmación en la fila. Las listas no tienen moneda en el modelo, por eso no se muestra.
