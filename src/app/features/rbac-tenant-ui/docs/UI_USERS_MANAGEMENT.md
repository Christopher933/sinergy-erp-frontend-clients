# UI — Gestión de usuarios

Lista a la izquierda y detalle a la derecha en escritorio. En celular no se parten en dos columnas.

## 2026-12-03 — Header estándar

El header pasa a `app-page-header` como las vistas nuevas: flecha a Configuración (`.set-back`), título "Usuarios" con subtítulo y botón compacto "Nuevo usuario" (`.lp-btn--primary`). Se quitó el título "Usuarios" repetido arriba de la lista.

Ajuste: la vista lleva `.list-page` (pegada a los bordes como Clientes, sin margen alrededor del header) y los filtros de la lista usan `lp-search` / `lp-field` (28px, 34px en táctil). La búsqueda dice "Buscar por nombre o email" (ya buscaba por nombre).

## 2026-12-02 — Modales con el formato nuevo

- Crear rol (capa propia, 480px), crear usuario y editar usuario usan el partial `settings/styles/_settings-modal.scss`: header 56px con cierre de 32px, campos 34px (40px/16px en celular), 2 columnas (1 en celular), footer fijo con spinner, pantalla completa abajo de 640px. Estado de plantilla en signals. Por qué: igual que el modal "Crear cliente". Crear/editar usuario hoy no tienen quien los abra.

## 2026-12-02 — Tarjeta móvil unificada

- Lista de usuarios con `.lp-card` (seleccionado con `--active`): nombre + estado; correo + tipo de POS; código · sucursal. Sin avatar de iniciales. Una columna cuando la lista va al lado del detalle.

## Dónde

`users-management` + `user-details`. Ruta `/settings/users`.

## Escritorio

Sin cambio: dos columnas, lista 1/3 y detalle el resto.

## Celular

Lista a pantalla completa. Al tocar un usuario se abre el detalle a pantalla completa, con **Usuarios** para volver.

El modal crear/editar respeta el ancho de la pantalla (`max-width: calc(100vw - 1rem)`).

## Cambios

### 2026-11-27

En el detalle, cada rol muestra cuántos módulos cubre y la lista de esos módulos (se puede ocultar). Salen de `modules` en `GET /tenant/users/:id/roles`. Si esa respuesta aún no trae `modules`, se arman con `GET /tenant/roles/:roleId/permissions/available` (solo módulos con algún permiso asignado). Si la sesión puede editar roles (`role:Update` o `role:ViewMenu`), **Editar rol** abre `/settings/roles?role=<id>` con ese rol seleccionado.

La búsqueda de usuarios queda en `?search=`. Al refrescar, el texto sigue en el campo y el listado vuelve a pedir ese filtro.

### 2026-10-24

Vista responsive en celular. Escritorio igual.
