# UI — Nuevo contrato

## 2026-12-02 — Tres tipos de venta

El paso "Cómo se paga" muestra tres tarjetas tipo radio: **Pago de contado** (`sale_type: cash`, `down_payment_financed: false`), **Contado en parcialidades** (`cash` + `down_payment_financed: true`, meta = precio total, los pagos van en Enganche en pagos) y **Financiamiento** (`financed`, con la opción "También el enganche en pagos"). Se mantiene el payload y las validaciones; antes solo había Contado / Financiado y la marca E + F / F.

## 2026-12-02 — Moneda por defecto: dólar

Nuevo contrato: la moneda arranca en USD (antes MXN) y USD va primero en la lista. Al elegir el lote se toma su moneda (el formulario ya lo decía, pero no se aplicaba); si el lote no trae moneda, USD. El backend ya usa USD como valor por defecto.
