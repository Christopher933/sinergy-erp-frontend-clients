# UI — Mesa de Control

Picking por almacén, posiciones de piso y armado. Solo OV MANUAL con checkbox **Necesita proceso de selección y armado**.

Ruta API: `/api/tenant/warehouse-control`  
Código módulo RBAC: `warehouse_control`  
Menú: **Mesa de Control** (`WarehouseControl` + `ViewMenu`).

POS no entra. OV sin checkbox siguen `Creada` → fulfill.

## 2026-12-28 — Crédito por autorizar
- La orden detenida se marca en la cola y no se puede iniciar hasta que Cobranza la autorice.

## 2026-12-23 — Cambios de Ventas y productos por pesar

- Si Ventas modifica una orden en armado, la tarjeta muestra «Ventas cambió la orden» con el detalle. Lo que no cambió sigue marcado como puesto.
- Pedido sin cantidad: «Por pesar» con campo para escribir cuánto salió. El total de la orden se recalcula al dar Listo.

## 2026-12-23 — Reposiciones
- La tarima de una reposición dice `OSV-…-R1` y solo trae lo que falta. Si no sale completa, se verifica con lo que hay y lo demás pasa a la siguiente reposición (no se crea otra orden).
- Interruptor «Entregar después lo que faltó» en Configuración → Proceso de Mesa de Control (apagado por defecto).

## 2026-12-11 — Almacén y verificador con estilo de app

- Celular/tablet: lista de tarimas como app (mosaico con la tarima, cliente, folio, avance y ›), título grande del almacén con el día arriba y pestañas «Por surtir / Surtidas».
- Tocar una tarima la abre en pantalla completa: barra arriba con cliente y folio, «‹ Anterior · 1 de N · Siguiente ›», barra de avance, productos en tarjetas y botón fijo «Listo · 1/3».
- El verificador usa el mismo estilo (tarjetas blancas con mosaico de tarima).
- Escritorio sin cambios.
- Almacén: cada tarima muestra solo el folio de la orden (arriba) y el cliente (abajo); ya no la unidad ni la ruta, que no le sirven al almacenista.

## 2026-12-11 — Verificador: cuánto falta o sobra · Subir a unidad solo Logística

- Verificación: «Falta» y «Sobra» piden **¿cuánto?** (en la unidad de la orden). Al almacén le llega como «Agrega 1 kg» o «Retira 1 kg». Se quitó «Cantidad distinta» (ya lo cubre el cuánto).
- El verificador ya no ve el filtro por unidad; lo ven el jefe de Mesa de Control (crea posiciones), Logística y admin.
- «Subir a la unidad» y «Otro viaje» solo los usa Logística (permiso de Envíos · editar) o admin. Mesa de Control ve el botón apagado y sí puede guardar en resguardo.
- Logística (permiso de Envíos) entra al tablero completo de Mesa de Control.

## 2026-12-11 — Vista del verificador (celular)

- Usuario sin almacén asignado y sin rol admin (rol «Verificador») ya no ve el tablero de escritorio: entra a **«Verificar tarimas»**. Cada tarima del día es una tarjeta con el estado de cada almacén (Pendiente, Surtiendo, Surtido, Con faltante); cuando todos terminaron sale **«Verificar tarima»**, que abre la verificación producto por producto. Orden: por verificar, en armado, verificadas.
- Los admin tienen el botón **«Verificar»** en la barra para cambiar a esta vista y regresar al tablero.
- El verificador ya no usa la sucursal guardada de otra sesión del mismo teléfono (en su prueba salía todo en cero por eso); toma la suya.

## 2026-12-11 — Almacén en celular y faltante desde el almacén

- Vista Almacén compacta para celular: encabezado de tarjeta de 34px con tarima, folio/envío y avance; una columna en pantallas chicas; cada producto en un renglón (nombre arriba, cantidad abajo) con el peso a la derecha sin encimarse. Se quitaron el texto de ayuda y el chip de almacén/razón social.
- Botón **«Falta»** por producto: sin cantidad = no hay; en piezas se puede escribir cuánto sí hay («Hay __ de 2 Pieza»). Cuenta como resuelto para «Listo» y se manda como surtido parcial.
- Celular: el título es solo el nombre del almacén (Frío / Seco) con la etiqueta «N por surtir», en una fila con el día (sin renglón aparte); el peso real es una cajita «[ 4.88 kg ]» que se pone verde al capturarlo.
- Pantalla completa: tocar el encabezado de la tarima (o su ícono ⤢) la abre sola sobre todo, con la lista con scroll y «Listo» grande abajo; respeta notch y barra de iOS/Android (`safe-area`). En Android también pide la pantalla completa del navegador; en iOS no existe, queda la vista fija. Se cierra con ✕ o al dar «Listo».
- Verificador: aviso **«El almacén reportó faltante»** arriba y etiqueta naranja en cada producto («Almacén: no hay» / «faltan X»). Sigue decidiendo el faltante a otra orden como antes.

## 2026-12-11 — Faltante: sin fecha de entrega

- Se quitó «Entrega de la otra orden» del diálogo de verificación: la fecha la pone Ventas (no se sabe cuándo llega el producto). La orden nueva nace «Fecha por definir» y Ventas recibe el aviso.

## 2026-12-11 — Faltante al verificar → otra orden

- Con el interruptor **«Faltantes en otra orden»** encendido (Configuración → Proceso de Mesa de Control), si al verificar la tarima un producto no salió completo, el diálogo muestra **«Faltante → otra orden»**: por producto, «Entregar lo que hay» o «Todo en la otra» (si no salió nada, siempre todo), y la **fecha de entrega** de la otra orden (mañana por defecto).
- Al verificar: la orden original queda con lo que sí sale (total recalculado) y se crea la orden nueva relacionada con lo que faltó. Si todo pasó a la otra, la original se cancela.
- Apagado (por defecto, p. ej. Madería) todo sigue igual.

## 2026-12-10 — Pesaje real y verificación de tarima

- **Pesaje:** en la vista del almacén, los productos en kilos ya no se palomean: se pesan y se escribe el peso real (pidió 5 kg, salió 4.88). "Listo" manda esos kilos; menos kilos no cuenta como faltante. Se acepta hasta 50% arriba de lo pedido.
- **Verificación:** "Marcar como armada" ahora es **Verificar**. Se abre un cuadro con todo lo de la tarima por almacén (frío/seco): pedido, surtido y diferencia de peso. Cada producto se marca Bien, Falta, Sobra o Cantidad distinta.
- Todo bien → **Verificada · lista para envío** (igual que antes al marcarla armada). Algo no coincide → **Regresar a Frío/Seco** con nota: ese almacén la vuelve a ver por surtir, con el aviso "Regresada por verificación" y los productos marcados.

## 2026-12-09 — Almacén (Frío / Seco): solo tarima → productos

- El almacén ve una tarjeta por tarima del día: la tarima en grande arriba, los productos con cantidad como checklist y un botón **Listo**. Folio y envío quedan chiquitos abajo.
- Solo aparece lo que Mesa ya mandó a una tarima (inicio de armado). Sin tarima no le toca al almacén.
- Tocar el primer producto inicia el surtido (ya no hay botón "Iniciar").
- Quitados los filtros Estado/Posición y el mapa de piso; se agregó el selector de día. Lo surtido queda abajo como chips verdes por tarima.
- Datos de prueba de Verdulería: las 54 órdenes de Mesa regresaron a "para armarse" (sin tarima, sin surtir, OV Reservada).

## 2026-12-09 — Vista del almacén (Frío / Seco) rediseñada

- Tarjeta de surtido: a la izquierda la **tarima destino** en grande (verde al terminar), luego cliente, folio, envío · camión y estado; productos como checklist de 38px; un botón principal (**Iniciar surtido** → **Listo · x/y**) y "Ver productos". Quitado el chip Frío/Seco (la vista ya es de un almacén).
- Lista más ancha (≥ 26rem, 1.25fr) y mapa compacto: las tarimas ya no se estiran a todo el alto (64px). Abajo de 1100px la lista va arriba y el mapa abajo.
- Mapa: la tarima libre ya no repite el código como nombre.
- Configurar › Almacenes muestra el **prefijo** de Configuración (FRIO, SECO), no el código interno.
- Tiempo real verificado en producción: `sapi.sinergydigital.mx/api/socket.io` responde y sube a WebSocket (101).

## 2026-12-09 — Cola compacta por envío y filtro por unidad

- **Órdenes en cola:** panel más ancho (680px) con header chico; filas compactas (lugar, cliente, total, folio, Frío/Seco, Iniciar + Tarima…) anidadas por envío: encabezado con envío · unidad · chofer y conteo; las sueltas van en "Sin envío".
- **Filtro Unidad** (barra y panel): Todas / cada camión de los envíos del día / Sin unidad. Filtra cola y armadas; en el mapa atenúa las tarimas de otras unidades.
- **Mapa:** la tarima ocupada dice a qué envío y camión va (`Envío Otay · BAJA/ CVT 178`).
- **Configurar › Almacenes:** aclara que son los almacenes de la sucursal (Configuración › Razón social) con liga para editarlos; el código se muestra como "Código F".

## 2026-12-04 — Proceso por envío (Verdulería)

Con los interruptores de **Configuración → Proceso de Mesa de Control**:
- **Órdenes en cola:** el botón es **Iniciar armado** (asigna tarima y manda el surtido a los almacenes frío/seco). Cada tarjeta muestra su envío planeado y se ordena por envío.
- **Armadas:** columna **Envío** y botón **Subir / Guardar** (`dispatch-dialog`): subir a la unidad del envío (pide unidad/chofer si faltan) o guardar en una posición de resguardo. "Otro viaje" abre el diálogo de siempre.
- Mapa: las posiciones de resguardo tienen borde punteado ámbar; "Resguardo" junto a la posición en la tabla.
- **Tiempo real:** `RealtimeService` (Socket.IO) recarga en silencio al recibir `control-desk:changed`, con respaldo cada 30 s.
- Frío/Seco sale del dato del almacén (`storage_kind`); si falta, del nombre.
- Arreglos: "Agregar a viaje" solo con la orden corroborada (Lista para envío); la pestaña Mesa de Control de la OV se refresca al agregarla a un viaje.

## Flujo

```
Crear OV + checkbox ON
        ↓
Job + 1 tarea por almacén
        ↓
Cada almacén surte (start → complete)
        ↓
Posición de piso
        ↓
Marcar armando → Corroborar
        ↓
Lista para entrega
```

Mientras el job está vivo la OV queda `En Selección`. Al corroborar: `Lista para entrega`. Los status de abajo son solo de Mesa de Control.

| Status job | UI | Tooltip |
|------------|----|---------|
| `released` | Por surtir | Liberada a los almacenes. Todavía nadie empezó a surtir. |
| `picking` | Picking | Al menos un almacén ya está surtiendo esta orden. |
| `waiting_assembly` | Esperando armado | Todos los almacenes cerraron. Lista para juntar en la posición. |
| `assembling` | Armando | Se está armando el pedido en el piso. |
| `assembled` | Armada | Armada. Falta corroborar para pasar a entrega. |

Vista default: `assigned_warehouses` vacío o Admin → tablero admin. Uno o más almacenes sin Admin → jefe (`view=warehouse`).

## Pantallas

- Tablero admin: cards `stats` (no sumar `jobs[]`), mapa `positions[]`, cola `queue[]`.
- Panel OV: `GET /:jobId`, agrupar `tasks[]`, `missing[]`, assign / assemble / corroborate.
- Vista jefe: `pick_tasks[]`, start / complete. Mapa solo lectura.
- Jefe: `scope_label` (chip Almacén Frío / Bodega Seca), combo con `billing_branches[]` (no el catálogo admin). Si hay una sucursal, el board manda `billing_branch_id` y pinta el mapa. `assigned_warehouses` también viene del login.
- Cliente: pintar `customer.name` / `customer_name` / `customer_display_name` (no solo `display_name`).
- Configurar: `WarehouseControl:Create` → `/warehouse-control/positions`.

Hay que correr la migración nueva en API antes de usar el módulo.

## Cambios

### 2026-10-09
Panel de la orden compacto y en bloques: folio arriba, datos en una fila de cuatro columnas, faltantes en una línea y tabla con producto, SKU y cantidades alineadas. Las celdas del mapa de piso quedan como estaban. Se quitó el subtítulo bajo el título de Mesa de Control.

Vista jefe: badges de estado (Pendientes, En curso, Surtidas, Faltante) y de posición filtran la lista. La card no lista productos; **Ver productos** abre un modal centrado para agregar cantidades y confirmar. La lista de surtido scrollea dentro de la pantalla.

Admin: pestaña **Avance** junto a Mesa. Totales de `stats` (en mesa, tareas pendientes, en curso, listos para armar, surtidas hoy, faltante, piso), embudo por etapa, carga por almacén y pedidos con almacenes que faltan.
## 2026-12-02 — Modales con el formato nuevo

- **Agregar a un viaje** (`add-to-shipping-dialog`) con el formato de "Crear cliente": parcial `styles/_wc-modal.scss` (panel `wcm-modal-panel` vía `addPanelClass`, aplica también cuando lo abre Órdenes de venta), header de 56px, lista de viajes en el cuerpo con scroll, footer fijo y pantalla completa en celular. Ancho 480px. Mismo API.

