# Deploy (front + back)

## 2026-12-02 — Se quita la publicación automática

A petición, `npm run deploy:both` ya no intenta pulsar "Publicar" en Synergy ERP Admin: solo hace build, commit y push de los dos repos. La publicación en el servidor se hace siempre a mano desde el Admin. También se revirtió el archivo de sesión local del Admin.

## 2026-12-02 — Publicar en el servidor con Synergy ERP Admin

Al terminar `npm run deploy:both` (build, commit y push de los dos repos), el script intenta pulsar "Publicar" en la instancia predeterminada de Synergy ERP Admin:
- Lee `~/.synergy-erp-admin/runtime.json` (puerto, sesión y pid que el Admin escribe al arrancar; se borra al cerrarlo).
- Si el Admin está abierto: `GET /api/publish` para la instancia predeterminada y `POST /api/publish/instances/:id/deploy` con los ajustes guardados (comando, carpeta, opción del menú). Muestra el final de la salida.
- Si el Admin no está abierto, no hay instancia predeterminada o falla la publicación, solo avisa; el deploy y los commits ya quedaron.

