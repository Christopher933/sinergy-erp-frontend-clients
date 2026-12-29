# UI — Cobranza y pagos

Página `pages/accounting-page` con pestañas: Caja del día, Ventas cobradas, Cuentas por pagar, Cuentas por cobrar, Rep. Vent. Cost. Prom y Factura público en general. Estándar de vistas: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`. API: `src/api/accounting/docs/UI_ACCOUNTING.md` del backend.

## 2026-12-28 — Folio RE en Facturar remisiones
- El renglón muestra el folio RE y debajo la orden. Solo salen las que tienen RE; las órdenes que no han salido se cuentan en una línea al final (`not_out`). El diálogo de facturar también usa el RE.

## 2026-12-28 — Remisiones aparte y estados de cuenta programados
- Por qué: Cobranza no cobra remisiones, solo facturas; y pidió programar envíos.
- **Aplicar pagos**: solo facturas con saldo, con su folio CN o CR y filtro por serie. El importe total se reparte solo, primero lo que vence antes. Solo las PPD llevan complemento.
- **Facturar remisiones** (`components/remission-billing`, `?tab=remissions`): remisiones sin factura de todos los clientes. «Toca facturar» junta a quienes ya les toca según su fecha; el folio abre la orden para corregirla antes.
- La pestaña Autorizar crédito se quitó: no es parte del proceso.
- **Cuentas por cobrar › Por enviar** (`?cobranza=envios`): a quién le toca estado de cuenta. PDF, enviar por correo (pide confirmar) o «Ya se envió».
- `components/customer-schedule`: renglón para programar; sale en el estado de cuenta, en el perfil del cliente (Crédito) y en Facturar remisiones.

## 2026-12-28 — Aplicar pagos: importe y cuenta de depósito
- «Importe recibido» se llena con el total de lo marcado y se puede corregir: al cambiarlo se reparte entre lo marcado. Vacío, vuelve a la suma.
- «Cuenta donde cayó» pasa a **Cuenta de depósito**.
- Una cuenta nueva entra en la razón social que cobra. Antes se guardaba en la primera de la lista y no aparecía. Si la cuenta está en otra razón social, se avisa y «Cambiar» la pasa.
- Desde Cuentas por cobrar, con varias razones sociales hay que elegir la dueña de la cuenta.

## 2026-12-28 — Descargar Excel con los nombres de siempre
- Primero salen los dos reportes que cobranza ya usaba: «Antigüedad de saldos y pronóstico de cobranza» (un renglón por cliente) y «Reporte estado de cuenta».
- Abajo, en «Otras formas de verlo»: por razón social y con documentos.
- El formato de los Excel está en `UI_RECEIVABLES.md` del backend.

## 2026-12-28 — Complementos (CEP)
- Pestaña nueva (`components/payment-complements`, `?tab=complements`) con todos los complementos de pago, de cobranza, caja o la orden. Antes había que buscarlos orden por orden.
- Periodo de emisión: hoy, semana, mes, mes pasado o rango. Búsqueda por cliente, RFC, folio, UUID o factura que cubre.
- **Descargar**: todo en ZIP (PDF, XML y relación en Excel), solo PDF, solo XML o solo la relación. Baja lo marcado o, si no hay nada marcado, todo lo filtrado.
- Los cancelados salen tachados, no suman y van en su carpeta del ZIP.
- Pide el permiso `electronic_invoices:Read`. Sale en todas las organizaciones.
- Aplicar pagos: enlace «Agregar» junto a «Cuenta donde cayó» que abre Cuentas de depósito.

## 2026-12-28 — Aplicar pagos (antes Remisiones)
- La pestaña «Remisiones» salía vacía si nadie marcaba clientes. Ahora es **Aplicar pagos** (`components/payment-application`, `?tab=apply-payments&cliente=`); el enlace viejo sigue sirviendo.
- Izquierda: razones sociales que deben, juntas por RFC aunque tengan muchos clientes. Derecha: sus facturas y remisiones de todas las sucursales.
- Remisión es toda venta sin factura; ya no hay que marcar al cliente. Las pagadas siguen saliendo (mes actual y anterior) hasta facturarlas.
- **Repartir** aplica el importe recibido primero a lo que vence antes; cada renglón se puede cambiar. No deja aplicar si sobra o falta.
- Las ventas de una misma factura son un renglón. **Facturar remisiones** las junta en una factura, aunque sean de varias sucursales del mismo RFC.
- Si hay facturas PPD se timbra un solo complemento, que se abre ahí mismo o en Pagos recibidos.
- Se activa con la regla `remissions` («Aplicar pagos y remisiones»).

## 2026-12-28 — Rep. Vent. Cost. Prom solo en Maderería
- La pestaña se hizo para esa organización; en las demás ya no aparece y su enlace abre Caja del día.

## 2026-12-28 — Cuentas por cobrar: agente y perfil del cliente
- El agente se ve como texto; sin agente, un ícono con texto pequeño. El selector sale solo al darle clic.
- El clic en el nombre del cliente pregunta si ir a su perfil. El resto de la fila abre el estado de cuenta.

## 2026-12-28 — Cuentas por cobrar: proceso de cobranza
- «Cuentas por cobrar» y «Flujo de deuda» son ahora una sola pestaña (`components/receivables`). El enlace viejo `flujo-deuda` lleva ahí. API: `UI_RECEIVABLES.md` del backend.
- **Antigüedad de saldos**: vencido y por vencer en tramos de 7, 15 o 30 días, a una fecha de corte (Hoy, Ayer, Cierre del mes pasado u otra). Filtros por agente, crédito/contado y vencido/por vencer. El agente se asigna en la misma fila.
- El clic en un cliente abre su **estado de cuenta** (`?cliente=`), no las órdenes. Junta todas sus sucursales; se puede ver una sola. Baja en PDF y Excel.
- Ahí se marcan las ventas, abajo se ve la suma y **Registrar pago** muestra cómo baja cada saldo antes de guardar.
- **Pagos recibidos**: por Hoy, Ayer, Semana, Mes o Rango (`?cobranza=pagos`).
- **Configurar**: cuentas de depósito y lista de agentes en Excel. Pide `accounting:ManageReceivables`.

## 2026-12-23 — Pestaña Remisiones

- Visible con la regla `remissions`. Clientes marcados «Trabaja con remisión», sus órdenes y el saldo de cada una.
- **Facturar juntas**: una sola factura con todos los productos. «Se paga ahora» registra el pago completo (PUE); «Se paga después» la deja a crédito (PPD).
- **Registrar pago**: total o abono; cubre de la más vieja a la más nueva. Si la factura es a crédito timbra el complemento.

## 2026-12-23 — Se llama Cobranza y pagos
- Antes «Caja y cuentas». Pólizas y estado de resultados viven en Contabilidad (`features/general-ledger`), así que el nombre ahora dice lo que hace esta página.

## 2026-12-12 — Caja del día: hora de cobro
- «Órdenes que entraron» mostraba la hora de captura en POS Ventas y «Movimientos de caja» la del cobro, por eso no cuadraban (ej. venta 3:45, cobro 4:40 al abrir el corte).
- Ahora la columna es «Hora cobro» (igual que movimientos) y, si la venta se capturó en otro minuto, abajo dice «venta 3:45 p.m.». El backend manda `collected_at` en `entered_orders`.

## 2026-12-12 — Caja del día: montos centrados
- En «Órdenes que entraron», Total, Anticipo y Pendiente van centrados (encabezado y valor). Antes el encabezado quedaba a la izquierda y el monto a la derecha.

## 2026-12-12 — Caja del día: se puede bajar a Movimientos de caja
- La tabla «Órdenes que entraron» ajustaba su alto a lo que quedaba de pantalla; al bajar crecía sin fin y no se llegaba a «Movimientos de caja». Ahora tiene alto fijo (máx. 480px / 60vh) con su propio scroll.

## 2026-12-12 — Cuentas por pagar: periodo Año
- El selector de periodo tiene **Año** además de Mes y Rango (el default sigue en Mes). Año = rango del 1 de enero al 31 de diciembre del año en curso. `report-period-selector` muestra Año en modo `monthAndRange` solo si recibe `includeYear`.

## 2026-12-12 — Factura público en general, ticket en cada orden y paginador
- Factura público en general:
  - Casillas de 16px con el color de la app (antes rojas) y la fila marcada resaltada.
  - Junto al folio: ojo (ticket) y PDF de la orden. El folio abre el detalle.
  - Paginación local de 25 por página. Se quitó el alto fijo para que la tabla llegue hasta abajo (un solo scroll).
- Ojo de ticket (`core/components/order-ticket-button`) junto al folio en Flujo de deuda y en Ventas por terminal.
- `app-pagination` (lo usa Flujo de deuda, entre otras): compacto a 28px y en español («1–22 de 22 · Por página · ‹ 1 / 1 ›»).

## 2026-12-12 — Cuentas por cobrar y por pagar: columnas derechas
- Los encabezados de montos y TC quedaban a la izquierda y los valores a la derecha, así que la tabla se veía chueca. El wrapper fija `text-align: left`; se fuerza a la derecha con `!important`.
- Se quitó el subrayado punteado (tooltip vacío) de Por cobrar MXN / USD, TC y de las columnas de Cuentas por pagar.

## 2026-12-12 — Caja del día: corte más claro
- Cada corte muestra la cuenta (entró − salidas − parciales = debe haber), los movimientos con su saldo, los parciales si hay y, al final, los abonos a crédito, que van aparte y no suman al corte. Detalle en `features/pos/docs/UI_POS_CASH_DIALOGS.md`.

## 2026-12-11 — Caja del día: movimientos de caja
- Debajo de «Órdenes que entraron», sección **Movimientos de caja**: un bloque plegable por corte del periodo con el resumen (fondo aparte, saldo sin fondo, contado y diferencia), parciales con sus órdenes, salidas de dinero, abonos y todos los movimientos en orden de hora (pesos, dólares y total en pesos). Usa `app-shift-ledger` con `GET accounting/pos-daily-shifts/:id`.

## 2026-12-11 — Punto de venta: manuales según razón social

- La primera pestaña ya no muestra órdenes manuales de una razón social con «Órdenes manuales a caja» apagado (Configuración → Órdenes de venta), salvo que ya tengan cobro en caja.

## 2026-12-03 — Rediseño con la estructura base

A petición ("los stats sí, pero más chicos"):

- **Página:** `app-page-header` con las secciones como pestañas del header (la explicación de cada una en el tooltip). Filtros sin etiqueta de 28px (34px en táctil): búsqueda, razón social o sucursal, periodo y Actualizar. El resumen del día de caja pasa a `app-stat-strip`.
- **Pestañas:** los números grandes con barras pasan a `app-stat-strip` compacto; el selector de moneda y botones a 28/34px; los textos largos de ayuda quedan en tooltip. Tabla a partir de 1280px y tarjetas `.lp-card` con paginador abajo. Fechas `MMM d yy`.
  - Cuentas por cobrar y por pagar: tira con saldos MXN/USD, total en pesos y TC; tabla con montos a la derecha y número de órdenes debajo.
  - Caja del día: una tira con cobrado, público en general, facturadas, cortes y corte abierto (cada celda abre su diálogo). Ventas cobradas: la tira por forma de pago también filtra; filtros activos como chips.
  - Flujo de deuda, costo promedio y factura global: misma estructura; leyendas e información en el botón "i" o tooltip.
- Solo presentación: servicios, exportaciones, diálogos y filtros siguen igual.
