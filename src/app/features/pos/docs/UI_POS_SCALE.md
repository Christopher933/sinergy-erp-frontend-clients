# Báscula en el punto de venta

## 2026-12-09 — Íconos centrados en Configurar impresora

- Los íconos de pestañas, botones y enlaces del diálogo (y de la pestaña Báscula) se veían desplazados: el svg conservaba sus 24px dentro de una caja más chica. Ahora el svg llena la caja y queda centrado con su texto.

## 2026-12-09 — Conexión directa en Chrome (Web Serial)

- Nuevo campo **Conexión**: "QZ Tray" o "Directo en Chrome (sin QZ)". La segunda usa Web Serial (Chrome 89+ en HTTPS): Chrome muestra su lista de puertos, se elige "USB-SERIAL CH340" y Chrome recuerda el permiso.
- Abre con DTR/RTS encendidos (algunas básculas USB solo mandan así). Probar y Detectar automáticamente funcionan igual en las dos.
- Sirve para descartar QZ: si directo en Chrome tampoco llega nada, es la báscula (pedir protocolo a Rhino).
- Producción no manda Permissions-Policy, así que el sitio no bloquea el puerto serial.

## 2026-12-09 — Más peticiones en Detectar automáticamente

- La Rhino BAR-8RS (USB interno CH340, COM11) no mandó nada con ninguna velocidad. Su manual solo dice "conexión a PC por USB", sin protocolo.
- Se agregan peticiones de otras básculas: ENQ + DC1 (tipo CAS), DC1, R, S+Enter, SI+Enter, $. Total 60 pruebas de 0.75 s (unos 45 s) con contador "n de 60".
- Si nada responde, el aviso indica pedir a Rhino el protocolo (servicio@rhino.mx, 800 286 9280).

## 2026-12-09 — Causa real: QZ descartaba los datos (rx)

- Sin la opción `rx` en `qz.serial.openPort`, QZ usa el formato antiguo: espera STX (0x02) al inicio y CR al final y descarta lo demás. La Rhino no manda STX: por eso no llegaba nada con ninguna lectura.
- Ahora se abre con `rx: {}`: QZ entrega los datos tal cual llegan y Pólux los arma y lee el peso.

## 2026-12-09 — Detectar automáticamente

- La Rhino en la caja (USB, COM11) no mandaba nada con 9600 + "P".
- Botón "Detectar automáticamente": prueba 9600, 4800, 2400, 19200 y 1200 con cada lectura (sola, P, P+Enter, W, W+Enter, ENQ) unos 1.4 s cada una; guarda la que trae peso y deja la prueba corriendo.
- Si llega texto sin peso reconocible, guarda esa combinación y pide foto del texto. Si no llega nada, avisa revisar puerto y la salida de datos (RS-232 / PC) en el menú de la báscula.
- Lecturas nuevas: "P" + Enter y "W" + Enter.

## 2026-12-09 — Script de QZ servido por Pólux y error real

- Caja vieja (Windows 8.1, Chrome 109, QZ 2.2.4 respondiendo en localhost:8181) no conectaba: ni ticket ni báscula, sin aviso de Allow.
- `qz-tray.js` 2.2.4 ahora se sirve desde Pólux (`public/qz/qz-tray.js`); el CDN queda de respaldo.
- Conexión con 2 reintentos y espera de 15 s (antes 6 s) para PCs lentas.
- El aviso de "QZ no responde" del menú muestra el detalle real (`lastQzError`) para saber qué falla.

## 2026-12-09 — Puerto: límite de 15 s y escribir a mano

- "Elegir…" se quedaba dando vueltas en la caja: QZ Tray no contestaba (cerrado o esperando "Allow" en su ventana). Ahora la búsqueda, la conexión y abrir el puerto se cortan a los 15 s con un mensaje claro.
- Liga "Escribir el puerto a mano" (COM3; si escriben 3 queda COM3), por si QZ no lista los puertos.

## 2026-12-09 — Qué productos se pesan (estructura)

- Se pesa = organización con "Pesar productos" + producto "Se puede pesar" + tarjeta en kilo. Las tres.
- Por defecto quedan marcados todos los productos con unidad de kilo (245 en La Verdulería). Se quitan los que en kilo no se pesan (huevo blanco ya quitado).
- Productos en pieza, mazo, caja, canasta o saco nunca se pesan (servilletas, bolsas, abarrotes empacados): no hace falta marcarlos.
- Un producto con kilo y otra unidad (ej. aguacate en caja y kilo) pesa solo al venderlo en kilo.
- Revisión: Catálogo › filtro Báscula "En kilo sin pesar" / columna Báscula.

## 2026-12-09 — Configuración › Punto de venta (reemplaza el submódulo)

**Dónde se decide**
1. **Organización:** Configuración › **Punto de venta** › "Pesar productos" (`pos_settings.weigh_enabled`, una fila por organización, permiso `settings:ViewMenu`). La organización lo prende o apaga sin pasar por Admin. Prendido en La Verdulería; Madería y las demás apagado y no ven nada del peso.
2. **Producto:** pestaña **Punto de venta** › "Se puede pesar" (`products.sells_by_weight`). Solo aparece con la opción 1 prendida. Permite, no obliga.
3. **Unidad:** solo la tarjeta en kilo abre "Pesar" (caja, manojo o pieza no).

**Dónde no se pesa nunca:** órdenes de venta creadas desde la lista, cotizaciones, pedidos por teléfono (hoteles, restaurantes) y Mesa de Control. Solo el punto de venta.

**Dónde se conecta la báscula:** en cada caja, Punto de venta › botón de impresora › pestaña **Báscula** (solo aparece con la opción 1). Ya no depende de la sesión: se lee de la configuración al abrir.

El submódulo `pos_scale` de Admin se quitó (migración `1799000000000-pos-settings-weigh`).

## 2026-12-09 — Solo organizaciones con Báscula y productos que se pesan

**Decisión (multi-organización)** — dos llaves, las dos deben estar prendidas:
1. **Submódulo "Báscula"** (`pos_scale`, hijo de Punto de venta) por organización, en Synergy ERP Admin › módulos. Prendido solo en La Verdulería; apagado en las demás (Madería y otras no ven nada).
2. **Producto: "Se pesa en el punto de venta"** (`products.sells_by_weight`), en la pestaña **Punto de venta** del producto (solo aparece con el submódulo).

Además solo se pesa en la **unidad de kilo**: si el mismo producto se vende en caja, manojo o pieza, esa tarjeta no abre "Pesar".

**Por qué así**
- Una regla solo por unidad (kilo) metía la báscula a cualquiera que venda por kilo (ej. tornillos en bolsita de 1 kg en Madería).
- Solo por producto obligaba a marcar cientos de productos a mano y no apagaba la función por organización.
- Con submódulo + producto: la organización decide si usa báscula y cada producto si se pesa (lo empacado se apaga).

**Datos:** la migración marca "se pesa" los 246 productos de La Verdulería que tienen unidad de kilo (de 377).
**Pestaña Báscula** en Configurar impresora también solo aparece con el submódulo.

## 2026-12-09 — "Pesar" siempre al agregar por kilo

- Todo producto por kilo abre **Pesar** al agregarlo, sin tocar nada más: con báscula pesa en vivo; sin báscula (o si no responde) se escriben los kilos, con el cursor ya en el campo.
- El botón **Pesar** sale en todas las líneas por kilo del carrito.

## 2026-12-09 — Báscula conectada (Rhino BAR-8RS y genéricas)

**Qué hace**
- Producto por **kilo** + caja con báscula: al agregarlo se abre **Pesar** con el peso en vivo; "Capturar" (o Enter) lo pone como cantidad.
- En el carrito, las líneas por kilo traen **Pesar**: el peso reemplaza la cantidad.

**Configuración (por computadora)**
- Configurar impresora › pestaña **Báscula**: usar báscula, modelo, puerto COM, velocidad y tipo de lectura; "Probar báscula" muestra el peso y lo que manda la báscula.
- Rhino BAR-8RS: 9600, 8N1, pide el peso con "P". Si no llega nada, probar otra velocidad o "La báscula manda el peso sola".
- Se guarda en `localStorage` (`pos_scale_settings`).

**Cómo se conecta**
- Se lee con **QZ Tray** (`qz.serial`), el mismo programa y certificado de la impresora. No se instala nada aparte; solo el cable RS-232 o adaptador USB-serial con su driver.
- Archivos: `services/pos-scale.service.ts`, `components/pos-scale-settings/`, `components/pos-weigh-dialog/`.
- El texto de la báscula se interpreta con `parseScaleWeight` (toma el último número; gramos y libras se pasan a kg).
