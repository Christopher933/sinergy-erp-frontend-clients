# UI — Productos en detalle de cliente

Secciones **Productos más comprados** y **Productos que le pueden interesar** en el detalle (`/customers/detail/:id`).

Implementado en `customer-product-insights` + `customer-detail`.

## 2026-12-02 — Rediseño de productos más comprados y sugeridos

- Se quitaron los carruseles de tarjetas grandes: ahora “más comprados” es un ranking compacto con monto, compras, unidades, última compra y barra de participación; “sugeridos” es una rejilla de mosaicos con motivo.
- Por qué: las tarjetas con foto ocupaban mucho y no mostraban monto ni fecha. Sin cambios de API.

## Dónde

Entre la card de información (tabs) y Órdenes de venta. Desktop: dos columnas. Mobile: apiladas (más comprados arriba). No van como tabs del header.

## Endpoint

`GET /tenant/customers/:id/product-insights` — permiso `customers:ComprasFrecuentes`.

Query: `most_purchased_limit` y `recommended_limit` (default 8, máx. 20).

Carga al montar la sección, no embebida en `GET /customers/:id`.

## Cards

Dos tarjetas `cd-card` (12px, borde #eef0f4). Desktop ≥1024: dos columnas (1.15fr / 1fr). Tablet y teléfono: apiladas.

- **Más comprados**: ranking compacto (1–N, top 3 en azul). Cada fila: avatar (foto o iniciales con tono), nombre, SKU, `Últ. {last_purchased_at | 'MMM d yy'}`, barra fina de participación (sobre `total_amount`; si no hay montos, sobre `total_quantity`), y a la derecha `total_amount` + “X compras · Y uds”. Cabecera con contador y monto acumulado.
- **Sugeridos**: rejilla de mosaicos (2 col; 3 en tablet; 1 col <420px). Avatar, nombre (2 líneas), SKU, subcategoría/categoría y chip `reason_label` (violeta = misma subcategoría, azul = misma categoría). Sin precio: el endpoint no lo envía.

Click en fila o mosaico abre el modal de producto (`ProductDetailModalComponent`).

## Vacío

| Caso | Texto |
|------|--------|
| Sin más comprados | Aún no hay compras registradas |
| Con compras y sin sugerencias | No hay sugerencias por categoría por ahora |
| Ambos vacíos | Las dos secciones se muestran con empty corto |
