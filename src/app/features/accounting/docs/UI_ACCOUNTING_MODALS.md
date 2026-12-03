# UI — Modales de Contabilidad

Diálogos de `features/accounting/components/` y su parcial compartido `styles/_acc-modal.scss`. Referencia visual: modal "Crear cliente" (`features/customers/components/customer-edit-modal/`). Estructura base: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`.

## 2026-12-02 — Visor de PDF: tamaño ticket

`openInvoicePdfViewer(..., size)` acepta `'page'` (por defecto, 1200px para hoja carta) o `'ticket'` (460px, clase `invoice-pdf-dialog-panel--ticket`) para PDFs de 80 mm. El nombre de descarga del ticket queda `TICKET-<folio>.pdf`.

## 2026-12-02 — Modales con el formato nuevo

- **Parcial `_acc-modal.scss`:** `panel` (radio 14px, sombra suave, alto máximo 90vh, pantalla completa < 640px) y `chrome` (header de 56px con título + cerrar de 32px, pestañas subrayadas, chips de 28px, cuerpo 16px 20px con el único scroll, franja de resumen, tabla densa que pasa a tarjetas en celular, campos de 34px, footer fijo con spinner).
- Cada diálogo agrega `acc-modal-panel` con `dialogRef.addPanelClass`, así se ve igual aunque lo abra otro módulo (p. ej. Proveedores abre el detalle por pagar).
- **Migrados:** visor de PDF (grande: `min(1200px, 96vw)` × 92vh, conserva el `iframe` con `data-allow-zoom`), cobranza por caja (chips de filtro, 1200px), cortes de la sucursal (pestañas subrayadas globales/parciales, 880px), ventas por terminal (880px), detalle por cobrar (franja MXN/USD + tabla densa, 1040px) y detalle por pagar (franja + tabla densa, 880px).
- Fechas propias de estos diálogos en `MMM d yy` (`Aug 3 26`). Mismas llamadas al API, permisos y resultados.
- `create-cep-dialog` no existe en el código (carpeta vacía): no se migró.
