# UI — Aviso de actualización

## 2026-12-02 — Hoja en celular a todo lo ancho y hasta abajo

- La hoja quedaba al 95% del ancho (la regla global `.mat-mdc-dialog-container { max-width: 95vw }` le ganaba) y en el iPhone con la app instalada no llegaba al borde inferior. Ahora contenedor y superficie van al 100% y la hoja sigue en blanco hasta abajo.

## 2026-12-02 — Aviso con panel lateral y header compacto

- Se quitó lo repetido ("Hay una actualización" + "Hay una nueva versión de Pólux disponible"). Arriba a la izquierda: ícono y a su derecha "Pólux · v0.0.x" (chico) y "Hay una nueva actualización".
- Modal de 760px en dos columnas: izquierda (índigo) con el resumen "N cambios en M módulos", los módulos como filtro con su conteo, la nota de recarga y "Ver todas las versiones"; derecha, "Qué cambió" con los cambios agrupados por módulo (cada uno con su color) y su propio scroll.
- Celular: hoja inferior; los módulos pasan a chips con scroll lateral y la lista ocupa hasta 46dvh.

## 2026-12-02 — Cambios por módulo y aviso responsivo

- El aviso "Hay una actualización" solo decía "Cambios en clientes" o "Actualización de la plataforma": de la 0.0.242 a la 0.0.260 no se anotaron solicitudes en el changelog del backend (`scripts/changelog.json`). Se agregaron las notas por módulo de esas versiones y se regeneró el catálogo de Versiones (`record-system-version.js --backfill-changelog`).
- `scripts/build-with-version.js`: si hay solicitudes pendientes en el changelog, `app-version.json` lleva esas (con `module` y `moduleLabel`) en vez de los commits. `AppUpdateService` ya no descarta el módulo, así que el aviso vuelve a mostrar la etiqueta ("Contratos", "POS Ventas"…).
- Celular (≤640px): el aviso es una hoja inferior a todo lo ancho (antes 440px/92vw y se veía corrido), lista de cambios con scroll (máx. 38vh) y botones de 44px apilados, con el área segura abajo.
