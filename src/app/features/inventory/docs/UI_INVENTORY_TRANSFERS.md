# Transferencias de inventario (UI)


## 2026-12-29 — Nuevo envío con unidad externa
- Se quitó la casilla «Transportista externo». Ahora se elige una unidad marcada como externa en Unidades: el chofer pasa a «Chofer (opcional)» y se explica que la carta porte la emite el transportista y se sube en el viaje.

## 2026-12-28 — Envío con transportista externo

- En el detalle, «Nuevo envío» tiene la casilla «Transportista externo (contratado)»: oculta Unidad y Chofer y pide el nombre del transportista (RFC opcional). La carta porte la emite el transportista.

## 2026-12-17 — Nueva transferencia: agregar productos en ventana aparte

- El buscador ya no está siempre abierto: botón «Agregar producto» abre una ventana encima con búsqueda y resultados; se pueden agregar varios y cerrar con «Listo» o Esc.
- El modal solo muestra la lista de lo agregado (en el orden en que se agregan); antes los resultados tapaban los productos ya agregados.
## 2026-12-02 — Barra de avance completa

- Detalle de transferencia: el último paso (Recibida) ocupaba un tercio del ancho y la barra parecía incompleta. Ahora mide lo que su texto y la barra llega al final.

Vista `/transfers` (`components/transfer-list/`) y sus modales `create-transfer-dialog/` y `transfer-detail-dialog/`. Estructura base: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`.

## 2026-12-02 — Modales con el formato nuevo

- **Recepción** (`transfer-reception-dialog`) y **Exportar Excel** de inventario (`inventory-export-dialog`) pasan al formato de "Crear cliente" con `styles/_transfer-modal.scss`: header de 56px con cerrar, cuerpo con el único scroll, footer fijo (Cancelar ghost / primario con spinner) y pantalla completa en celular.
- Cada diálogo agrega `trf-modal-panel` con `dialogRef.addPanelClass`. Anchos: recepción 700px, exportar 480px.
- Recepción: tabla de conteo en rejilla (tarjetas en celular); filas y notas ahora son signals. Mismo API y validaciones.

## 2026-12-02 — Tarjeta móvil unificada

- Tarjetas (< 1280px) con `.lp-card`: folio + ruta (sucursal → sucursal) + estado; cantidad o "N productos" + fecha; productos en gris. Se borró el CSS de `trf-card`.

## 2026-12-02 — Rediseño con la estructura base y modales nuevos

- **Listado:** `.list-page` con `app-page-header` ("Nueva transferencia"), `app-stat-strip` por estado (filtra con `status`; solo la celda activa muestra el total, porque no hay endpoint de conteos y no se agregan llamadas), filtros en línea de 28/34px sin etiquetas, chips y botón de limpiar.
- **Filtros:** origen y destino pasan de 6 selects en un panel a 2 selects con razón social → sucursal → almacén en una sola lista. Fechas "desde/hasta" en la fila. Mismos parámetros al API.
- **Tabla desde 1280px** (folio, productos, origen → destino, estado con punto, creó, fecha `Ago 3 26`) con columnas que se pliegan si no caben; **tarjetas abajo** con folio, ruta, estado, fecha y número de productos. Filas automáticas, un solo scroll.
- **Modales:** radio 14px, header de 56px, campos de 34px con etiqueta arriba en 2 columnas, footer fijo y pantalla completa en celular (`styles/_transfer-modal.scss`, clase de panel `trf-modal-panel`).
- **Detalle:** resumen origen → destino, pasos (Creada → Envío → Recibida / Cancelada), datos generales, envío con tabs subrayadas y lotes en tabla compacta (tarjetas en celular). Acciones (PDF, cancelar, recibir) en el footer.
- El formulario de envío del detalle usa signals (antes eran propiedades sueltas y la marca de carta porte no se actualizaba sin zone.js).
