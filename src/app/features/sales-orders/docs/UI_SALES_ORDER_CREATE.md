# UI — Alta de orden de venta y cotización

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
