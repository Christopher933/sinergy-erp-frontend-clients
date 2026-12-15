# UI — Ficha de usuario (modal crear / editar)

## 2026-12-14 — Pestañas por submódulo y datos al editar desde el expediente

- POS, Gerente, Sucursales asignadas y "Es chofer" dependen de submódulos de Usuarios (`user_pos`, `user_manager`, `user_branches`, `user_driver`; `core/config/submodules.ts`, `auth.hasFeature`). Apagados en inmobiliarias (Divino, Inmobiliaria Demo) para que no vean opciones que no usan; se prenden en Synergy ERP Admin. "Es chofer" sigue visible si el usuario ya es chofer.
- Editar desde el expediente de empleado abría el modal solo con `{ id }` y nombre, correo y teléfono salían vacíos. Ahora, al cargar el usuario, `applyBaseFields` llena los campos que no se han tocado.

Ubicación: `src/app/features/rbac-tenant-ui/components/user-detail-modal/`.
Se abre desde Usuarios (crear y editar), la ficha de empleado, Logística (choferes) y Transferencias.
El diálogo de confirmación del módulo (`components/confirm-dialog/`) sigue el mismo lenguaje.

## 2026-12-02 — Rediseño responsive del modal y del diálogo de confirmación

**Por qué:** el modal se veía desordenado y no se adaptaba bien a celular ni iPad.

**Qué cambió (sin tocar validaciones, permisos ni llamadas al API):**

- Panel `min(880px, 96vw)`, radio 14px, sombra suave; **pantalla completa en celular (<640px)** con header y footer fijos y scroll solo en el cuerpo. La clase del panel (`ud-dialog-panel`) la agrega el propio componente, así que todos los lugares que lo abren lo heredan.
- Header de 56px: iniciales (o foto del empleado), nombre, estatus con punto (Activo / Inactivo) y correo. Al crear: "Nuevo usuario".
- Tabs subrayadas propias (`.ud-tabs`, 0.8rem) con scroll horizontal en celular; ya no usa `app-tab`. La pestaña activa vive en un signal.
- Secciones con título en mayúsculas 0.68rem. Campos con etiqueta arriba, 34px, radio 8px, foco índigo; 2 columnas desde 640px y 1 en celular (16px de letra en celular). Se gana la regla global de `select` con `:not(#ud-none)` + `!important`.
- Opciones sí/no (chofer, CRM, POS, empleado, gerente) como filas compactas con switch.
- Tipo de terminal POS como opciones compactas en rejilla.
- Cálculo de nómina/vacaciones como rejilla de solo lectura 4 → 2 columnas.
- Sucursales y almacenes como lista compacta con casillas, contador "n de m" y **búsqueda** cuando hay más de 8. "Principal" como píldora en la fila.
- Personas a cargo (Gerente) como lista compacta con "Quitar".
- Contraseñas (crear y Seguridad) lado a lado, con mostrar/ocultar dentro del campo.
- Footer fijo: Cancelar + acción principal (34px), a todo el ancho en celular.
- Diálogo de confirmación: header 56px con cerrar, cuerpo 16/20px, botones de 34px (rojo si es peligroso), máx. `min(560px, 96vw)`, radio 14px. En celular no ocupa toda la pantalla (solo es un aviso) y sus botones van a todo el ancho.
