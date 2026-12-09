# Báscula en el punto de venta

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
