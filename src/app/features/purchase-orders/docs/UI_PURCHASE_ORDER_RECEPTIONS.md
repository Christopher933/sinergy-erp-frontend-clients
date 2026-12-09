# UI — Recepción de OC: faltante, merma y pestaña Recepciones

## 2026-12-08 — Recepción parcial con motivo y merma por lote

Antes la recepción no pedía por qué faltaba mercancía ni registraba lo que llegó mal. Ahora:

- **Recibo** (`components/receipt-modal`):
  - Por línea (lote único): **Merma (de lo recibido)**. Por lote (múltiples): columna **Merma**. La cantidad recibida sigue siendo lo que llegó; la merma es la parte que llegó mal.
  - Si hay merma: **Motivo de merma** (Calidad, Caducidad, Maltrato, Devolución, Otro) y nota opcional. Se muestra "Bueno X · Merma Y (no entra a inventario)".
  - Los campos de merma se ven solo si el usuario tiene permisos del módulo Mermas (`waste:*`).
  - Si queda faltante contra lo pedido aparece **Recepción parcial · faltan N** con **Motivo del faltante (obligatorio)**. Sin motivo no deja confirmar (el API también lo exige).
  - Notas de la recepción (opcional).
- **Pestaña Recepciones** (`components/purchase-order-receptions-tab`) en el detalle de la OC: resumen (recepciones, llegó, merma y su costo, faltante, reclamos pendientes), una tarjeta por recepción (Completa/Parcial, fecha `MMM d yy`, usuario, motivo del faltante, tabla Pedido · Llegó · Merma · Bueno · Faltante · Motivo · Lotes) y la lista de mermas de la OC con su seguimiento con el proveedor.
- API: `POST /tenant/purchase-orders/:id/receipt` (campos `rejected_quantity`, `rejection_reason`, `rejection_notes`, `lots[].rejected_quantity`, `shortage_reason`, `notes`) y `GET /tenant/purchase-orders/:id/receptions`.
- Las recepciones anteriores a esta fecha no tienen bitácora.
