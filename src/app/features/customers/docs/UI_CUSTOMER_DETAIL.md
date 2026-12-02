# UI — Ficha de cliente

## 2026-12-02 — Barra superior menos saturada

Misma altura. "Clientes /" se cambió por una flecha; el grupo pasa como etiqueta junto al estado; empresa, correo y RFC llevan ícono en lugar de separadores "·" y se recortan si son largos.

## 2026-12-01 — Rediseño y secciones por módulo

- Header compacto, tira de contratos/ventas, tarjetas planas sin sombra; Documentos y Direcciones lado a lado; Actividades en filas.
- Secciones según módulo: compras frecuentes solo con `sales_orders`; propiedades y contratos con `contracts`; Listas de precio con productos/órdenes/POS.
- Documentos se muestra con `CustomerDocument:Read` (antes con `customers:Read`, daba 403).
