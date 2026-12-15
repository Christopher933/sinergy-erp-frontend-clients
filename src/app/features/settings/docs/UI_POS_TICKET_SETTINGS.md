# Configuración POS › Ticket

## 2026-12-15 — Letra y nombres largos

- Grupo **Letra**: Negrita y Letra alta (doble alto, mismas columnas). La vista previa las refleja y parte los nombres largos como el ticket.
- Impresión como imagen (Star TSP100, `escpos-ticket-html.util.ts`): letra en negrita de base (Consolas) porque salía muy delgada; la letra alta (GS ! 0x01) se dibuja con `scaleY`.

## 2026-12-15 — Creación

- Nueva pestaña **Ticket** en Configuración POS (`components/pos-ticket-settings/`). Se elige el nivel: toda la organización, una razón social o una sucursal; cada uno hereda del de arriba y guarda solo lo que cambia (chip "Propio").
- Opciones: nombre del encabezado (vacío = razón social), RFC, fecha, dirección, teléfono, encabezados de columnas, cantidad y precio unitario, subtotal y descuentos (el total siempre sale), forma de pago, renglones, caja/cajero/vendedor, cliente, observaciones, mensaje final y "Factura tu compra" (QR). Botones Ticket corto / Ticket completo y vista previa con productos de ejemplo.
- Por qué: La Góndola de la Venecia quiere un ticket corto (nombre, productos con precio y total) y poder cambiarlo por razón social o sucursal. Arranca con el ticket corto a nivel organización.
