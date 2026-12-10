# UI — Sobreventa

## 2026-12-10 — Corrección: era Sobre pedido, no Sobreventa

- Se quitó Sobreventa. Ahora, con el submódulo Sobre pedido, las líneas de productos marcados "Sobre pedido" se separan al guardar en otra OV etiquetada **Sobre pedido** (misma petición). Si todo es sobre pedido, la orden sale marcada así.
- Aviso arriba de los renglones al agregar uno. Los productos Sobre pedido se pueden agregar sin existencia.
- Compras: el botón **Sobre pedido** muestra el número de OV por comprar y las lista arriba ("Ver orden", "Ya compré"). Badge en el menú y aviso con "Ver".

## 2026-12-10 — Sobreventa: orden aparte y aviso a Compras

- Submódulo **Sobreventa** (hijo de Productos), por organización desde Admin. Prendido solo en La Verdulería.
- Al crear la OV ya salen productos sin existencia. Si una línea pasa lo disponible, sale el chip "Sobreventa N" y arriba el aviso "Agregaste un producto de sobreventa".
- Al guardar se crean dos órdenes: la normal con lo que hay y otra marcada **Sobreventa** con lo que falta (si todo falta, solo la de sobreventa). El aviso dice los dos folios.
- La etiqueta Sobreventa sale en la lista y en el detalle de la OV.
- Compras: número rojo en el menú Compras / Órdenes de Compra, botón **Sobreventa** en Órdenes de compra con la lista (liga a cada OV y "Ya compré"), y aviso fijo con "Ver" cuando se crea una (y una vez por sesión si hay pendientes).

