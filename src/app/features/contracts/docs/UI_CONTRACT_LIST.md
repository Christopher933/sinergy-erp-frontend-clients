# UI — Listado de contratos: grupo de cliente y stats filtrados

## 2026-12-02 — Tipo de venta con tres nombres

`contractSaleBadge` (utils/contract-sale-type.ts) devuelve `kind` `cash` | `cash_installments` | `financing` con los nombres "Pago de contado", "Contado en parcialidades" y "Financiamiento" (ya no "Contado", "Financiado · E + F/F"). Se ve en la columna de la lista, el badge del detalle, la franja del detalle, las tarjetas de contratos del cliente y el tooltip de saldo (Monto en parcialidades). Regla: `cash` sin enganche en pagos / `cash` con enganche en pagos / `financed`.

## 2026-12-02 — Sin doble carga

Igual que Clientes: la búsqueda ya no recarga con su valor inicial vacío, la URL se compara con los valores por defecto aplicados (page, límite recordado, búsqueda vacía) y el límite inicial usa las filas que cupieron la última vez. Al completar la URL con page/limit no se marca como cargada, así la carga real ocurre una sola vez.

## 2026-12-02 — Tarjeta móvil unificada

Las tarjetas (<1280px) usan la forma global `.lp-card` de `_list-page.scss` (máx. 3 filas, borde fino, radio 10px, ~90px, 2 columnas desde 768px) para que todas las listas se vean iguales. Se borró el CSS propio de tarjetas. Filas: número + cliente · estado (`lp-status`); saldo + moneda · siguiente pago / "N vencidos" en rojo; lote · grupo · precio. Vencido = `lp-card--alert`. Scroll infinito y esqueleto sin cambios.

## 2026-12-02 — Responsive móvil

- Celular (≤720px): título y pestañas a la izquierda; Exportar y Crear contrato como íconos de 34px (`aria-label`, texto oculto para lectores). Antes el header se apilaba.
- Táctil (<1024px): botones del header a 34px.
- Tarjetas planas: borde `#e5e7eb`, radio 10px, sin sombra ni escala al tocar; vencido con borde rojo sutil a la izquierda; nombre 14px.
- Tarjetas reorganizadas (~88px, antes ~148px): número + cliente · estado (punto); saldo con moneda · siguiente pago (`MMM d yy`) o "N vencidos" en rojo; lote · grupo · precio en gris.
- "Limpiar filtros" solo como ícono (se quitó el texto "Limpiar todos" y el estilo local que lo mostraba).

## 2026-12-01 — Rediseño del listado

- Header con línea, tira de stats, filtros de 28px y chips de filtros activos.
- Columnas recuperadas: moneda por fila, grupo, saldo pendiente y conteo de vencidos.
- Columnas que se ocultan si no caben (grupo → inicio → precio) y su dato pasa a otra celda.

## Historial

- 2026-10-24: Filtros de celular en sheet desde abajo (botón **Filtros**). Cards + scroll infinito. Escritorio sigue con la tabla.
- 2026-10-24: En celular, lista en **cards** (nombre, lote, saldo, siguiente pago). Scroll infinito, no paginación Anterior/Siguiente. Escritorio sigue con la tabla.
- 2026-10-23: **Siguiente pago** muestra monto + fecha `dd/MM/yyyy` (enganche o contrato). La fecha larga tipo “15 de noviembre de 2026” ya no va.
- 2026-10-23: Badge **Enganche** / **Contrato** en cada fila. Siguiente pago con color distinto si es enganche (y **Último enganche** si es el último activo). Card **Vencidos**: total + desglose Contrato / Enganche. El Excel incluye Fase, Tipo Próximo Pago, Último Enganche y Vencidos Enganche.

Las 4 cards de **Contratos** se recalculan con los **mismos filtros** que la tabla (no con toda la organización ni con `data[]` paginado).

## Filtro Grupo de cliente

Dropdown junto a búsqueda. Catálogo:

```
GET /tenant/customers/groups
```

Permiso: `customers:Read`. Mismo catálogo que Clientes. No hardcodear ni usar el CRUD de Configuración (`/customer-groups`).

| UI | Query param |
|----|-------------|
| Todos los grupos | omitir `group_id` |
| Un grupo | `group_id` (UUID) |

En contratos el param es **`group_id`**. Incluye el contrato si el **cliente o el lote** está en ese grupo.

## Endpoints — mismos params

| Uso | Ruta | page/limit |
|-----|------|------------|
| Tabla | `GET /tenant/contracts` | sí |
| Cards | `GET /tenant/contracts/stats` | no |
| Excel | `GET /tenant/contracts/export/excel` | no |

Params opcionales: `group_id`, `search`, `status` (`activo` \| `completado` \| `cancelado` \| `suspendido`), `hasOverdue=true`, `customerId`, `propertyId`.

Al cambiar grupo, búsqueda, estatus o vencidos: **lista + stats en paralelo**. Paginar no vuelve a pedir stats.

## Cards

Leer `GET /tenant/contracts/stats`. Vacío / error: `0` / `$0.00`. Skeletons mientras carga. Error no tumba la tabla.

| Card | Valor | Sub |
|------|--------|-----|
| TOTAL | `total.value` | `total.count` contratos |
| COMPLETADOS | `completed.value` | `completed.count` |
| ACTIVOS | `pending.value` | Pagado `pending.paid` · Pendiente `pending.remaining` |
| VENCIDOS | `overdue.value` (contrato + enganche) | Contratos / Pagos del total. Aparte: Contrato `overdue.contract` · Enganche `overdue.down_payment` |

Montos con `stats.currency` / `data[].currency` (`USD` hoy). Cards: `USD $2,913,337.14`. Tabla: `$25,000.00` + badge USD. No `MX$`. Columna opcional de grupo: `customer.group?.name ?? '—'`.

Fila: `payment_phase` → badge Enganche / Contrato. `next_payment_kind` colorea la fecha (`down_payment` ámbar, `contract` teal). Si `next_payment_is_last_down_payment`, chip **Último enganche**. Saldo pendiente no cambia de color.
