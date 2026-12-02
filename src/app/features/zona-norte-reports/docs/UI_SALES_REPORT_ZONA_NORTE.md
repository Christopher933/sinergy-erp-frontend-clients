# UI — Reporte de ventas (vendedor vs comisionado)

## 2026-12-02 — Tarjeta móvil unificada

- Tarjetas (< 1280px) con `.lp-card`: vendedor + meta como `.lp-status`; vendido + órdenes; sucursal · comisión o ticket. Total como tarjeta de solo lectura. Se quitó la barra de meta y el CSS `sr-item` de `styles/_report-page.scss`.

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) la página no se desplaza: header, filtros, stats y tarjetas de resumen fijos; la tarjeta de la tabla (`.sr-card--table`) toma el alto libre y la tabla se desplaza por dentro (encabezado fijo, barra horizontal visible). Estilos en `styles/_report-page.scss` (compartido con Reporte de ventas clientes) y regla en `main-layout.scss`.

## 2026-12-02 — Estructura de reporte (header, barra de filtros, KPIs, tabla de comisiones)

La vista sigue `src/app/core/docs/UI_LIST_PAGE_STANDARD.md` y el lenguaje de Divino Dashboard. Mismos endpoints, cálculos, Excel y permisos.

- **Header**: `app-page-header` "Reporte de ventas" + subtítulo (`view_label` · `period_label`); "Descargar Excel" como `lp-btn` de 28px.
- **Barra de filtros** (28px; 34px en táctil): segmentado Ventas/Comisiones, segmentado de periodo (Hoy/Semana/Mes/Año/Rango; Rango muestra dos fechas y carga al tener ambas), razón social → sucursal y un filtro **local** de vendedor/comisionado (filtra las filas cargadas; no va al API ni al Excel). Chips por filtro y botón "Limpiar todos" estándar. No hizo falta modal "Filtros".
- **KPIs** (`app-stat-strip`, solo informan): Ventas: Ventas · Órdenes · Ticket promedio · Vendedores (nota: líder). Comisiones: Base de comisión · Órdenes · Comisiones a pagar (nota: % de Metas) · Comisionados. Sin vendedor elegido salen de `summary`; con vendedor elegido, de sus filas. El chip "Líder" pasó a la nota de la card de personas.
- **Meta de sucursal** y **Ventas por sucursal** (2+ sucursales) en tarjetas planas lado a lado; el aviso de "sin metas" queda como nota.
- **Tabla** (≥1280px, `lp-desktop-only`): persona, sucursal, órdenes, ventas / base de comisión, ticket o % + comisión, meta (barra + %), `›`; renglón de **totales** de las filas visibles. Abajo de 1280px, tarjetas (`lp-mobile-only`) con un renglón de total. Clic (o Enter) abre el modal.
- **Modal** `seller-orders-dialog`: radio 14px, header 56px (título 1rem/700, subtítulo gris, cerrar de 32px), cuerpo 16px 20px con scroll interno, filas compactas, pago con punto de color (`lp-status`), pie fijo con órdenes y total; pantalla completa y lista en celular (<640px). Fechas `MMM d yy`.
- Estado de la página en signals (zoneless). Estilos comunes en `styles/_report-page.scss` (también los usa Reporte de ventas clientes).
- **No disponible en el API** (no se inventó): pagado/pendiente de comisión, cobrado vs por cobrar y desglose MXN/USD. Se agregan cuando el backend los mande.

Un solo módulo, **dos vistas** con un toggle. No dupliques pantallas.

| Vista | Query `view` | Agrupa por | Qué responde |
|-------|----------------|------------|----------------|
| **Ventas** (default) | `sales` | Quien **vendió** (`seller_user_id`) | Volumen, ticket, meta |
| **Comisiones** | `commissions` | Quien **comisiona** (`assigned_seller_user_id`) | Comisión $ y avance vs meta |

En la OV son personas distintas: `src/app/features/sales-orders/docs/UI_SALES_ORDER_SELLER.md`.

---

## 1. Header

- Título fijo: **Reporte de ventas**.
- Subtítulo: `view_label` + `filters_applied.period_label`.
- Toggle segmentado **Ventas** (verde `#1B7F5E`) / **Comisiones** (púrpura `#6B4C9A`). Al cambiar `view`, mismo periodo y mismos combos; recargar.
- **Descargar Excel** a la derecha del título. Mismos query params que el GET.
- Periodo: un solo chip activo. `Mes` / `Semana` / `Año` / `Hoy` **no** mandan `date_from`/`date_to`. Solo **Rango** muestra fechas y manda `period=range`.
- Cascada: razón social → sucursal. Cambiar razón resetea sucursal.

---

## 2. Endpoints

```
GET /api/tenant/sales-reports/by-seller
GET /api/tenant/sales-reports/by-seller/export/excel
GET /api/tenant/sales-reports/by-seller/orders
```

Query (los tres): `view`, `fiscal_configuration_id`, `billing_branch_id`, `period`, `date_from` / `date_to` (solo si `period=range`).

**No enviar** `commission_rate`. El % sale de Metas.

---

## 3. Cards KPI

Usar `summary.*`. Cuatro cards (móvil 2×2).

- Ventas: Vendedores, Ventas, Monto, Ticket promedio. Chip `Líder` si `summary.top`.
- Comisiones: Comisionados, Ventas, Monto, Comisión. Sin card ni columna de comisión en Ventas.
- Mini barras `summary.branches[]` si hay 2+ sucursales.

---

## 4. Tabla y drill-down

Click en la persona (o fila) → `GET .../by-seller/orders` con el **mismo** `view`.

Modal: Folio, Fecha, Cliente, Vendedor, Comisionado, Sucursal, Total, Pago. En Comisiones se resalta Comisionado; en Ventas, Vendedor.

---

## Checklist Pollux

- [x] Toggle **Ventas / Comisiones** (`view=sales` \| `commissions`)
- [x] Default **Ventas**. Comisiones no es la home del reporte
- [x] Subtítulo = `view_label` + `period_label`
- [x] **Descargar Excel** → `GET .../by-seller/export/excel` con los mismos params
- [x] Un solo chip de periodo; Rango es el único que manda fechas
- [x] Cascada razón → sucursal
- [x] Cards: 4 KPIs según vista; comisión **solo** en Comisiones
- [x] Chip líder `summary.top` si hay datos
- [x] Mini barras `summary.branches` si hay 2+ sucursales
- [x] Columna persona: Vendedor vs Comisionado
- [x] Click fila → orders con el **mismo** `view`
- [x] Modal muestra las dos personas (vendedor y comisionado)
- [x] Banner metas; progress gorda en Comisiones
- [x] Empty state con copy de la vista activa
- [x] Paleta verde (ventas) / púrpura (comisiones)
