# UI — Crear orden con IA

Pestaña en Órdenes de venta (`/sales-orders/ai`, permiso `sales_orders:Create`). Necesita la IA de la organización configurada en Configuración › Inteligencia artificial.

## 2026-12-16 — Caja de mensaje tipo Claude y buscador sin doble borde

- La caja de mensaje es una sola tarjeta redondeada: capturas arriba, texto que crece solo y abajo «Captura», «Dictar» y el botón de enviar. Se quitó el renglón de ayuda de abajo.
- Los buscadores de cliente y producto se veían con doble borde (estilo global de inputs); ahora es una sola caja.

## 2026-12-16 — Primera versión: chat con voz y capturas

**Qué es:** un chat (estilo Claude) para capturar el pedido como llegue: escrito, dictado o en capturas de la orden de compra del cliente (su sistema, Excel, WhatsApp). La IA arma los renglones y el sistema los busca en el catálogo.

**Pantalla**
- Izquierda, chat: Enter envía, Shift+Enter hace salto de línea. Las capturas se suben con el botón, con Ctrl+V o arrastrándolas (máx. 6 por mensaje; se reducen antes de subir). El micrófono dicta en español de México (Chrome/Edge; el navegador pide permiso).
- Derecha, borrador:
  - **Cliente:** lo toma del mensaje («para Alma Verde»). Si hay varios parecidos da Opción 1, 2…; si no lo encuentra, se busca a mano.
  - **Tabla por renglón:** lo que pidió el cliente, cantidad (editable) y el producto del catálogo:
    - ✅ verde: encontrado (dice si se aprendió de pedidos anteriores, coincidió con el catálogo, lo sugirió la IA o lo eligió el usuario; «Cambiar» lo reabre).
    - 🟡 ámbar: hay varias opciones (p. ej. «cebolla» → blanca, morada…). Se elige con un clic.
    - 🔴 rojo: no se encontró. «Buscar» abre la búsqueda manual.
  - Se corrige platicando: «son 8 de cebolla», «quita el cilantro». Lo ya elegido se respeta.
- **Crear orden** se habilita con cliente, todo resuelto y cantidades. Abre el alta normal ya llena (cliente, productos y cantidades); ahí se revisan precios, stock y se guarda. Si un producto no tiene stock o unidad en la sucursal, se avisa cuál no se agregó.

**Aprende por cliente:** al crear, se guarda qué producto es cada referencia del cliente (tabla `ai_order_aliases`). La siguiente orden de ese cliente lo pone solo.

**Backend:** `POST /tenant/ai/sales-order/turn`, `GET /tenant/ai/sales-order/products`, `POST /tenant/ai/sales-order/learn` (ver `src/api/ai/docs/API_AI.md` en el backend).

**Archivos:** `pages/sales-order-ai/*`, `components/sales-tabs/*` (pestañas Órdenes / Crear orden con IA), `core/services/ai.service.ts`, `create-sales-order-modal` (`data.aiLines` y carga del cliente aunque no esté en los primeros 100).
