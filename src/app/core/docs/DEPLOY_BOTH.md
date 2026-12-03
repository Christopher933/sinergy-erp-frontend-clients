# Deploy (front + back)

## 2026-12-02 — Publicar con Synergy ERP Admin (`--publish`)

- `npm run deploy:both -- --publish`: después de build + commit + push de los dos repos, pide a **Synergy ERP Admin** (abierto en esta computadora) que publique con sus llaves. Las llaves de AWS nunca salen del Admin.
- El Admin, al abrirse, deja `%APPDATA%\Synergy ERP Admin\runtime.json` (puerto + token de esa sesión; el token cambia cada vez que se abre). El deploy consulta `GET /api/publish/target` (instancia y ajustes guardados la última vez que se publicó desde el Admin) y llama `POST /api/publish/default`. El servidor del Admin solo acepta conexiones locales con ese token.
- Si el Admin está cerrado, es una versión anterior o no tiene instancia guardada, el deploy termina igual y avisa que hay que publicar a mano (código de salida 2).
- Solo se usa cuando el usuario elige "Deploy y publicar"; sin `--publish` el deploy queda como antes.

## 2026-12-02 — Se quita la publicación automática

A petición, `npm run deploy:both` ya no intenta pulsar "Publicar" en Synergy ERP Admin: solo hace build, commit y push de los dos repos. La publicación en el servidor se hace siempre a mano desde el Admin. También se revirtió el archivo de sesión local del Admin.

## 2026-12-02 — Publicar en el servidor con Synergy ERP Admin

Al terminar `npm run deploy:both` (build, commit y push de los dos repos), el script intenta pulsar "Publicar" en la instancia predeterminada de Synergy ERP Admin:
- Lee `~/.synergy-erp-admin/runtime.json` (puerto, sesión y pid que el Admin escribe al arrancar; se borra al cerrarlo).
- Si el Admin está abierto: `GET /api/publish` para la instancia predeterminada y `POST /api/publish/instances/:id/deploy` con los ajustes guardados (comando, carpeta, opción del menú). Muestra el final de la salida.
- Si el Admin no está abierto, no hay instancia predeterminada o falla la publicación, solo avisa; el deploy y los commits ya quedaron.

