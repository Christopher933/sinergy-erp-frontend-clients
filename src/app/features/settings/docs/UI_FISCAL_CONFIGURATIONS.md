# UI — Razones sociales y sucursales

Ruta `/settings/fiscal-configurations` (`?tab=finkok` abre la integración Finkok).
Componentes: `components/fiscal-configuration-list`, `fiscal-configuration-modal`, `branch-modal`,
`warehouse-detail-modal`, `finkok-integration-panel`. Estilos compartidos de los tres modales:
`styles/_fiscal-dialog.scss`.

## 2026-12-18 — Registrar en Finkok también sube el CSD

Con un RFC que ya existe en Finkok, **Registrar** ahora vincula y además le sube el CSD guardado (backend `registration.edit`). Antes solo vinculaba y el timbrado podía fallar con 720. Cambió el `title` del botón; usarlo también al renovar el certificado.

## 2026-12-08 — Pestaña Impuestos ahora se llama Configuraciones

- Ya no solo tiene impuestos: también transferencias entre razones sociales y la razón social predeterminada.

## 2026-12-08 — Razón social predeterminada

- Casilla "Razón social predeterminada" en la pestaña Configuraciones (`fiscal_configurations.is_default`, solo una por organización). Inventario la preselecciona si el empleado no tiene sucursales asignadas de otra razón social.

## 2026-12-02 — Rediseño y responsive

- **Lista** con la estructura base (`UI_LIST_PAGE_STANDARD.md`): header "Razones sociales" con tabs (Razones sociales / Integración Finkok) y "Nueva razón social"; stats con lo ya cargado (razones/activas, sucursales/almacenes, sin sello digital, timbrado pendiente; las dos últimas filtran); búsqueda (razón social, RFC, sucursal, ciudad) y filtro de estado sobre lo cargado, chips y botón de limpiar. Tabla densa ≥1280px (régimen y marcas de menú bajo el nombre, RFC, serie, sucursales/almacenes, sello digital, timbrado, vigencia, estado) y tarjetas `.lp-card` abajo (nombre · RFC · estado / sucursales · estado del CSD en rojo si falta / ciudad · serie · Finkok). El modelo no trae vencimiento del certificado, por eso se muestra el estado del CSD.
- **Modales** (razón social, sucursal, almacén) con la spec de modales: panel 14px, header 56px con cierre de 32px, tabs subrayadas, campos de 34px (16px en celular), 2 columnas (1 en celular), footer fijo Cancelar/Guardar con safe-area y pantalla completa abajo de 640px. El panel recibe `fd-dialog-panel` desde el propio modal (aplica también cuando se abre desde otras vistas).
- Razón social: tabs Datos fiscales · Sello y timbrado (nuevo: CSD + Finkok, antes iban en Configuración) · Impuestos · Cotizaciones · Público en general · Sucursales · Logo y color. `.cer`/`.key` y logo como zonas para soltar o elegir archivo con nombre y estado. Punto rojo en la pestaña con errores. Sucursales y almacenes como lista de filas (sin tabla con scroll horizontal).
- Sin cambios de comportamiento: mismas llamadas, validaciones (RFC, prefijo, CP, vigencia), permisos y flujos de Finkok. Estado de plantilla en signals (`activeTab`, `branches`, `warehouses`, `mapActive`). Por qué: la vista no seguía el estándar y en celular no se podía usar.
