# UI — Crear orden con IA

Pestaña en Órdenes de venta (`/sales-orders/ai`, permiso `sales_orders:Create`). Necesita la IA de la organización configurada en Configuración › Inteligencia artificial.

## 2026-12-16 — Nota por renglón y unidad a la derecha

- Columna **Nota** en cada renglón (editable; la IA la llena si el pedido la trae). Se pasa al alta como nota del producto.
- La unidad sale abreviada a la derecha de la cantidad («kilos» → kg, «cajas» → cja, «piezas» → pza…).

## 2026-12-16 — Cliente y datos en una línea, stock y nombres legibles

- Cliente, fecha, hora, razón social, moneda, sucursal/ruta en **una sola línea** con controles iguales (32 px, mismo borde); notas abajo. El cliente elegido se ve como campo («Cambiar» al dar clic) y su búsqueda abre lista flotante.
- Productos en formato título («MANZANA VERDE» → «Manzana Verde») y con su **stock** (verde con cantidad, rojo «Sin stock») en el renglón, las opciones y la búsqueda. Se cuenta en los almacenes de la sucursal elegida.
- Si el pedido dice para cuándo («para mañana»), la IA pone la fecha de entrega.

## 2026-12-16 — Datos de la orden en el borrador, cliente por nombre, fotos en grande, PDF y Excel

- **Datos de la orden** abajo del cliente, con los mismos campos y reglas del alta (Configuración › Órdenes de venta): fecha y hora (opcional; la fecha se ve según la configuración y «Requiere envío»), razón social (la del usuario o la predeterminada), sucursal, tipo de orden, moneda, Mesa de control, Requiere envío (con los valores por razón social), ruta y notas. «Crear orden» exige los obligatorios y el alta abre en Productos con todo puesto.
- **Cliente por su nombre:** se muestra y se busca primero por el nombre del cliente (también nombres pegados como «ALMAVERDE» contra «alma verde»); la empresa o razón social sale como detalle. En la búsqueda, flechas ↑↓ para moverse, Enter elige y Esc cierra. Igual en la búsqueda de producto.
- **Chat más chico** (hasta 380 px; el borrador se lleva el resto).
- **Fotos con clic:** las fotos enviadas se abren en grande (Esc o clic afuera cierra). Los PDF se abren en otra pestaña.
- **Adjuntos:** fotos, PDF y Excel/CSV (máx. 6 por mensaje). El PDF lo lee la IA completo; el Excel se convierte a texto por hoja en el servidor.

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
