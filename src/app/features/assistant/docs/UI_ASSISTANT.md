# UI — Asistente IA

## 2026-12-17 — Micrófono y envío por WhatsApp

- Botón de micrófono junto al clip: dicta en español (Chrome/Edge) y el texto queda en la caja para corregirlo antes de enviar.
- «Manda esta promo a …»: el asistente busca los clientes y muestra una tarjeta con sus teléfonos, o «Otro número». Ahí eliges o capturas el número; si es nuevo para el cliente, se ofrece «Guardar este número en el cliente». También editas el mensaje y cambias o quitas la foto o PDF.
- «Enviar por WhatsApp» lo manda a la cola de envío de la empresa (necesita WhatsApp conectado y permiso de WhatsApp; guardar el número pide permiso de editar clientes).

## 2026-12-17 — Subir foto a productos desde el chat

- Adjuntas una foto y pides «súbela a estos productos»: el asistente busca los productos y muestra una lista con la foto actual de cada uno (o «sin foto»), ya marcados los que coinciden exacto.
- Marcas/desmarcas, «Marcar todos», y «Subir foto a N productos». Cada renglón dice Subiendo…/Subida/Falló; los que fallan se pueden reintentar.
- Se sube con el mismo endpoint de la ficha del producto (`POST /tenant/products/:id/photo`), así que pide permiso de editar productos. La foto queda en miniatura en el mensaje.

## 2026-12-17 — Formato y solo administradores

- Las respuestas muestran negritas, listas y párrafos (`utils/chat-markdown.util.ts`: escapa todo el texto y solo agrega esas etiquetas). Antes salían los `**` tal cual.
- Menú y página solo para administradores: rol Admin o cualquier rol marcado como administrador, como «Direccion» (`auth.hasAnyAdminRole()`, con `roles[].isAdmin` del JWT). El backend también lo revisa.

## 2026-12-17 — Creación

- Página `/assistant` (menú Comercial › **Asistente IA**). Solo sale con el submódulo `ai_assistant` (`SUBMODULES.aiAssistant`), hoy prendido para Maderería Zona Norte y Vexia.
- Chat: texto, fotos (se reducen antes de subir) y PDF. El historial vive en la pantalla y se manda como texto en cada mensaje; «Nueva conversación» lo borra.
- La IA usa la llave de Configuración › Inteligencia artificial de la empresa. Sin llave, responde con el aviso de configurarla.
- Qué puede hacer (según los permisos del usuario): resumen de ventas por fechas, buscar órdenes, detalle de una orden por folio, buscar clientes y productos, listar choferes.
- Altas: nunca se guardan solas. **Chofer**: la IA lee la licencia, dice qué falta y deja una tarjeta; el usuario pone la contraseña y confirma (usa `POST tenant/shippings/drivers`). **Orden de venta**: botón que abre «Crear orden con IA» con el pedido escrito (`?prompt=`).
- Backend: `../sinergy-erp-backend-clients/src/api/ai/docs/API_AI.md`.
