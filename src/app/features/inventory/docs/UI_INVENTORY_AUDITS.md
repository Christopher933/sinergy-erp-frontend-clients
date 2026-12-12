# UI — Auditorías de inventario

Ruta `/inventory/audits`. Componentes: `components/audit-list/`, `components/create-audit-dialog/`, `components/audit-detail-dialog/`, `components/add-audit-line-dialog/`. Estilos del modal: `styles/_audit-modal.scss`.

## 2026-12-12 — Refresco, folio en el lote y almacén sin id

- Al cerrar una auditoría aplicada desde el lote (o desde el flujo de existencias), el inventario de atrás se recarga.
- Pestaña Auditorías del lote: sale el folio y los nombres de las auditorías aplicadas (el API manda `audit_folio`, `counted_by_name`, `authorized_by_name`).
- Listado: si el código del almacén es un id interno (UUID) no se muestra; queda solo el nombre.

## 2026-12-12 — Auditar un solo lote y diferencia neta real

- Desde el detalle del lote («Auditorías»), la auditoría nace solo con ese lote (`inventory_batch_id`). Antes metía todos los lotes del producto en el almacén y no se podía enviar sin contarlos todos.
- Diferencia neta = contado − sistema solo de los lotes contados (antes restaba el sistema de los pendientes: −34,665 con un solo lote contado a −18).
- Botón «Quitar N sin contar» en borrador (`DELETE /tenant/inventory/audits/:id/lines/pending`): guarda lo capturado y saca los lotes pendientes; esos no se ajustan.

## 2026-12-02 — Tarjeta móvil unificada

- Tarjetas (< 1280px) con `.lp-card`: folio + almacén + estado; contadas + diferencia (roja si es negativa); fecha · sucursal/razón social · producto. Se borró el CSS de `aud-card`.

## 2026-12-02 — Rediseño con la estructura base

- Lista sobre `.list-page`: header "Auditorías" con regreso a Inventario (ícono), Transferencias y "Nueva auditoría"; tira de estados (Todas, Borrador, En revisión, Aplicada, Cancelada) que filtra. El API no da conteos por estado, así que solo la celda activa muestra el total (sin llamadas nuevas).
- Filtros en línea sin etiquetas (búsqueda, razón social, sucursal, almacén, fechas) a 28px / 34px táctil, deshabilitados en blanco con borde punteado; chips por filtro y botón de ícono para limpiar. Se quitó el panel "Filtros" con Aplicar.
- Tabla densa desde 1280px (avance con barra fina, diferencia neta en color, fechas `Ago 3 26`, columnas que se colapsan) y tarjetas abajo; `autoFitRows`, un solo scroll.
- Modales (nueva, detalle, agregar lote) con el estándar: radio 14px, header 56px, campos de 34px con etiqueta arriba en 2 columnas, footer fijo, pantalla completa en celular. Detalle con tira de resumen (contado, diferencia neta, con diferencia, avance), tabla sistema vs. contado vs. diferencia (ceros en gris) y tarjetas en celular; muestra notas y motivos de rechazo/cancelación si existen.
- Sin cambios de API, permisos ni flujo (guardar, enviar, autorizar, rechazar, cancelar).
