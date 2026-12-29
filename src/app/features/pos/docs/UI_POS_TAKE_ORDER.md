# UI — POS Ventas: tomar pedido



## 2026-12-29 — El flete aparece sin salir del punto de venta
- Al activar el flete en un producto con el punto de venta abierto, el botón «Agregar flete» no salía: las listas solo se leían al entrar.
- Ahora se vuelven a leer al cerrar la «i» del producto, al usar Actualizar y al regresar a la pestaña del navegador.

## 2026-12-23 — Botón «i» en la lista
- La vista de lista trae la «i» junto al nombre (en celular, junto al precio): abre la configuración del producto sin agregarlo, igual que en la cuadrícula. También en los productos en 0.
- El renglón dejó de ser `<button>` para poder llevar el botón adentro. Enter sigue agregando el producto marcado.

## 2026-12-23 — Buscar muestra todo; el filtro solo permite agregar
- Reemplaza lo de abajo: con texto en el buscador salen siempre todos los productos que coinciden, aunque nunca hayan tenido inventario en la sucursal. Sin texto, el catálogo queda igual.
- El filtro ahora se llama «Agregar sin inventario» y no cambia lo que se ve: solo deja agregar en 0, para cotizar. Los de flete se agregan sin encenderlo.
- Al hacer clic (o Enter) en uno que no se puede agregar, un aviso dice por qué y dónde encender el filtro.
- Orden: código exacto, después los que tienen existencia y al final los que están en 0.

## 2026-12-23 — «Sin inventario» también muestra lo que nunca ha tenido inventario
- El filtro solo dejaba agregar en 0 lo que ya salía en la búsqueda; los productos sin ningún lote en la sucursal no aparecían (los Kober nuevos).
- Encendido manda `include_unstocked=true` a `pos/summary`: salen como «Sin stock» y solo se cotizan. Apagado, el catálogo queda igual.
- Si la búsqueda no encuentra nada con el filtro apagado, el mensaje dice dónde encenderlo.
- Al cambiar de carrito, esos renglones ya no se quitan por no tener lotes.

## 2026-12-23 — Vender con flete sin existencia
- Un producto con lista de flete activa se agrega y se vende aunque esté en 0, sin encender «Sin inventario». El renglón conserva la etiqueta «Sin inventario».
- Los demás productos sin inventario siguen siendo solo para cotizar.

## 2026-12-23 — Productos con flete aunque no haya lotes
- El catálogo solo mostraba productos con algún lote en la sucursal; los Kober recién importados no salían ni con «Sin inventario». Con el submódulo `product_freight`, los que tienen una lista de flete activa salen siempre, con existencia 0. Lo decide el servidor (`pos/summary`); las demás organizaciones no cambian.
- Para agregarlos sin existencia se sigue usando Filtros › «Sin inventario», y esos renglones solo se cotizan.
- El botón «Sin inventario» encendido ya se lee al pasar el cursor.

## 2026-12-22 — Folios en renglones compactos
- Petición: la ventana de Anticipos se veía enorme y desordenada (tarjetas y botones grandes, etiquetas repetidas).
- Encabezado de 48px con las pestañas Anticipos / Copiar orden, buscador de 32px y un renglón por folio: cliente, folio con sus datos, importe y botones de 28px. La flecha abre los productos.
- Se quita la palabra «Anticipo» repetida en cada folio; la venta ligada va junto al folio. El alto ya no cambia al pasar de pestaña. En celular es pantalla completa con botones para el dedo.

## 2026-12-22 — Flete por piezas
- Submódulo `product_freight`: los productos con lista de flete traen el botón «Agregar flete» en el carrito. El vendedor decide; apagado por default.
- El carrito arma un renglón «Flete» por lista y suma las piezas de todos los productos que la usan (`utils/pos-freight.util.ts`). Por tamaño cuenta piezas, no pies. Quitar el renglón lo apaga en sus productos.
- Un folio reabierto conserva el flete pactado mientras no cambien las piezas.
- Si las listas no cargan no deja guardar, para no vender sin cobrar el flete.
- Corrección: el tamaño ya se conserva al refrescar el carrito y al continuar un folio (antes la línea volvía como pies sueltos).

## 2026-12-21 — Buscar cliente por teléfono, correo o RFC
- El selector de cliente muestra todo lo que encuentra el servidor (nombre, empresa, teléfono, correo, RFC, razón social). Antes la pantalla volvía a filtrar solo por nombre o empresa y ocultaba los demás.
- Si una búsqueda anterior responde tarde, ya no reemplaza a la más reciente.

## 2026-12-21 — Venta directa según la sucursal
- `AuthService.isPosDirectSale()` = submódulo prendido y la sucursal activa con `pos_direct_sale` (las sucursales sin dato siguen en venta directa). Lo usan el menú (POS Caja), el inicio POS, Folios y `PosStateService.isDirectSale()`.
- Al cambiar de sucursal se recalcula el menú (`sessionTick`): en Otay aparece POS Caja; en Las Palmas no.

## 2026-12-19 — Categorías desplazables en computadora
- La fila de botones de categoría tiene flechas ‹ › cuando hay más categorías hacia ese lado y se mueve con la rueda del mouse. En computadora no había forma de llegar a las ocultas (solo deslizando con el dedo).

## 2026-12-19 — Botones de categoría y precios por sucursal
- `getPosCategories` manda la sucursal de la terminal: solo salen categorías con productos cargados en esa sucursal (antes contaba toda la organización y una sucursal veía categorías vacías de otra).
- Los precios del producto en el carrito piden `billing_branch_id`: con «Listas por sucursal» la lista de la sucursal va primero.
- Dato: La Góndola, sucursal Otay con su menú (44 productos, lista «Precio Otay»); Las Palmas no cambia.

## 2026-12-18 — Avisos al cancelar anticipos y ventas con anticipo
- Folios → Cancelar anticipo: si aún no se cobra, ya no pide «entregar el dinero al cliente» (no hay factura ni cobro). Solo lo pide si el anticipo ya se cobró (`advance_collected` en `folio-quotations`).
- Caja → ⊘ en una venta que descuenta un anticipo cobrado: la confirmación avisa que también se cancelan el anticipo (factura y cobro) y que se regresa su dinero (`advance_collected` en la fila de caja).

## 2026-12-18 — Caso 2: el concepto de anticipo no entra al carrito
- Al continuar un anticipo sin productos, la línea «ANTICIPO DEL BIEN O SERVICIO» ya no se carga como producto (filtro sin distinguir mayúsculas, `isAdvanceConceptSku`).

## 2026-12-18 — Anticipo sin cliente desde «Guardar cotización»
- Sin cliente (o cliente sin datos fiscales) el diálogo ya no bloquea: avisa «Se timbra a público en general», pide «Nombre de la persona» (obligatorio sin cliente) y oculta Uso CFDI (va S01).
- El nombre viaja como `walk_in_name` al crear la cotización y al reenviarla a caja.

## 2026-12-18 — Reenviar anticipo regresado desde Folios
- Folios → Anticipos → Continuar en un anticipo sin cobrar que caja regresó lo abre como ticket regresado: se corrige y «Enviar a caja» reenvía el mismo folio. Antes cargaba el carrito suelto y Cotizar creaba otra cotización.

## 2026-12-18 — Anticipo sin nota de crédito
- Registrar venta de un anticipo timbra solo la factura de la mercancía con el anticipo descontado y relacionado (07). Ya no sale la nota de crédito -ANT.

## 2026-12-18 — Anticipo a público en general y botón Cancelar
- El asistente de anticipo ya no exige cliente con datos fiscales: avisa que se timbra a público en general (XAXX010101000) y pide el nombre de la persona.
- Sin cliente del catálogo el anticipo usa el cliente de mostrador con ese nombre.
- Folios → Anticipos: botón «Cancelar» (factura, cobro, venta ligada y cotización).

## 2026-12-18 — Cliente fijo al continuar un anticipo
- «Continuar» un anticipo carga la venta con el cliente del anticipo (ya no hereda el cliente del carrito anterior).
- En un anticipo con productos (ya convertido en venta) el carrito toma el cliente de la cotización, no el que tenga la venta.
- Con anticipo cobrado no se puede cambiar ni quitar el cliente: la factura de la mercancía se relaciona con el anticipo y el SAT pide el mismo receptor.

## 2026-12-17 — Búsqueda y vista se conservan al refrescar

- La búsqueda del catálogo y la vista (cuadrícula o lista) se guardan en `sessionStorage` (`pos_catalog_search`, `pos_catalog_view`): al refrescar la pestaña vuelven igual. La vista por sucursales no se guarda.
## 2026-12-17 — Precios al cerrar la info del producto

- Al cerrar la «i» del producto se borra la caché de precios de ese producto y se recargan las listas de los renglones del carrito; antes el select seguía con los precios viejos.
## 2026-12-15 — Botón Cortes (venta directa)

- Junto a Folios, botón **Cortes** (`components/pos-cortes-dialog`): muestra el corte abierto (ventas y total) con «Cerrar corte e imprimir», o «Iniciar corte» si no hay; abajo los cerrados del día con «Imprimir» para reimprimir.
- Registrar venta en venta directa imprime siempre 2 tickets (`DIRECT_SALE_TICKET_COPIES`), cada uno cortado: con PassPRNT la 2ª copia va en otro trabajo al regresar de imprimir la 1ª (`printReceipt(..., { cutEach: true })`, pendiente en localStorage `pos.passprnt.pendingCopies`, se retoma en `app.ts`).
- Folios (venta directa): botón «Ticket» en cada venta abre la vista previa del ticket con opción de reimprimir.
- Abrir PassPRNT solo (sin toque) no funcionó en Chrome Android: la 2ª copia se pide con un aviso «Falta una copia · Imprimir copia» al volver (en la pestaña que sea; `resumePendingPassPrntCopies` / `watchPendingPassPrntCopies`). La reimpresión desde Folios va con 1 copia (2 en PassPRNT salen pegadas).
- Al cerrar se imprime el ticket con todas las ventas del corte y el resumen por producto (mismo flujo de impresora que el ticket de venta).

## 2026-12-15 — IVA 0%, vendedor fijo y ticket en Android (venta directa)

- Submódulo `pos_zero_iva` (IVA 0% en punto de venta): el POS no suma IVA; el total es el precio de lista (Square en La Góndola). Se oculta la fila de IVA y el selector 8%/16%. Migración `1799200000003`, prendido solo para La Góndola.
- Venta directa: el vendedor se guarda también en localStorage. Al imprimir con Star PassPRNT, Android vuelve a abrir la página y se perdía; ya no pide el código después de cada ticket.
- Venta directa: ya no sale el aviso "Corte del día anterior sin cerrar"; el menú del POS entra directo a Ventas, sin la tarjeta de Caja.
- Ticket por PassPRNT: letra monoespaciada de Android (Droid/Noto Sans Mono). Courier New se cambiaba por una más ancha y el precio se partía en dos renglones.
- Tableta: el botón de sesión muestra solo la sucursal (el nombre del vendedor no cabía); el vendedor sigue dentro del menú.
- Ticket por PassPRNT: los renglones de importe («NOMBRE   $25.00») se dibujan en dos columnas (nombre a la izquierda, precio a la derecha); con solo espacios el precio se partía. Prueba en `utils/escpos-ticket-html.util.spec.ts`.
- Ticket: hora de 12 h («15 dic 2026, 4:06 pm»). La Góndola: encabezado «La Góndola de Venecia» (configuración de tickets).
- Venta directa: Folios abre en «Ventas del día» con todas las ventas de hoy sin buscar (`created_from` = medianoche local); buscando se ven otros días. Sin pestañas Anticipos/Cotizaciones y sin botón Cotizar en el carrito.
- Cargas de fondo cortadas (status 0, al volver de PassPRNT) ya no muestran «Ocurrió un error en el POS»; si Registrar venta falla sin mensaje, el aviso trae el código.
- Corrección: pantalla en blanco al abrir (ciclo AuthService ↔ PosStateService); ahora el POS pide AuthService al usarlo.

## 2026-12-15 — Botones de categoría, sin selección de texto y deslizar para quitar

- Submódulo `pos_category_chips` (Botones de categoría): fila deslizable arriba del catálogo con "Todos" y las categorías activas con productos (`GET inventory/pos/categories`, orden por `display_order`). El filtro va en `pos/summary?category_id=`; con texto en el buscador se busca en todas.
- La Góndola: 9 categorías (Americanos, Lattes, Chai y matcha, De olla, Especiales, Frappés, Tés y tónicos, Extras, Tienda); donas y pan dulce de prueba desactivados (no borrados) y categorías viejas apagadas. Migración `1799200000002`.
- Todo el POS: el texto no se selecciona (solo campos de captura).
- Carrito: deslizar una línea a la izquierda la quita (`directives/pos-swipe-delete.directive.ts`, solo dedo/lápiz); el botón de borrar sigue.

## 2026-12-15 — Venta directa (sin caja) y vista inicial del catálogo

- Submódulo `pos_direct_sale` (Venta directa, hijo de Punto de venta): Registrar venta no pide confirmación, notas ni envío; crea la venta, la marca pagada en efectivo por el total (`POST pos-shifts/sales/:id/direct-collect`) e imprime el ticket con la configuración de tickets. Se ocultan "En caja", el estado del corte y el menú POS Caja.
- Cortes en venta directa: el servidor usa el corte abierto (aunque sea de otro día) o abre uno solo; nunca pide cerrar el anterior ni deja ventas en cola.
- Submódulo `pos_catalog_cards` (Catálogo en cuadrícula): el POS abre en tarjetas; apagado abre en lista.
- En tableta se quitó el botón + de las tarjetas: se agrega tocando la tarjeta. El menú de sesión ahora muestra etiqueta arriba y valor abajo.
- Prendidos solo para La Góndola de la Venecia. Por qué: ahí no hay caja ni cortes; solo venta y ticket.

## 2026-12-15 — Diseño para tableta

- En tableta (iPad, Samsung, Android; detección por navegador en `core/utils/tablet-device.util.ts`) el POS usa `pos-take-root--tablet` y los estilos de `pages/take-order/_pos-tablet.scss`. En computadora no cambia nada.
- Barra superior: corte, terminal, sucursal y vendedor van en un solo botón (vendedor + sucursal) que abre un menú; se ocultan los atajos de teclado.
- Controles para dedo: cantidad, quitar, precio y descuento de 40–42px; botones Cancelar/Cotizar/Registrar de 54px; letra más grande en tarjetas y líneas; carrito más ancho (hasta 45% de la pantalla).
- Probar en computadora: `?tablet=1` en la URL (se recuerda; `?tablet=0` regresa) o el modo dispositivo de Chrome con un iPad o Galaxy Tab.
- Por qué: en tableta todo se sentía chico y apretado, sobre todo el carrito.

## 2026-12-15 — Vender sin inventario

- Con el submódulo `pos_no_inventory` (`SUBMODULES.posNoInventory`) todo producto con precio se agrega y se cobra sin importar la existencia; no salen las etiquetas de stock ni el botón "Sin inventario".
- El menú oculta Inventario y Transferencias (`hiddenWithFeature` en el sidebar). Pedido para La Góndola de la Venecia, que solo usa el punto de venta.


## 2026-12-14 — Sin contador de productos

Se quitó el texto «N productos» junto a Filtros en el catálogo: no aportaba al vendedor y ocupaba espacio en la barra.

## 2026-12-03 — El folio abierto ya no se pierde

Antes, con un folio en el carrito (ticket regresado de caja o anticipo), el carrito no se guardaba (`if (editing) return`): al salir de la vista, recargar o llegar una actualización se perdían el folio y los cambios. Ahora se guarda aparte en `localStorage` (`pos.editingTicket.v1:<usuario>:<sucursal>:<razón social>`): estado del folio, cliente y líneas con los precios del documento (sin reprecio). Al entrar se recupera con el aviso "Se recuperó el folio…". Se borra al terminar (enviar a caja, registrar, cancelar). Vence a los 3 días. C1/C2/C3 siguen guardando lo estacionado como antes.

## 2026-12-03 — Folios: cliente del mismo documento

Al continuar o copiar un folio, el nombre del cliente en el carrito sale del mismo documento que su id (detalle de la venta o cotización), no de la fila de la lista. Antes, con COT-000405 → OSV-000845, el carrito decía "Nilda Janet" (cliente de la cotización) pero trabajaba con "PUBLICO EN GENERAL" (cliente de la venta), y Editar abría a ese otro cliente.

## 2026-12-03 — Ventas en caja: volver a la lista

En el detalle de una venta dentro de "Ventas en caja", "Ocultar" pasa a un botón visible "← Volver a la lista" (Esc también regresa). El fondo de la ventana es `position: fixed` con z-index 1250 para que ninguna capa del POS (header, carrito) tape la X ni ese botón.

## 2026-12-03 — Editar el cliente elegido

Con un cliente registrado en el carrito, junto a "Cambiar" está **Editar**: abre su ficha en Datos fiscales (`CustomerEditModalComponent`) para corregir RFC, régimen o CP sin buscarlo otra vez, y vuelve a leer sus datos fiscales al cerrar.

## 2026-12-03 — Textos: tamaño en lugar de medida

El selector, el grupo del carrito ("+ Tamaño", "N tamaños") y las líneas ("Tamaño 6 pie") dicen tamaño. Solo texto; `measure` no cambia.

## 2026-12-03 — Productos por medida

- Al tocar un producto con `sells_by_measure`, se abre el selector: medidas habilitadas (con el precio por pieza), piezas, "Agregar" o "Agregar y otra medida".
- Cada medida es una línea con `measure`; `quantity` = piezas × medida en la unidad del producto y `unit_price` por unidad, así totales, listas y descuentos no cambian. El contador de la línea es de piezas.
- El carrito agrupa las medidas del mismo producto bajo un encabezado con su total, "+ Medida" y "Quitar todo"; cada medida se puede quitar sola.
- `measure` viaja en la orden, en la cotización, en los carritos guardados y al regresar un ticket.

## 2026-12-02 — Barra del catálogo en celular

- En celular (<768px) la barra de búsqueda se apretaba (sobre todo en pantallas chicas). La sucursal pasa al panel de Filtros, "Filtros" queda solo como ícono y abajo de 430px se oculta el conteo de productos. En iPad la barra queda igual.

## 2026-12-02 — Lista sin botón Agregar

En la vista de lista (tarjetas en celular/iPad) se quitó el botón "+" de cada tarjeta: tocar la tarjeta agrega el producto, con las mismas reglas (sin stock, sin precio, solo cotizar). La tarjeta bloqueada se sigue viendo en gris.

## 2026-12-02 — Móvil: botón Agregar y acciones del carrito

- Tarjeta de la lista: "Agregar" ahora es un botón cuadrado de ícono de 32px (antes botón con texto que quedaba grande); el ícono tiene tamaño fijo de 16px.
- Carrito lateral en móvil: se quita "Cancelar" de abajo; "Descartar orden" pasa a un ícono de bote (rojo, círculo de 34px) junto a la X, con la misma confirmación. La X de cerrar es un círculo de 34px con fondo.
- Acciones en una fila de 44px: Cotizar y Registrar venta (este más ancho), texto en una línea. Escritorio sin cambios.

## 2026-12-02 — POS móvil: carrito lateral y lista

- **Carrito lateral** (<1024px): el catálogo ocupa toda la pantalla y el carrito es un drawer de `min(420px, 100%)` que entra desde la **derecha** (el botón está a la derecha de la barra), con fondo oscuro. Se abre con el carrito de la barra móvil del layout (con número de productos). Se cierra con el fondo, la ✕ del carrito, Esc, al cambiar de ruta y al terminar venta / cotización / anticipo. Lado configurable con `--pos-cart-drawer-dir` (1 derecha, -1 izquierda). Todo el carrito (cliente, renglones, totales, IVA, C1/C2/C3, anticipo/folio, Cancelar/Cotizar/Registrar venta) va dentro; la barra de acciones respeta el área segura. Escritorio igual.
- **Pantalla completa**: el botón se oculta en móvil y en pantallas táctiles.
- **Barra de sesión** (<1024px): una sola fila con scroll horizontal (sin barra visible): corte + terminal, sucursal, vendedor, Folios, Actualizar, En caja. Nada se parte en dos renglones; botones de 34px+ al dedo.
- **Vista lista por defecto**: cada vez que se entra al POS el catálogo arranca en lista. Tarjetas o sucursales duran solo mientras la pantalla está abierta (ya no se guarda en `localStorage`).
- **Lista y sucursales responsivas** (<1280px): tarjeta única `.lp-card`. Lista: Nº pieza + nombre + stock (`.lp-status`: verde, ámbar ≤5, rojo sin stock) · precio MXN + **Agregar** (34px) · unidad · almacén · medidas. Sucursales: Nº pieza + producto + existencia · sucursal (aquí resaltada) + unidad · ciudad. Escritorio ≥1280px conserva la tabla.

## 2026-12-02 — Carrito: cliente y totales

- Cliente: una fila de 52px con ícono (o iniciales si hay cliente registrado), nombre arriba y nota corta abajo ("Agregar nombre o RFC al ticket" / "Cliente registrado"); botón "Buscar cliente" (Ctrl+I) con estilo de botón plano. Sin degradados.
- IVA: el 8% / 16% va como control segmentado dentro de la misma fila "IVA" (antes eran pastillas sueltas debajo).
- Totales: filas de 26px con montos tabulares; Total en tinta oscura de 1.35rem con el número de productos. Validaciones (RFC 12–13, sin inventario solo cotizar, anticipo) sin cambios.

## 2026-12-02 — Código de vendedor en un solo paso

- Antes: tarjeta "Identifica al vendedor" con botón **Ingresar código** que abría un modal aparte.
- Ahora la misma tarjeta pide el código: `app-pos-seller-code-panel` (`components/seller-code-panel/`), centrada sobre el catálogo. Campo numérico de 48px y letra ≥16px (sin zoom en iOS), enfocado al aparecer, Enter o **Entrar** valida (`validateSellerCode`), error en la tarjeta y estado "Validando…". Al validar, el catálogo carga en su lugar.
- **Cambiar vendedor** (barra superior) muestra la misma tarjeta con **Cancelar**, que regresa al vendedor anterior.
- El carrito sigue bloqueado hasta identificar al vendedor. `SellerCodeDialogComponent` sigue solo para **Código de caja** en Cobro.

## 2026-12-02 — Catálogo: tamaño y rendimiento

- Máximo 3 columnas; 4 solo con catálogo ≥1180px; 2 o 1 en catálogos angostos.
- Tarjeta: foto completa (`contain`), nombre en 2 líneas, Nº de pieza, "N en stock · unidad · almacén", precio y botón en la misma fila.
- Rendimiento: las fotos ya no re-pintan el catálogo al cargar; `content-visibility: auto`; `loading="lazy"`, `decoding="async"`.
- Se restauraron los estilos del selector IVA 8%/16%.

Contrato de API en `sinergy-erp-backend-clients/src/api/pos-shifts/docs/UI_POS_FLOW.md`.

## Cliente

Fila del carrito:

- Sin cliente: hint de mostrador + botón **Existente** (abre el picker).
- Con cliente: iniciales + nombre + botón **Cambiar** + quitar.

El botón no debe mostrar ambos textos a la vez.

## Catálogo

En monitor caben **3 cartas** por fila y se ven grandes (foto 4:3). El ancho mínimo impide una cuarta columna. Si el catálogo se angosta o la pantalla es baja, las cartas se achican (foto más baja, menos padding y letra más chica) y siguen en 3, 2 o 1 según el ancho.

Stock y unidad van en badges separados, con el texto centrado. Nº pieza usa la misma altura para que la etiqueta no se pegue al borde de arriba.

## Cambios

### 2026-11-25

En el catálogo, **Bodega** (Todas las bodegas) y **Sin inventario** salen del botón **Filtros**, para que la búsqueda no se corte. Si hay alguno activo, el botón muestra el número. La sucursal, **Filtros** y el cambio de vista miden 26px, el mismo alto.

En pantallas chicas la barra de POS Ventas baja el texto y no se parte en dos filas. Si queda angosta, se ocultan las palabras Sucursal y Vendedor y se dejan el nombre y los botones Folios, En caja y Tickets más chicos. Las cartas de la cuadrícula se achican cuando el catálogo es angosto o la ventana es baja. El carrito no cambia.

En **Folios**, ventas y cotizaciones no se mezclan: hay dos filtros, **Ventas** y **Cotizaciones**. Cada carta muestra la empresa y, debajo y más chica, la persona cuando son distintas.

**Cotizaciones** lista todas las de la sucursal y la razón social, de cualquier vendedor (`GET /tenant/pos/folio-quotations`). No se recortan al usuario de la sesión ni a las primeras 30.

### 2026-11-24

En el cuadrito de **Corte abierto**, al pasar el cursor la terminal sale abajo como submenú. La barra no crece y no empuja el resto.

**Folios** en la barra lista cotizaciones y ventas de la sucursal y la razón social. **Llevar a carrito** las copia a C1, C2 o C3. Esos carritos guardan cliente y productos, sin precio, y al usarlos cobran el precio vigente. Un ticket regresado de caja no se mezcla con ellos hasta enviarlo o soltarlo.

En la barra, **Sucursal** y **Vendedor** ya no muestran el texto Cambiar. El clic en el cuadrito abre el cambio de sucursal o el código del vendedor. En una laptop chica ese enlace quedaba fuera del cuadrito.

### 2026-11-23

El modal de **Ventas en caja** es ancho (hasta 1120px). Los folios van en cartas apaisadas del mismo ancho y alto (unas tres por fila): folio, cliente, monto y un resumen (productos, hora, vendedor). Al abrir una, ocupa el ancho del modal y los productos salen en tabla (pieza, cantidad, precio, importe) con scroll, para listas de unos diez renglones. **Regresar a ventas** queda a un lado, en tamaño medio. **En caja** y **Tickets** en la barra suben un poco de tamaño.

Si caja tiene ese folio abierto (lo está cobrando o editando), al regresarlo se le quita al momento. Caja abre una ventana: «{vendedor} regresó {folio} a POS Ventas». El nombre es el vendedor con código abierto en esa terminal.

En cada línea del carrito, quien tenga el permiso **Ver y aplicar descuento porcentual al precio en POS Ventas** (`pos:ApplyPriceDiscount`) ve el botón **%** con una flecha. Al abrirlo salen el **5%**, el **3%** y otro porcentaje en un panel flotante, encima de la carta: la línea no crece. El precio de lista se tacha, sale el precio nuevo y la pastilla `−5%`. No es descuento de producto ni global: se guarda en `discount_percentage` de la línea. Sin el permiso no se ve el botón; si el ticket ya traía el descuento, se muestra y se conserva al reenviar. Clic afuera o Esc cierra el panel.

La barra dice **POS** y la **i** abre los atajos. **Ctrl+I** abre el cliente (también está en el botón Existente/Cambiar). Al buscar, el primer resultado queda marcado: las flechas lo mueven y Enter agrega ese renglón. Esc limpia la búsqueda y un segundo Esc sale de pantalla completa. **Ctrl+M** abre un modal al centro con las ventas en caja: folio, cliente, productos, totales y el botón para regresarla a ventas. F1 y F5 quedan para el navegador.

La vista de lista tiene columnas (Producto, Nº pieza, Existencia, Unidad, Precio). El renglón marcado va en violeta. El renglón completo agrega; el precio ya no se ve como botón. Los iconos de tarjetas y lista van centrados, y el activo se pinta. Junto a la búsqueda hay tarjetas/lista; la vista queda en el navegador. El desplegable de sucursal solo consulta existencia: si no es la sucursal de la venta, no se puede agregar. Si el folio ya existe, **Cambiar** cliente lo actualiza en la orden.

### 2026-11-02

Cartas del catálogo más grandes: máximo 3 por fila en monitor e iPad anchos, 2 o 1 si el ancho no alcanza. Badges de stock y unidad con el texto centrado, sin pegarse entre sí ni al borde superior.

### 2026-10-22

Tarjeta del catálogo rearmada: nombre más chico, **Nº pieza** en violeta (ya no se pierde en negro), stock y unidad como chips gemelos, precio contenido al pie.

Chrome Translate partía el DOM de Angular y apilaba **Cambiar** / **Existente** (y nombres/precios). La app queda en `lang="es"` con `translate="no"` / `notranslate` para que el navegador no la traduzca.

Los anticipos que caja devolvió salen en **Tickets** (`kind: "advance"`). Al abrirlos se carga la cotización y **Enviar a caja** reabre el diálogo de anticipo con el monto anterior.

