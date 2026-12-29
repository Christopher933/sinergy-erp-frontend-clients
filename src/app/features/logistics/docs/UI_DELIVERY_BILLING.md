# UI — Facturación de envíos (`pages/delivery-billing/`, ruta `/logistics/billing`)

Etapa entre Mesa de control e «Iniciar viaje». Proceso completo y reglas: backend `src/api/delivery-billing/docs/PROCESS_DELIVERY_PIPELINE.md`.

## 2026-12-29 — Reposiciones con su N
- La orden que se repone dice «Reposición», con folio `-R{n}` y su N ya generada; no ofrece cancelarla ni facturar otra vez. Se imprime el documento de ese envío.

## 2026-12-28 — Cambiar el documento en cada venta
- El diálogo ofrece Factura, Factura público, Remisión y Notificación; abre con el default del cliente. Un cliente con RFC de público en general no ofrece «Factura».

## 2026-12-28 — Clasificación del cliente
- Cada orden muestra con qué trabaja el cliente o «Sin clasificar», y de ahí se propone el documento y el cobro. Lo que diga la orden manda.
- Público en general a crédito: el SAT no lo permite; al facturar se propone transferencia y se explica.

## 2026-12-28 — Creación
- Por qué: antes de salir, cada orden debe llevar su factura, remisión o notificación.
- Semana por días (como el planificador) y debajo los envíos del día con sus órdenes. Cada orden armada ofrece «Remisión» y «Facturar»; se resalta lo que pide la orden o el cliente. Las demás dicen por qué no se puede: en armado o falta pesar.
- `components/order-document-dialog/`: con qué sale, cómo paga, uso del CFDI y los datos fiscales que falten. El botón muestra el folio que sigue.
- `components/document-series-dialog/` («Folios»): siguiente número de RE, CN, CR y N.
- «Imprimir hoja y documentos» une la hoja del chofer y todos los PDF en una sola impresión (`utils/print-pdfs.util.ts`).
- Una remisión o notificación se puede quitar antes de salir. Una factura se cancela desde la orden.
- Visible con la regla «Facturación antes de salir», el módulo `delivery_billing` y el permiso `DeliveryBilling:ViewMenu`.
