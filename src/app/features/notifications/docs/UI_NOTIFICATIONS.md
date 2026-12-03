# UI — Notificaciones (Configuración › Comunicación)

## 2026-12-02 — Módulo inicial: recordatorios de pago vencido

Nueva vista `/settings/notifications` (fila "Notificaciones" en Configuración › Comunicación, visible con `notifications:ViewMenu`/`Read` del módulo habilitado). API: `src/api/notifications/docs/API_NOTIFICATIONS.md` (backend).

Por qué un feature propio (`src/app/features/notifications/`): lo usan Configuración y el detalle de contratos; así modelos, servicio y diálogos no dependen de `settings` ni de `contracts`. La ruta se registra en `rbac-tenant-ui.routes.ts` como las demás de Configuración.

- **Página** (`pages/notifications-settings`): estructura base (header con regreso a Configuración, pestañas Reglas / Historial, "Nueva notificación"), stats (reglas, activas, último envío programado), tabla ≥1280px y `.lp-card` abajo. Cada regla: nombre, canales como etiquetas, horario ("2 veces al día · 10:00 y 17:00"), interruptor Activa/Inactiva, último envío y acciones (Enviar ahora a todos los vencidos, Editar, Eliminar). "Enviar ahora" primero consulta la vista previa y confirma con `ConfirmDialogComponent` cuántos clientes/contratos lo recibirán y el total.
- **Historial**: tabla paginada (fecha, cliente · contrato · monto, canal, estado con error, origen, destino), filtros de estado y canal de 28px.
- **Editor** (`components/notification-rule-dialog`, `_settings-modal.scss`, 980px): tipo (solo "Recordatorio de pago"), nombre, descripción, canales en chips (WhatsApp, Correo, SMS deshabilitado "Próximamente"), aplica a (pagos y enganche / solo pagos / solo enganche), días mínimos de atraso, repetir cada N días, veces al día (1 o 2) con horarios recomendados editables, mensaje prellenado con el sugerido y sus variables, "Activa". A la derecha la vista previa (imagen y texto de ejemplo) y "Hoy le llegaría a N clientes · $total" — solo consulta.
- Permisos: crear (`Create`), editar/activar (`Update`), eliminar (`Delete`), enviar (`Send`). Estado de plantilla con signals (sin zone.js).

## 2026-12-02 — Recordatorio desde el contrato

`components/send-payment-reminder-dialog`: diálogo compacto (estilo `_contract-dialog.scss`) que abren Pagos y Enganche en pagos en las cuotas vencidas. Muestra cliente, cuotas vencidas y total a pagar hoy; canales WhatsApp (deshabilitado si no está conectado) y Correo, teléfono y correo prellenados del cliente y mensaje editable. "Enviar recordatorio" → `POST /payment-reminders/contracts/:id/send` → aviso por canal. Detalle en `features/contracts/docs/UI_CONTRACT_DETAIL.md`.
