# UI — Divino Dashboard

## 2026-12-07 — También para Inmobiliaria Demo

Inmobiliaria Demo (copia de Divino) entra al dashboard y a Reservaciones. Los IDs viven en `DIVINO_SUITE_ORGANIZATION_IDS` (`core/config/organizations.constants.ts`); guards, menú e `isCostaCampestreDivino` usan esa lista. Con `divinoSuiteBrand()`, en la copia el título, el menú, el subtítulo de Reservaciones y el asunto del correo dicen "Arboleda" en lugar de "Divino".

## 2026-12-02 — Tipo de venta en tres

La tarjeta "Contado vs financiado" ahora es "Tipo de venta" y muestra el conteo por tipo (Pago de contado · Contado en parcialidades · Financiamiento) con `cash_single_count`, `cash_installments_count` y `financing_count`. El modal tiene tres tarjetas-filtro con conteo y monto por moneda. Si el API no trae el desglose, todo el contado cuenta como Pago de contado.

## 2026-12-02 — Moneda según los contratos (USD)

La gráfica decía "Revenue (MXN)" y los montos se formateaban en MXN fijo. Ahora la moneda sale de los contratos vendidos del periodo (`sale_mix[].currency`); si no hay ventas, USD (moneda por defecto de los lotes). La gráfica dice "Revenue (USD)" y el subtítulo "Montos en USD"; los montos usan "$".

## 2026-12-01 — Rediseño y periodo por defecto

- Del día 1 al 7 abre el mes anterior; del 8 en adelante también si el mes actual no tiene ventas. Nota "Mostrando … · … apenas comienza" con "Ver <mes>".
- Barra de filtros propia de 28px; KPIs en bandas Ventas / Precios / Financiamiento; sin bordes de color ni animaciones.
