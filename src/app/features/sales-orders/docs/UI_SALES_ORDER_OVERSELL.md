# UI — Sobreventa

## 2026-12-10 — Sobreventa: orden aparte y aviso a Compras

- Submódulo **Sobreventa** (hijo de Productos), por organización desde Admin. Prendido solo en La Verdulería.
- Al crear la OV ya salen productos sin existencia. Si una línea pasa lo disponible, sale el chip "Sobreventa N" y arriba el aviso "Agregaste un producto de sobreventa".
- Al guardar se crean dos órdenes: la normal con lo que hay y otra marcada **Sobreventa** con lo que falta (si todo falta, solo la de sobreventa). El aviso dice los dos folios.
- La etiqueta Sobreventa sale en la lista y en el detalle de la OV.
- Compras: número rojo en el menú Compras / Órdenes de Compra, botón **Sobreventa** en Órdenes de compra con la lista (liga a cada OV y "Ya compré"), y aviso fijo con "Ver" cuando se crea una (y una vez por sesión si hay pendientes).

