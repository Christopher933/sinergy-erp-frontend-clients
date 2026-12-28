# UI — Alta de orden de venta y cotización

## 2026-12-28 — Sale con y Cobro
- En órdenes con envío se indica si sale con factura o remisión y cómo se cobra. «Según el cliente» usa su configuración. También se cambia al modificar la orden.
- Solo aparece si `creation-settings` manda `delivery_billing`.

## 2026-12-28 — «Orden sin terminar» solo en Órdenes de venta

- La barra ya no sale en las demás pantallas porque tapaba contenido (totales de Cuentas por cobrar). El borrador se conserva igual y aparece al volver a Órdenes de venta.

## 2026-12-23 — Productos del cliente y confirmación

- `customer_products`: los productos ligados al cliente salen primero con la marca «Del cliente»; «Solo del cliente (N)» deja solo esos. El botón no aparece si el cliente no tiene.
- `confirm_to_customer`: al crear se abre la ventana para enviar la confirmación. Cerrarla no afecta la orden.

## 2026-12-23 — Borradores, cantidad 0, hora, historial y modificar

- **Borrador** (`keep_drafts`): lo capturado se guarda solo en el navegador, por usuario y organización (5 máximo, 7 días). Al cerrar queda la barra «Orden sin terminar» (`app-order-draft-bar`) en cualquier vista, también en celular y al recargar. No aparece en POS, portal del chofer ni Mesa de Control.
- **Cantidad 0** (`allow_zero_quantity`): el producto queda «Por pesar» y Mesa captura cuánto salió.
- **Precio 0** (`confirm_zero_price`): pide una confirmación rápida.
- **Hora**: `app-time-field`; al llegar con el teclado se abre la lista. Entiende «10», «10 am», «1430». En celular usa el reloj del teléfono.
- **Historial** (`product_history`): botón Historial o Ctrl+H, con ventas al cliente, todas las ventas y compras.
- **Modificar** (`full_edit`): la misma ventana con `data.editOrderId`; manda solo lo que cambió a `POST /sales-orders/:id/changes`. Si la orden ya está en Mesa y `notify_group_on_change`, pide confirmar los cambios y el grupo de WhatsApp.

## 2026-12-16 — Órdenes sin stock

- Con «Permitir órdenes sin stock» (Configuración › Órdenes de venta) el buscador muestra también productos sin existencia y deja agregarlos; el renglón dice «Sin stock · en espera» o «X disp. · resto en espera».
- Al guardar, la orden queda Creada y el aviso dice que se surte sola cuando llegue inventario.

## 2026-12-16 — Razón social a la derecha de Moneda

- En Datos de la orden, Moneda y Razón social van en la misma fila (Moneda primero, Razón social ocupa el resto). Enter sigue ese orden. Con sucursal visible: Moneda · Razón social · Sucursal.
- Desde «Crear orden con IA», la nota de cada renglón llega como nota del producto.

## 2026-12-16 — Cantidad antes de Nota, Enter con lista y sin almacenes

- Columnas del renglón: Producto · UOM · **Cant. · Nota** · Precio · lista · …
- Enter en el renglón: Cantidad → Nota → Precio → buscar otro producto (Shift+Enter regresa).
- Al elegir una lista en la flechita del precio, el foco vuelve al precio para seguir con Enter.
- Se quitó del renglón el nombre de los almacenes (p. ej. «Bodega seca, Almacén frío»); se deja el stock.
- Desde «Crear orden con IA» recibe `data.aiOrder` (fecha, hora, razón social, sucursal, tipo, moneda, mesa de control, envío, ruta, notas) y abre en Productos.

## 2026-12-16 — Precio y lista en un solo campo; nota como campo chico

- **Precio · lista:** un solo campo. Al agregar el producto se llena con la lista del cliente (o el sugerido) y se puede escribir otro precio. La flechita de la derecha abre las listas con su precio; elegir una (o «Sugerido») reemplaza el precio. Abajo dice de dónde salió: el nombre de la lista, «Sugerido» o **Manual** (en ámbar, si se escribió a mano).
- **Nota:** la columna «Lista» ahora es la nota del renglón: campo chico siempre visible (antes era el botón «+ Nota»). En celular va en la barra de la tarjeta.
- Por qué: menos columnas y clics; la lista solo propone el precio.

## 2026-12-16 — Calendario abierto al iniciar y llenado desde el chat de IA

- Al abrir el alta, la fecha toma el foco y su calendario se abre solo (la hora no). Igual al llegar a la fecha con Enter.
- Recibe `data.aiLines` (de «Crear orden con IA»): con la sucursal lista busca cada producto, lo agrega con su unidad y precio normales y pone la cantidad. Los que no tienen stock o unidad se avisan.
- Si `data.customerId` no está entre los primeros 100 clientes, se trae solo.

## 2026-12-16 — Razón social siempre preseleccionada y hora opcional

- La razón social ya no queda vacía: toma la del usuario; si no, la marcada como predeterminada (`fiscal_configurations.is_default`); si no, la primera.
- «Hora de entrega» dice «(opcional)».

## 2026-12-16 — Datos en una sola tarjeta, en orden de captura

La pestaña Datos tenía dos tarjetas (Cliente / Datos de la orden) y textos de ayuda que confundían. Ahora es una sola tarjeta en cuadrícula de 4 columnas, en el mismo orden en que avanza Enter:

1. Fecha · Hora · Cliente (2 columnas; si no hay fecha, el cliente va a lo ancho)
2. Razón social · Sucursal (2 + 2; sin sucursal, la razón social va a lo ancho)
3. Opciones: Tipo de orden · Moneda · Mesa de control · Requiere envío (una columna cada una)
4. Ruta (solo con envío) y Notas a lo ancho

- Cada campo sigue saliendo solo si la empresa lo deja visible en Configuración › Órdenes de venta; la cuadrícula se acomoda sola con lo que quede.
- La ayuda del tipo de orden pasó al tooltip del campo. Solo queda el aviso de USD (tipo de cambio).
- Abajo, una línea recuerda las teclas (Enter, Shift+Enter, Ctrl+Enter).
- Menos de 900 px: 2 columnas; celular: 1 columna.
- Renumeración de `data-nav`: fecha 1, hora 2, cliente 3, razón social 4, sucursal 5, tipo 6, moneda 7, mesa 8, envío 9, ruta 10, notas 11.

## 2026-12-16 — Captura con teclado tipo CONTPAQi y campos por empresa

Los usuarios vienen de CONTPAQi y capturan con teclado. Orden de venta y cotización usan el mismo modal, así que las dos se comportan igual.

**Flujo lineal (Enter = siguiente campo)**

| Orden | Campo | `data-nav` |
|---|---|---|
| 1 | Fecha tentativa (arranca aquí al abrir) · Hora | 1 · 2 |
| 2 | Cliente: al llegar se abre la lista; flechas eligen, Enter selecciona y avanza | 3 |
| 3 | Razón social · Sucursal | 4 · 5 |
| 4 | Tipo de orden · Moneda · Mesa de control · Requiere envío · Ruta · Notas | 6–11 |
| 5 | Al terminar se pasa solo a **Productos** con el buscador enfocado | — |

- Solo cuentan los campos visibles y habilitados; si la empresa oculta uno, se lo salta.
- Shift+Enter regresa al campo anterior. En Notas, Enter avanza y Shift+Enter hace salto de línea. En los switches, Espacio cambia el valor.
- Productos: el buscador nunca se cierra. Flechas + Enter eligen → el foco baja a **Cantidad** del renglón nuevo → Enter → **Precio** → Enter → regresa limpio al buscador para el siguiente. Flechas ↑/↓ en Cantidad o Precio cambian de renglón. Ctrl+Enter guarda.
- El campo activo se ve: borde y fondo índigo, etiqueta en negritas y el renglón en edición resaltado.
- En tableta (tarjetas) no cambia el foco automático.

**Campos por empresa (multiempresa)**

No hay código por empresa: se usa la configuración existente `sales_order_creation_settings` (una fila por empresa, JSON `fields`), editable en Configuración › Órdenes de venta (`/settings/sales-order-creation`). Cada campo tiene `visible`, `required` y `default_value`. Si un campo está oculto, el front y el backend aplican su `default_value` igual.

| Empresa | Tipo de orden (`sale_scope`) | Mesa de control (`requires_selection_assembly`) | Requiere envío (`for_shipping`) |
|---|---|---|---|
| Verdulería | Oculto · Inventario | Oculto · Encendido | Oculto · Encendido |
| Maderería Zona Norte | Oculto · Inventario | Visible · Apagado | Visible · Apagado |
| Demás | Según su configuración (por defecto visibles) | | |

- Encima de la empresa, cada razón social puede fijar su propio valor de Mesa de control y Envío (`fiscal_configurations.so_default_selection_assembly` / `so_default_for_shipping`; vacío = usa el de la empresa).
- La cotización no lleva tipo de orden, mesa ni envío; esos se definen al convertirla en OV.
- Para una empresa nueva: entrar a la configuración, ocultar lo que no usa y dejar el valor que debe llevar siempre.

## 2026-12-11 — Atajos con Ctrl

F4 abría el Explorador de Windows en algunas laptops. Ahora: Ctrl+B buscar cliente, Ctrl+I nuevo cliente, Ctrl+1 datos, Ctrl+2 productos (Alt+1/Alt+2 siguen). Sin teclas F.

## 2026-12-11 — Alta más rápida: valores por razón social, atajos y switches compactos

- «Mesa de control» y «Requiere envío» nacen con el valor de la razón social elegida (Configuración · órdenes de venta · «Valores iniciales por razón social»). Sin valor propio usa el general. Al cambiar la razón social se vuelven a aplicar. No hay reglas por organización en el código.
- Los dos switches van lado a lado, de 34px, con la explicación en el tooltip.
- Atajos (escritorio): F2 buscar cliente, F4 nuevo cliente, Alt+1 datos, Alt+2 productos, Ctrl+Enter guardar. Se ven en los tabs y en el botón Nuevo. Solo actúan si el alta es el diálogo de arriba.
- Al crear un cliente desde aquí queda seleccionado en la orden.

## 2026-12-11 — Órdenes manuales a caja, por razón social

- Configuración → Órdenes de venta: tarjeta **«Órdenes manuales a caja»** con un interruptor por razón social (se guarda con «Guardar»).
- Apagado: las órdenes creadas desde el administrador no salen en Contabilidad · punto de venta ni ofrecen «Enviar a caja»; se cobran por cobranza al cliente. Encendido (por defecto): como antes.
- La Verdulería: «LA VERDULERIA DE TIJUANA» apagada; «CENTRAL DE VERDURAS TIJUANA» encendida (usa punto de venta).

## 2026-12-10 — Hora de entrega

- Junto a «Fecha tentativa» va **Hora de entrega** (opcional, cada 15 min). Se guarda en `expected_delivery_time` y el planificador la muestra en la tarjeta. No aplica a cotizaciones.

## 2026-12-08 — Clonar abre el alta prellenada (COM-01)

- La pestaña "Clonar orden" se quitó. Ahora **Clonar orden** (acciones del detalle, permiso de crear) abre este modal con `data.cloneFrom` y todo editable: cliente, razón social, sucursal, tipo de venta, moneda, productos, cantidades, precios, notas por línea y generales. Nada se guarda hasta **Crear orden clonada**.
- Encabezado "Clonando OSV-…" y franja (`core/components/clone-banner`) con chips de cambios contra el original ("Cliente", "+2 productos", "1 renglón editado"…).
- Al clonar, cambiar razón social o sucursal ya no borra los renglones. El concepto libre (`custom_description`) de la OV origen se conserva y se puede editar en el renglón.
- Vendedor: quien clona; comisionado: el del cliente; fecha: hoy. No se copia el descuento global. Las OV POS también se clonan (como venta manual).
- Lógica compartida con cotización y OC: `src/app/core/utils/order-clone.util.ts`.
- Cotización: la nota por línea ("+ Nota") ya aplica también (VEN-03).

## 2026-12-08 — Precio de la siguiente lista si no hay precio

PRE-02 (Verdulería): un cliente en Lista 2 con un producto sin precio en L2 (o precio 0) se quedaba sin la lista elegida.
- Al agregar el renglón o cambiar cliente/unidad se busca la siguiente lista con precio: números mayores en orden (L2 → L3 → L4…); si ninguna tiene, se da la vuelta desde L1. Solo listas activas.
- El renglón muestra "Precio de L3" (tooltip "Sin precio en su lista; se tomó de la siguiente disponible") y la lista de respaldo aparece en el selector. Elegir otra lista a mano quita la pista.
- Util compartido: `src/app/core/utils/price-list-fallback.util.ts` (+ spec). Aplica a orden de venta y cotización (mismo modal); el punto de venta no asigna listas por cliente.

## 2026-12-05 — Búsqueda de clientes en el servidor

El modal (orden y cotización) solo cargaba los primeros 100 clientes y filtraba en pantalla; los demás no aparecían.
- Al escribir 2+ letras busca también en el servidor (`GET /tenant/customers?search=`, 300 ms) y agrega los resultados.
- El filtro local coincide por palabras y sin acentos ("salvador cor" → "J. SALVADOR CORTES ORTIZ").

## 2026-12-05 — Tarjeta móvil compacta y conteo de productos

En celular/iPad cada producto ocupaba casi una pantalla; con 40 renglones no se podía revisar.
- Tarjeta: número de renglón, nombre/código/stock y una sola fila **Cantidad · Precio s/IVA · Importe**.
- UOM, lista, descuento e impuestos van plegados; la línea de resumen ("Pie Tabla · Sugerido · IVA 16%") los abre. "+ Nota" al lado.
- Pie: **N productos** (pastilla) y **Total** grande arriba; subtotal/IVA chico abajo.
- El buscador queda fijo arriba al recorrer la lista; en celular la sección pierde el marco para ganar ancho.

## 2026-12-05 — Pestañas Datos | Productos y búsqueda al escribir

- El alta de OV/cotización se divide en pestañas: **Datos de la orden** (cliente + datos) y **Productos** (con contador). Una orden puede tener 40+ renglones y ya no comparte scroll con los datos.
- Botón "Productos →" en el pie mientras se está en Datos. Al guardar con faltantes lleva a la pestaña que falta.
- Buscador de productos: la lista sale hasta que se empieza a escribir (al solo dar clic mostraba productos y confundía).

## 2026-12-05 — Nota de la línea bajo demanda

- Al crear la OV, la nota de cada renglón ya no está siempre abierta: hay un botón **+ Nota** junto a la bodega (tabla) o bajo el renglón (tarjetas). Al tocarlo aparece la nota con el cursor puesto.
- Si la línea ya trae nota, se muestra abierta. Cotizaciones no cambian (no llevan nota de línea).

## 2026-12-02 — Creación responsive

El alta de OV y de cotización (`create-sales-order-modal`) se rehízo para escritorio, iPad y celular. Mismo comportamiento: API, validaciones, stock, listas de precio, IVA/IEPS por razón social, moneda, ruta y envío.

- Sin pestañas: secciones **Cliente** (cliente, razón social, sucursal) y **Datos de la orden** lado a lado; abajo **Productos**. Un solo scroll.
- Escritorio: radio 14px, header de 56px con cerrar de 32px, campos de 34px con etiqueta arriba, tabla densa con edición en línea. Pie fijo con totales (renglones, subtotal, IVA, IEPS, total) y Cancelar / Crear. Ctrl+Enter guarda.
- < 1024px: una columna; búsqueda de producto a todo el ancho; cada renglón es tarjeta (nombre 2 líneas, SKU, cantidad con − / +, precio, UOM, lista, desc., IVA, importe; quitar de 34px). Totales arriba de botones de 44px con margen seguro.
- < 640px: pantalla completa (regla `:has(app-create-sales-order-modal)`, sin tocar quien abre), textos de 16px, panel de productos al ancho de la pantalla, fecha nativa.
- Estilos compartidos con la OC en `sales-orders/styles/_order-create-sheet.scss`.

## 2026-11-04

En Productos hay una sola lista. La búsqueda queda debajo de las pestañas. Al elegir un producto, el renglón entra a esa lista y ahí se edita unidad, lista, cantidad, precio, descuento, IVA e IEPS. No hay una segunda fila para confirmar.

IVA, cuando la razón social lo tiene activo, es un selector compacto (0, 8, 16 o la tasa del producto). El importe y el total siguen incluyendo el impuesto.

## 2026-11-03

El producto no se agrega en otro modal. La búsqueda es por código, SKU o nombre, y Enter toma el primer resultado. Código y disponible van en el nombre del renglón. Un servicio sin stock sí se puede agregar; un producto sin stock en la sucursal, no. El mismo flujo vale para cotización. La ventana abre a 1200px.

## 2026-11-04

Si el cliente tiene listas de precio, el selector Lista muestra solo esas. La predeterminada queda elegida al agregar un producto. Si el producto no tiene esa lista, se queda en Sugerido.
