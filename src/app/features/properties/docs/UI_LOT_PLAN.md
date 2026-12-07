# UI — Plano de lotes

## 2026-12-07 — Plano de lotes

Nueva vista `/properties/plan` (botón **Plano** en Lotes). Muestra el plano general de la Manzana A, con calles y norte y el color de cada lote según su estado. Al tocar un lote se abre su editor:

- **Plano 2D**: vértices A, B, C… que se arrastran con mouse o con el dedo (cada 10 cm; con Shift, cada metro). Cada lado muestra su medida, y con + se agrega un vértice.
- **3D**: el terreno con su barda se gira arrastrando, con inclinación ajustable, botón **Girar** y brújula. Las medidas van sobre cada lado.
- **Medidas y colindancias** (al estilo del cuadro de construcción): rumbo (N 83°25' E), distancia editable, orientación y "Colinda con". También se pueden capturar las coordenadas de los vértices.
- Stats: superficie (fórmula del agrimensor), perímetro, frente (el lado más largo que da a la calle), fondo y precio total (m² × precio por m²).
- Forma rápida: rectangular o esquina con ochavo, a partir del frente y el fondo.

Viene precargado el **Lote de prueba** (lote 7, esquina con ochavo). Por ahora solo vive en el frontend (`localStorage`, clave `polux.lot-plan.v1`); **Restablecer** vuelve al plano inicial. La geometría está en `utils/lot-geometry.ts`.
