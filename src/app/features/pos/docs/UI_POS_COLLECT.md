# UI — POS Caja: método de pago

Contrato de API en `sinergy-erp-backend-clients/src/api/pos-shifts/docs/UI_POS_FLOW.md`.


## 2026-12-27 — Tamaño del ticket en Star TSP100 (QZ)
- Petición: en La Góndola el ticket salía a un tercio del papel. Causa probable (por la foto; no se vio la PC): Windows tiene la Star en hoja carta y el controlador encoge la hoja al rollo.
- «Ajustar al papel» (`scaleContent` de QZ) agranda el ticket al ancho de la hoja, sea carta o rollo. Es el valor inicial solo con el submódulo `pos_direct_sale` (La Góndola). Las demás siguen en «Normal», con el mismo trabajo de impresión de antes.
- Impresoras: con una Star TSP100 elegida sale «Tamaño del ticket» (Normal, Ajustar al papel, Doble, Triple). «Imprimir prueba» usa el tamaño marcado; se guarda en la computadora (`pos_ticket_size`).
- No toca ESC/POS (Bixolon, Epson) ni PassPRNT (tableta). Con «Ajustar», un ticket muy largo se ajusta al alto de la hoja y sale más angosto.
- Código: `utils/raster-ticket-job.util.ts`.

## 2026-12-23 — Pago mixto: cambio correcto con dólares y pesos, y total siempre a la vista
- Petición: con tarjeta + efectivo en dólares y pesos no salía bien el cambio ($50 USD para $898.42 pedía los pesos y regresaba los $50 USD completos).
- «Recibió MXN/USD» ahora reparte lo que cubre el efectivo (`setMixedCashReceived`, `settleMixedCash`): primero pesos, luego dólares, igual que en pago solo en efectivo. Lo que sobra es cambio; lo que falta se pide en pesos. No importa qué se capture primero.
- Al capturar la tarjeta, el efectivo toma el resto; si el cajero escribió «Aplica», ese monto se respeta y solo baja si los pagos se pasan del total.
- `received_cash_usd` se envía aunque los pesos ya cubran todo, para que el cambio en dólares quede en el corte.
- El encabezado del cobro muestra el total (o «Por cobrar» si ya hay abonos); la fecha pasó junto al vendedor.
- Vista previa del ticket: los importes ya no se parten en Mac. La letra se ajusta al ancho del papel y se quitó un espacio de más por renglón.

## 2026-12-22 — Facturas en dólares al tipo de cambio del día del pago
- Petición: si pagan en pesos una factura en dólares, se usa el tipo de cambio del día del pago, no el de la factura.
- «Saldo» y «Paga hoy» de esas órdenes son los dólares que se deben al tipo de cambio de hoy, con los dólares debajo; «Total» y «Abonado» siguen al de la factura. Abajo se ve el tipo de cambio usado.
- El cobro manda ese tipo de cambio; si ya cambió, el servidor pide volver a abrir el cliente.

## 2026-12-22 — «Cobrar créditos» rediseñada desde cero
- Petición: la primera versión no se entendía, cambiaba de tamaño según las órdenes y no dejaba ver la orden ni el ticket.
- Ventana de tamaño fijo (1400 × 860 px como máximo) con dos pestañas: «Por cobrar» y «Cobros hechos».
- Izquierda: clientes con saldo. Derecha: límite de crédito, usado (con barra), disponible y vencido; tabla de órdenes con vencimiento, abonado, saldo, «Paga hoy» y «Quedaría».
- Cada orden tiene «Detalle» (productos, abonos, vendedor y «Abrir la orden completa», en `credit-order-detail.component.ts`) y «Ticket».
- Barra de cobro compacta abajo. Al cobrar imprime el recibo y pasa a «Cobros hechos» con ese pago.
- Con menos de 1000 px se ve la lista o el cliente, uno a la vez.

## 2026-12-22 — Cobrar créditos: un pago para varias órdenes
- Petición (minuta, punto 4): el cliente llega a pagar varias órdenes en un solo pago.
- Botón «Cobrar créditos» junto a «Folios», solo con el submódulo `pos_credit_payments` y corte abierto. Ventana `credit-payment-dialog`: busca por cliente, RFC o folio, marca órdenes, recibe pesos o dólares.
- `credit-payment.util.ts` reparte desde la más vieja; cada abono se puede cambiar a mano. En efectivo lo que sobra es cambio; en otra forma de pago no deja cobrar. Transferencia y cheque piden referencia.
- Al cobrar imprime un solo recibo (`PosShiftPrintService.preview`). «Últimos cobros» reimprime o vuelve a timbrar un complemento que falló.
- Los saldos van en pesos aunque la orden sea en dólares. Reintentar tras un corte de red no cobra dos veces (`request_id`).

## 2026-12-19 — Vista previa del ticket con columnas alineadas
- La regla global de tipografía (Geist con `!important`) pisaba la letra monoespaciada de la vista previa y los importes quedaban chuecos. Nueva clase global `.font-mono` excluida de esa regla; la usan las líneas del ticket en la vista previa y en el diálogo de cobro.
- `decodeTicketText` lee `¡ ¿ ñ Ñ` de la página PC850 del ticket.

## 2026-12-19 — Ticket: sin link escrito, importes que no se parten, botón Imprimir
- Autofactura: solo el QR con «Escanea el QR para facturar»; el link escrito se quitó (también de tickets guardados al imprimir o ver: `dropInvoiceUrlLines`).
- Impresión como imagen (QZ en Windows y PassPRNT): los renglones con importes van en columnas con su ancho en caracteres (`splitColumns`); el nombre se acomoda y el precio ya no queda en dos líneas aunque la PC use Courier New.
- Vista del ticket: el ícono del botón Imprimir ya no se encima con el texto.
- Por qué: en Maderería el ticket salía con importes partidos y el link de 3 renglones.

## 2026-12-18 — Caja ya no pide una segunda factura en ventas con anticipo
- Si la venta trae anticipo aplicado, la factura de mercancía (relación 07) ya se timbró al registrarla en Ventas. Antes, Caja prendía «Generar factura» y al cobrar abría el timbrado otra vez, con riesgo de duplicarla. Ahora oculta el switch, muestra «Factura ya timbrada al aplicar el anticipo» y el backend ignora `generate_invoice` si la orden tiene `advance_invoice_id`.
- La forma de pago del CFDI que abre Caja se toma de cómo se cobró: efectivo 01, cheque 02, transferencia 03, tarjeta 04 (o 28 si todo fue débito); en mixto, el monto mayor. Antes siempre salía 03.
- «Público en general» también se aplica cuando la razón social tiene prefijo de serie.
- El texto del anticipo en Ventas ahora dice que Caja lo timbra al cobrar (antes decía «al guardar»).

## 2026-12-18 — «Facturar como público en general» en Caja

- Con cliente registrado, debajo de «Generar factura» o «Timbrar anticipo» sale la casilla **Facturar como público en general**: la factura va a RFC XAXX010101000, régimen 616, uso S01, CP de la sucursal y **nombre del cliente**. No pide datos fiscales del cliente.
- Venta: marcarla prende «Generar factura» y el diálogo de timbrado arma el XML genérico (`invoice_as_public` / `invoice_as_public_name` en la orden, `publicReceptorName`). Anticipo: el cobro manda `invoice_as_public` y el backend usa `resolveAdvanceReceptor(..., { forcePublic })`. La factura de mercancía de la segunda visita hereda ese receptor.
- Solo en Caja; Cotizar no la tiene. Ya no hay botones Demo/Producción: el ambiente viene de Configuración (aviso de solo lectura).
- Por qué: así lo pide Crédito y Cobranza (caso «con el nombre del cliente pero RFC de público en general»), igual que su sistema anterior.

## 2026-12-18 — Cancelar desde la fila de caja
- Cada ticket pendiente (venta o anticipo) tiene botón «Cancelar» junto a «Ver detalle». Venta: se cancela y la existencia regresa. Anticipo: se cancela todo (`pos/sales/:id/cancel` o `quotations/:id/cancel-advance`).
- Un anticipo a cliente sin datos fiscales ya no se bloquea: el aviso dice que se timbra a público en general con el nombre de la persona.

## 2026-12-13 — Impresión en Android/iPad con Star PassPRNT
- En celular o tableta (Android, iPhone, iPad; `utils/passprnt.util.ts`) QZ Tray no existe: el ticket se imprime con la app Star PassPRNT y nunca se intenta conectar QZ. La impresora es fija («Star PassPRNT (Bluetooth)»), no hay que elegirla.
- El ticket ESC/POS se pasa a HTML de 576 px (`buildEscPosTicketHtml(..., { target: 'passprnt' })`) y se abre `starpassprnt://v1/print/nopreview?back=…&size=576&cut=partial&popup=disable&html=…`. Las copias van seguidas en un solo trabajo (máx. 3) separadas por una línea; sin cajón (el ticket no lo abre).
- Si Chrome bloquea abrir PassPRNT (sin toque reciente), a los 1.5 s sale un aviso con «Imprimir ticket». Al regresar, `App` lee `passprnt_code`: distinto de 0 muestra el error en español.
- El diálogo Impresoras y la guía muestran PassPRNT (Google Play / App Store); la factura PDF no se imprime desde celular o tableta.

## 2026-12-13 — Instalador de impresora para Mac
- `public/qz/Instalar-Impresora-Polux-Mac.zip` trae un `.command` (doble clic): instala QZ Tray 2.2.4 si falta (arm64 o Intel) y copia el certificado de Pólux a `/Applications/QZ Tray.app/Contents/Resources/override.crt` con la contraseña de la Mac; luego reinicia QZ.
- La ventana de impresoras y la guía de instalación ofrecen el instalador según el sistema (Windows `.bat`, Mac `.zip`). En Mac se abre con clic derecho → Abrir la primera vez.
- Si cambia el certificado, regenerar también el zip (lleva el certificado adentro).
- v2 (mismo día): cierra QZ por completo antes de copiar, comprueba que `override.crt` quedó igual al de Pólux y, si macOS bloquea la escritura, pide activar Terminal en Privacidad y seguridad → Gestión de apps.

## 2026-12-13 — Vendedor y cajero por organización
- El vendedor/cajero identificado con código se guardaba en la pestaña y sobrevivía al cerrar sesión o cambiar de organización; el POS mandaba un vendedor de otra organización («Vendedor no válido para venta POS»).
- Ahora se guarda con su organización (`PosStateService.bindOrganization`, llamado desde `AuthService` al iniciar, al cambiar token y al cerrar sesión) y se olvida si no coincide.

## 2026-12-13 — Impresoras Star TSP100 (imagen automática)

- Las Star TSP100 (TSP143IIIBI/U/LAN, controlador "Star TSP100 Cutter", futurePRNT) no entienden ESC/POS y el ticket salía en blanco. Ahora se detectan solas por nombre o por controlador (`qz.printers.details()`, en memoria) en `utils/printer-capabilities.util.ts`.
- En esas impresoras el ticket (y la prueba) se decodifica y se manda como HTML de 72 mm (`utils/escpos-ticket-html.util.ts`), con alineación, negritas, tamaños y QR; el controlador corta solo. Las demás siguen en ESC/POS igual que antes.
- En la lista de impresoras aparece la etiqueta «Star TSP100: se imprime como imagen automáticamente». Sin casilla manual.

## 2026-12-09 — Caja en monitor de mostrador (1024–1440px)

- Barra de arriba en una sola fila: se ocultan las etiquetas Sucursal/Cajero y el texto "Folios"; la sucursal se corta con "…". Antes, en 1024px exacto la regla compartida la partía en dos filas con alto fijo y se rompía.
- Panel de cobro más angosto (máx. 46rem) y ya no se mete bajo el menú lateral; menos relleno.

## 2026-12-08 — Mixto: el efectivo absorbe lo que se pasa y sale como cambio

Caso real (Ensenada): orden de $360.03, el cliente paga $350 con tarjeta y da $20 en efectivo. Al capturar la tarjeta en 350, la suma daba 370 y marcaba "Te pasaste". Ahora, si se captura tarjeta, transferencia o cheque y la suma se pasa del total, el exceso se descuenta de lo que **aplica** el efectivo. Lo **recibido** no cambia, así que la diferencia sale en "Cambio a entregar" (aplica 10.03, recibió 20, cambio 9.97). Si el exceso no cabe en el efectivo (ej. tarjeta 400), sigue bloqueando. Función: `absorbMixedExcessInCash` en `utils/pos-collect.util.ts`, llamada desde `applyMixedRemainderToLast`.

## 2026-12-07 — Error "sendData is not a function" y certificado en otra carpeta

- `PosReceiptPrintService`: QZ dice `isActive()` desde que el socket se está abriendo, pero no acepta llamadas hasta terminar el saludo. En PCs lentas, buscar impresoras en ese momento daba `_qz.websocket.connection.sendData is not a function`. Ahora todas las llamadas esperan la misma conexión en curso (`qzConnectPromise`).
- `Instalar-Impresora-Polux.bat` busca la carpeta real de QZ Tray: proceso abierto, registro, Program Files (x86) o AppData. Antes asumía `C:\Program Files\QZ Tray` y el `override.crt` no llegaba si estaba en otra parte.
- `/qz/certificado-polux.txt`: el certificado público, para copiarlo a mano como `override.crt`.

## 2026-12-07 — Pestaña "Cómo instalar" en Impresoras

El diálogo Impresoras ahora tiene dos pestañas: **Impresoras** y **Cómo instalar**. La segunda trae la guía completa: descargar el instalador (QZ Tray + certificado) o solo QZ Tray, qué marcar en el aviso de QZ (Remember + Allow) y qué hacer si Allow sale gris. La guía vive en `components/printer-install-guide` y es la misma que usa el menú lateral. Las URLs y la detección del sistema quedaron en `utils/qz-install.util.ts`. El enlace "Instalar QZ Tray y certificado" ahora lleva a esa pestaña.

## 2026-12-07 — Instalador de QZ y certificado dentro de Impresoras

Con el botón fijo, si QZ ya estaba instalado se abría directo el selector y ya no había dónde descargar el certificado (para cuando sale el aviso de permiso o Allow está gris). Ahora el diálogo Impresoras trae en Windows el enlace "Instalar QZ Tray y certificado" (`/qz/Instalar-Impresora-Polux.bat`), junto a "Escribir el nombre a mano", y otro igual cuando no conecta con QZ.

## 2026-12-07 — Botón fijo "Configurar impresora" en el menú

El chip del menú lateral cambiaba entre "Instalar impresora" (amarillo) y "Impresora lista" (verde). Revisaba QZ Tray solo una vez al cargar, así que muchas veces se quedaba en amarillo aunque sí estuviera instalado, y eso confundía. Ahora es un botón fijo y neutro, "Configurar impresora" (`core/components/sidebar`). Al darle clic revisa QZ en ese momento: si está, abre el selector de impresoras; si no, abre la guía para instalarlo.

## 2026-12-07 — Si falla la impresión, se abre Impresoras

Antes, si la PC ya tenía una impresora guardada, "Imprimir ticket" mandaba directo a esa impresora. Si QZ Tray estaba cerrado o la impresora cambió, solo aparecía un error abajo y no había forma de llegar al selector. Ahora `printTicketWithPrinterFallback` (`utils/ensure-ticket-printer.util.ts`) abre el selector de impresoras cuando la impresión falla; ahí dice qué revisar, y si guardan una impresora se reintenta una vez. Aplica a la vista previa del ticket, al cobro y al detalle de la orden de venta. No depende de permisos.

## 2026-12-04 — Filtros de Por cobrar en celular

- Abajo de 1024px los filtros ya no son una fila deslizable: tipo (Todos / Solo anticipos / Solo ventas) a lo ancho y abajo Vendedor a lo ancho + Actualizar (34px). El select de 16px se veía enorme y cortado.

## 2026-12-04 — Instalador de impresora con certificado de Pólux (Windows)

El certificado de Pólux es autofirmado: QZ lo muestra como "Untrusted website" y, con **Remember** marcado, solo deja Block. Ahora la ventana de impresora del menú descarga `public/qz/Instalar-Impresora-Polux.bat` (un solo archivo): pide permiso de administrador, instala QZ Tray 2.2.4 en silencio (`/S`) si falta, escribe el certificado público como `C:\Program Files\QZ Tray\override.crt` y reinicia QZ. Con QZ ya instalado muestra el aviso "¿Allow gris?" con el mismo botón. En Mac sigue la descarga de QZ. El `.bat` se genera con el certificado público (nunca la llave); si cambia el certificado hay que regenerarlo y volver a correrlo en cada PC. `.gitattributes` fuerza CRLF en `.bat`.

## 2026-12-04 — Ventana de impresoras rediseñada

La lista de impresoras medía 120px y había que elegir "asignar a ticket/factura" antes de tocar una. Ahora (640px, `POS_PRINTER_DIALOG_CONFIG`):
- Arriba, dos tarjetas con la impresora actual de **Ticket** y **Factura**, botón quitar e **Imprimir prueba** (ESC/POS corto en la térmica, hoja HTML en la de factura). Avisa si el nombre guardado ya no existe en esa PC.
- Busca impresoras sola al abrir. Lista alta (hasta 46vh) con buscador, botones **Ticket** / **Factura** por fila y etiquetas por nombre (`printer-kind.util.ts`): térmica primero, virtuales (PDF, XPS, OneNote, fax) atenuadas al final.
- Sin ticket elegido, propone la única térmica ("Sugerida"). `ensureTicketPrinter` también la usa sin abrir la ventana.
- Si QZ no responde, pasos de soporte en la misma lista. El nombre a mano queda como opción plegada.
- Teléfono: una columna y botones de 34px.

## 2026-12-04 — Ventana de impresoras centrada

El contenido de la ventana Impresoras tenía tope de 440px dentro de un panel de 480px y quedaba pegado a la izquierda. Ahora llena el panel.

## 2026-12-04 — Imprimir sin impresora elegida

Al imprimir un ticket en una PC sin impresora térmica guardada, antes salía "Configura la impresora térmica en POS Caja" y no llevaba a ningún lado. Ahora `ensureTicketPrinter` (utils) busca en QZ: si hay una sola impresora la usa y la guarda; si hay varias abre el selector de impresoras y al elegir imprime. Aplica en la ventana de cobro y en la vista previa del ticket.

## 2026-12-04 — Indicador de impresora para cajeros de terminal

El indicador de impresora (QZ Tray) del menú solo salía con el permiso de menú del POS. Los cajeros y vendedores que entran por su perfil de terminal (vende/cobra) no lo veían y no podían descargar QZ. Ahora también cuenta ese perfil, y se vuelve a revisar cuando termina de cargar.

## 2026-12-03 — Caja recuerda la venta abierta

La venta abierta en el panel de cobro se recuerda en la pestaña (`sessionStorage`, `pos.caja.selectedSale`). Al recargar o volver a POS Caja se abre otra vez si sigue pendiente; si ya se cobró o regresó, se olvida. Cerrar el panel también la olvida.

## 2026-12-03 — Instrucciones del permiso de QZ Tray

La ventana de la impresora (indicador del menú) muestra un dibujo del aviso de QZ con los dos pasos: ① marcar **Remember this decision**, ② clic en **Allow**. Antes de instalar aparece como "lo que verás"; al detectar QZ ("Ya lo instalé") la ventana pasa a "¡Listo!" con esas instrucciones. El indicador verde también la abre. Si el aviso dice "anonymous request" con Allow gris, la firma no está activa: recargar Pólux o avisar a soporte.

## 2026-12-03 — QZ Tray firmado

`environment.qzTray.signingEnabled = true` (producción y local). `PosReceiptPrintService` pide el certificado y la firma al backend (`/api/tenant/qz/*`); si fallan, sigue sin firma en lugar de romper la impresión. Con firma, QZ deja recordar "Allow" en cada computadora. Detalle: `src/api/qz/docs/UI_QZ_SIGNING.md` del backend.

## 2026-12-03 — Instalar la impresora desde Pólux y ojo en anticipos

- **Impresora de tickets (QZ Tray):** en el menú, arriba del tipo de cambio, un indicador para usuarios de POS en computadoras Windows/Mac: verde "Impresora lista" o ámbar "Instalar impresora". Al tocarlo abre una ventana con la descarga del instalador oficial de QZ Tray 2.2.4 (Windows .exe; Mac .pkg Intel o Apple) y 3 pasos. "Ya lo instalé" vuelve a revisar, y también revisa solo al regresar a la ventana. La revisión usa `PosReceiptPrintService.checkConnector()` (conecta sin imprimir, 6 s máximo). En iPad/celular no aparece (QZ no existe ahí).
- **Ojo en anticipos (COT):** las tarjetas, la tabla y el panel de cobro muestran el ojo también en anticipos; abre la cotización (`QuotationDetailDialogComponent`) en lugar de la orden.

## 2026-12-03 — Ver detalle desde el cobro

En el panel de cobro, junto a "Para envío", el botón **Detalle** (ojito) abre la orden completa (`SalesOrderDetailDialogComponent`) sin cerrar el cobro. No aparece en anticipos.

## 2026-12-02 — Caja móvil

Caja ya sirve en celular y tablet (<1024px), como el punto de venta. Escritorio (≥1024px) igual.

- **Barra verde**: una sola fila de 40px con scroll horizontal (sin barra visible): corte + terminal, sucursal, cajero, total, Folios, Actualizar, Impresora. Todo se alcanza con el dedo (34px+). Pantalla completa se oculta.
- **Un solo scroll**: la página entera; la barra queda fija arriba. Pestañas (Por cobrar · Cobradas · Cortes) en fila deslizable; indicadores del corte en cuadrícula (4, o 2 en <480px); Corte parcial y Cerrar corte en dos botones de 34px.
- **Por cobrar** y **Órdenes cobradas** en tarjeta única `.lp-card`: folio + cliente + estado (Venta / Anticipo / Llegó, o el método de pago) · monto MXN + fecha `Aug 3 26` · vendedor · tipo · empresa, con iconos de 34px (Regresar a ventas, Ver detalle, Envío, Ticket). La seleccionada va resaltada. Filtros a 34px; buscador y vendedor con texto de 16px.
- **Panel para cobrar**: hoja de alto completo que entra por la derecha (`--cobranza-drawer-dir`: 1 derecha, -1 izquierda; ancho `min(640px, 100%)`), fondo oscuro; se cierra con la X (34px), Esc o tocando afuera. Campos de 44px con texto de 16px y teclado numérico (`inputmode="decimal"`); formas de pago 3 por fila. **Cobrar** a todo el ancho (48px), fijo abajo con zona segura; Cancelar se quita (cierra la X). El detalle de una cobrada abre igual.
- **Cortes**: primero el resumen de caja, luego las órdenes. Secciones planas (línea #e5e7eb, radio 10, sin sombras, números tabulares).
- **Diálogos de caja** (Folios, código de caja, abrir/cerrar/parcial, cliente, impresora, cobro/impresión, vista previa, confirmaciones): pantalla completa en <640px, un solo scroll, pie abajo con zona segura, campos de 16px, botones de 34–44px. Mixin `src/app/features/pos/styles/_pos-dialog-sheet.scss`.
- Permisos, validaciones de montos y factura, reglas del corte, atajos de escritorio e impresión sin cambios.

## Tabs

Grid **3 columnas** de botones con icono + etiqueta. Nunca 4 o 5 en una sola fila.

Fila 1: Efectivo · Transferencia · Tarjeta  
Fila 2: Cheque · Mixto · Crédito (Crédito solo si el cliente lo tiene en esa razón social)

## Cambios

### 2026-11-26

En la barra de caja, **Cajero** abre el código. Puede ser de caja o de ventas. Lo que cobre esa persona sale a su nombre. Si todavía no hay código, caja lo pide al entrar y otra vez antes de cobrar, abonar o hacer un corte parcial.

### 2026-11-25

La cotización con anticipo aparece en por cobrar. Su carta es ámbar y dice Anticipo; la venta es índigo. Se cobra el anticipo de la cotización y el dinero entra al corte. La diferencia queda en la venta. Junto a Generar factura (y en el anticipo) se elige Demo o Producción; abre en Demo. Quien ve POS puede regresarlo a ventas.

En **Folios** de caja, la carta muestra la empresa y, debajo y más chica, la persona cuando son distintas. Sigue listando solo órdenes con saldo.

### 2026-11-24

En el cuadrito de **Corte abierto**, al pasar el cursor la terminal sale abajo como submenú. La barra no crece y no empuja el resto.

**Folios** en la barra (y Ctrl+Q) lista órdenes con saldo de la sucursal y la razón social de la sesión. **Abonar** registra el pago en la orden y el dinero en el corte abierto. Sin corte abierto no se registra. Los anticipos no entran.

En la barra de caja, el clic en el cuadrito de **Sucursal** abre el cambio. Ya no hace falta el texto Cambiar.

En el modal de imprimir, el campo de **Copias** queda corto (menos, número, más) y el ícono del botón Imprimir queda del tamaño del texto.

### 2026-11-23

En **Tarjeta** y en cada tarjeta de **Mixto** se elige Débito o Crédito. Pueden ser distintas. Si caja cambia el cliente antes de cobrar, ese cliente queda en la orden. Caja mantiene abierto un aviso en vivo: si Ventas regresa el folio que está cobrando, se suelta al momento y sale la ventana «{vendedor} regresó {folio} a POS Ventas». El latido de unos segundos queda de respaldo, con el mismo texto. **Ctrl+Q** (abonos) sigue pendiente; la **i** de la barra lo dice. F2 queda para el navegador.

### 2026-11-02

En **Cheque** (también dentro de mixto) hay dos botones: Pesos y Dólares. Un cheque es de una sola moneda. En dólares se usa el tipo de cambio del corte y se muestra a cuántos pesos equivale. El número, el nombre y el teléfono siguen igual.

En **Efectivo** hay tres botones: Pesos, Dólares y Ambas. Cada moneda tiene sus billetes y su monto. Si ocultas una, lo ya capturado sigue aplicado.

En **Mixto**, la tarjeta de efectivo pide pesos y dólares (aplica y recibió). Los dólares se suman al total con el tipo de cambio del cobro. El cambio sale en la moneda en que sobró.

### 2026-11-01

Al elegir el método de pago:

- **Transferencia** (también dentro de mixto): nombre o razón social. Con uno basta. No pide teléfono.
- **Tarjeta** y **cheque** (también dentro de mixto): nombre y teléfono de 10 dígitos. En varias tarjetas, el nombre y el teléfono van en la primera.
- Efectivo y crédito no piden esos datos.

Si el cliente ya tiene nombre, razón social o teléfono, se prellenan y se pueden cambiar. En público en general, si el ticket no trae nombre o teléfono, se copian de estos campos. Quedan en el desglose del cobro y en el ticket.

El crédito de la razón social es en pesos o en dólares (`credit_currency`). Si la orden está en la otra moneda, caja la convierte con el tipo de cambio de esa orden y lo compara con el disponible. La barra muestra la moneda del crédito.

### 2026-10-22

En anticipos (`kind: "advance"`) también sale **Mixto**. Crédito no. El desglose es el mismo que en una venta: efectivo, transferencia, tarjeta y/o cheque; mínimo dos. Solo el efectivo de ese mixto entra a caja.

**Regresar a ventas** también sale en el anticipo seleccionado. Misma confirmación y permiso `pos:ReturnToSales`. El folio COT se abre después en Folios de POS Ventas.

Badge **Anticipo** en la lista y en el folio. Debajo del cliente: RFC, razón social, CP y régimen. **Editar RFC** abre la pestaña fiscal. Si el RFC y el tipo de persona no cuadran, aviso con Corregir RFC / Regresar a ventas. El cobro ya no manda 612 sobre un RFC de persona moral.

## Mixto

El cajero elige formas con **botones** 2×2 (no checkboxes nativos). Mínimo dos.

Cada forma activa es **una tarjeta aparte**, numerada **Pago 1**, **Pago 2**. El resto que falta se completa con el botoncito **Completar resto** en el header de esa tarjeta.

Al escribir un monto, el último método marcado recibe la diferencia. Crédito no entra en mixto.

Inputs de monto (efectivo manual, mixto, TC, etc.): vacíos si el valor es 0. Nunca mostrar `0` para no obligar a borrar antes de teclear. Placeholder `0.00`.

En tarjeta, el campo opcional es **Número de voucher** (referencia del ticket de la terminal). No pedir últimos 4 dígitos.

## Ticket

Al cobrar (si está activo “Imprimir ticket al confirmar cobro”) se abre el modal de vista previa. Ahí eliges **Copias** (1–5) con un control corto (− número +) y pulsas Imprimir. Recuerda la última cantidad.

## Cliente

Default: **Público en General** (mostrador). No preseleccionar “Cliente registrado” cuando el cliente de la orden sea mostrador (flag, nombre “Público en General” o razón “VENTA DE MOSTRADOR”), aunque tenga ID en catálogo.
