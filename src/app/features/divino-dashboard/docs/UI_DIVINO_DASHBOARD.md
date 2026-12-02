# UI — Divino Dashboard

## 2026-12-02 — Moneda según los contratos (USD)

La gráfica decía "Revenue (MXN)" y los montos se formateaban en MXN fijo. Ahora la moneda sale de los contratos vendidos del periodo (`sale_mix[].currency`); si no hay ventas, USD (moneda por defecto de los lotes). La gráfica dice "Revenue (USD)" y el subtítulo "Montos en USD"; los montos usan "$".

## 2026-12-01 — Rediseño y periodo por defecto

- Del día 1 al 7 abre el mes anterior; del 8 en adelante también si el mes actual no tiene ventas. Nota "Mostrando … · … apenas comienza" con "Ver <mes>".
- Barra de filtros propia de 28px; KPIs en bandas Ventas / Precios / Financiamiento; sin bordes de color ni animaciones.
