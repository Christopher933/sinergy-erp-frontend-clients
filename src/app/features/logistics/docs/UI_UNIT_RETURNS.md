# UI — Retorno de unidad (`pages/unit-returns/`, ruta `/logistics/returns`)

Revisión del regreso del camión: aprobar el resultado de cada orden y cerrar el envío. API: `src/api/unit-returns/docs/API_UNIT_RETURNS.md` (backend).

## 2026-12-28 — Una sola sección con Caja
- Donde Caja recibe al chofer, esta revisión es el paso 1 de la misma ventana (`embedded`). Ver `UI_DRIVER_RETURNS.md`. En las demás empresas no cambia.

## 2026-12-28 — Falta Caja
- Si la empresa usa la recepción en Caja, al terminar la revisión avisa que falta Caja. El envío se cierra solo cuando Almacén y Caja terminan, en cualquier orden.

## 2026-12-23 — Ventana rehecha: la orden primero, luego sus productos
- Por qué: se mezclaba el resultado de la orden con la decisión de cada producto y la tabla no cabía.
- Órdenes a la izquierda y la orden abierta a la derecha; en celular, una pantalla a la vez y a pantalla completa. Sin tablas.
- Orden: Entregada, Parcial o No entregada. Entregada no pregunta nada más. En Parcial, cada producto es Completo, Una parte o Nada.
- `components/return-line-sheet/`: ventana chica con cuánto recibió, por qué no se entregó (merma pide cuánta) y «¿Se le lleva después?»: «Sí, en otra entrega» (se cobra igual) o «No, ya no lo quiere» (no se cobra). En No entregada se contesta una vez para toda la orden y se puede cambiar por producto.
- «¿Se le lleva después?» solo sale con «Entregar después lo que faltó» encendido (Configuración → Proceso de Mesa de Control). Lógica en `utils/return-lines.util.ts`.

## 2026-12-23 — Iniciar retorno
- Al abrir una unidad en ruta se ve lo que debe venir de regreso (bueno y merma) y las órdenes sin reporte. «Iniciar retorno» abre la revisión por orden; la lista la marca «Recibiendo».
- Cada producto muestra el motivo del chofer y de ahí sale si se propone como bueno o merma.

## 2026-12-09 — Pegada arriba como las demás vistas

- Tenía el padding del contenedor de Logística y se veía separada. Ahora el shell quita ese padding a toda vista con `.list-page` (`layout/logistics-shell.component.scss`).

## 2026-12-08 — Creación (LOG-02)

- Pestaña "Retorno de unidad" en Logística (permiso `UnitReturn:ViewMenu|Read`; aprobar y cerrar con `UnitReturn:Update`). Sigue `UI_LIST_PAGE_STANDARD.md`: header con pestañas, tira (En ruta · Entregas x/y · Por aprobar · Listos para cerrar · Cerrados hoy), filtros de 28/34px (sucursal, estado), chip, tabla desde 1280px y tarjetas abajo, un solo scroll.
- Cada fila abre `components/unit-return-dialog/`: por orden, el pre-reporte del chofer (resultado, motivo, nota, foto y firma), la tabla Pedido · Chofer · Entregado · Regresa bueno · Merma (se resalta si difiere de lo que dijo el chofer) y "Aprobar" / "Reabrir".
- La propuesta inicial viene del chofer; el motivo "mal estado" manda lo devuelto a Merma, los demás a inventario. Las cantidades siempre suman lo pedido.
- "Cerrar envío y liberar unidad" se habilita cuando todo está aprobado; muestra los avisos del cierre (líneas sin lote asignado).
- Lista y diálogo se refrescan con `shipping:delivery-changed`.
