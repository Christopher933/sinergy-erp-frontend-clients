# UI — Retorno de unidad (`pages/unit-returns/`, ruta `/logistics/returns`)

Revisión del regreso del camión: aprobar el resultado de cada orden y cerrar el envío. API: `src/api/unit-returns/docs/API_UNIT_RETURNS.md` (backend).

## 2026-12-09 — Pegada arriba como las demás vistas

- Tenía el padding del contenedor de Logística y se veía separada. Ahora el shell quita ese padding a toda vista con `.list-page` (`layout/logistics-shell.component.scss`).

## 2026-12-08 — Creación (LOG-02)

- Pestaña "Retorno de unidad" en Logística (permiso `UnitReturn:ViewMenu|Read`; aprobar y cerrar con `UnitReturn:Update`). Sigue `UI_LIST_PAGE_STANDARD.md`: header con pestañas, tira (En ruta · Entregas x/y · Por aprobar · Listos para cerrar · Cerrados hoy), filtros de 28/34px (sucursal, estado), chip, tabla desde 1280px y tarjetas abajo, un solo scroll.
- Cada fila abre `components/unit-return-dialog/`: por orden, el pre-reporte del chofer (resultado, motivo, nota, foto y firma), la tabla Pedido · Chofer · Entregado · Regresa bueno · Merma (se resalta si difiere de lo que dijo el chofer) y "Aprobar" / "Reabrir".
- La propuesta inicial viene del chofer; el motivo "mal estado" manda lo devuelto a Merma, los demás a inventario. Las cantidades siempre suman lo pedido.
- "Cerrar envío y liberar unidad" se habilita cuando todo está aprobado; muestra los avisos del cierre (líneas sin lote asignado).
- Lista y diálogo se refrescan con `shipping:delivery-changed`.
