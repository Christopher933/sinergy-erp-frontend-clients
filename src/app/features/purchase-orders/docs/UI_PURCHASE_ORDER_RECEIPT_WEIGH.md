# UI — Pesaje en la recepción de compras

## 2026-12-10 — Ventana de recibo ordenada

- Cada producto en una fila: Lotes · Cantidad recibida (MAX y unidad) · Kilos (báscula) · Merma, todos a 34px. "Pesar en báscula" e "Indicar medida" pasan a chips. Motivo y nota de merma en una segunda fila solo si hay merma.

## 2026-12-10 — Pesaje en la recepción

- Con "Pesar productos" prendido (Configuración › Punto de venta), cada línea que no viene en kilos trae **Pesar en báscula**. Viene marcado en productos "Se puede pesar" y se puede quitar o poner por línea.
- Pesando, se escribe **Kilos totales** de lo recibido (10 cajas → 187.4 kg). Muestra los kg por unidad y el inventario entra en kilos reales, no cantidad × factor.
- La merma usa el mismo peso real. Si el producto no tiene la unidad Kilo, avisa que se agregue.

