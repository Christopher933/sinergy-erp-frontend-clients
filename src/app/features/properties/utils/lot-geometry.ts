/**
 * Geometría de lotes para el plano: polígonos en metros (x = oriente, y = norte).
 * Sigue la práctica del "cuadro de construcción" de levantamientos topográficos:
 * cada lado lleva rumbo, distancia y colindancia.
 */

export interface LotPoint {
  x: number;
  y: number;
}

export type LotPlanStatus = 'disponible' | 'reservado' | 'vendido';

export interface LotPlanLot {
  id: string;
  name: string;
  block: string;
  number: string;
  status: LotPlanStatus;
  /** Vértices en sentido horario, en metros. */
  points: LotPoint[];
  /** Colindancia por lado (lado i va del vértice i al i+1). */
  neighbors: string[];
  pricePerM2: number;
  /** Altura de la barda en la vista 3D (m). */
  wallHeight: number;
  notes: string;
}

export interface LotSide {
  index: number;
  from: string;
  to: string;
  length: number;
  bearing: string;
  orientation: string;
  neighbor: string;
  mid: LotPoint;
  /** Normal hacia afuera, para colocar la etiqueta. */
  normal: LotPoint;
}

export const vertexLabel = (i: number): string =>
  i < 26 ? String.fromCharCode(65 + i) : `V${i + 1}`;

export const round = (n: number, d = 2): number => Math.round(n * 10 ** d) / 10 ** d;

/** Área con la fórmula del agrimensor (shoelace). */
export function polygonArea(points: LotPoint[]): number {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    sum += p.x * q.y - q.x * p.y;
  });
  return Math.abs(sum) / 2;
}

export function polygonCentroid(points: LotPoint[]): LotPoint {
  const n = points.length || 1;
  return {
    x: points.reduce((s, p) => s + p.x, 0) / n,
    y: points.reduce((s, p) => s + p.y, 0) / n,
  };
}

export function distance(a: LotPoint, b: LotPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Rumbo topográfico: N 45°30' E. */
export function bearing(a: LotPoint, b: LotPoint): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return '—';
  if (Math.abs(dx) < 1e-6) return dy > 0 ? 'Norte' : 'Sur';
  if (Math.abs(dy) < 1e-6) return dx > 0 ? 'Este' : 'Oeste';
  const ns = dy >= 0 ? 'N' : 'S';
  const ew = dx >= 0 ? 'E' : 'O';
  const angle = (Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI;
  let deg = Math.floor(angle);
  let min = Math.round((angle - deg) * 60);
  if (min === 60) {
    deg += 1;
    min = 0;
  }
  return `${ns} ${deg}°${String(min).padStart(2, '0')}' ${ew}`;
}

/** Hacia dónde mira el lado (Norte, Sur, Oriente, Poniente…), por su normal exterior. */
export function sideOrientation(normal: LotPoint): string {
  const angle = (Math.atan2(normal.x, normal.y) * 180) / Math.PI; // 0 = norte
  const names = ['Norte', 'Noreste', 'Oriente', 'Sureste', 'Sur', 'Suroeste', 'Poniente', 'Noroeste'];
  return names[Math.round(((angle + 360) % 360) / 45) % 8];
}

function isClockwise(points: LotPoint[]): boolean {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    sum += (q.x - p.x) * (q.y + p.y);
  });
  return sum > 0;
}

export function lotSides(lot: LotPlanLot): LotSide[] {
  const pts = lot.points;
  const cw = isClockwise(pts);
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const len = distance(a, b) || 1;
    const dx = (b.x - a.x) / len;
    const dy = (b.y - a.y) / len;
    // Normal exterior: a la izquierda si es antihorario, a la derecha si es horario.
    const normal = cw ? { x: -dy, y: dx } : { x: dy, y: -dx };
    return {
      index: i,
      from: vertexLabel(i),
      to: vertexLabel((i + 1) % pts.length),
      length: distance(a, b),
      bearing: bearing(a, b),
      orientation: sideOrientation(normal),
      neighbor: lot.neighbors[i] ?? '',
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      normal,
    };
  });
}

/** Cambia la distancia del lado i moviendo el vértice final sobre la misma dirección. */
export function setSideLength(points: LotPoint[], i: number, length: number): LotPoint[] {
  const a = points[i];
  const j = (i + 1) % points.length;
  const b = points[j];
  const len = distance(a, b) || 1;
  const next = points.map((p) => ({ ...p }));
  next[j] = { x: round(a.x + ((b.x - a.x) / len) * length, 3), y: round(a.y + ((b.y - a.y) / len) * length, 3) };
  return next;
}

/** Frente = lado más largo que da a la calle; si no hay, el primero. Fondo = el lado más largo perpendicular. */
export function frontAndDepth(sides: LotSide[]): { front: LotSide | null; depth: number } {
  if (!sides.length) return { front: null, depth: 0 };
  const street = sides.filter((s) => /calle|av|avenida|blvd|boulevard|andador|vialidad/i.test(s.neighbor));
  const front = (street.length ? street : [sides[0]]).reduce((m, s) => (s.length > m.length ? s : m));
  const perpendicular = sides.filter((s) => Math.abs(s.normal.x * front.normal.x + s.normal.y * front.normal.y) < 0.5);
  const depth = perpendicular.length ? Math.max(...perpendicular.map((s) => s.length)) : front.length;
  return { front, depth };
}

export function rectanglePoints(origin: LotPoint, width: number, depth: number): LotPoint[] {
  return [
    { x: origin.x, y: origin.y + depth },
    { x: origin.x + width, y: origin.y + depth },
    { x: origin.x + width, y: origin.y },
    { x: origin.x, y: origin.y },
  ];
}

/** Lote de esquina con ochavo (pancoupé) en la esquina inferior derecha. */
export function cornerPoints(origin: LotPoint, width: number, depth: number, chamfer = 3): LotPoint[] {
  const c = Math.min(chamfer, width / 2, depth / 2);
  return [
    { x: origin.x, y: origin.y + depth },
    { x: origin.x + width, y: origin.y + depth },
    { x: origin.x + width, y: origin.y + c },
    { x: origin.x + width - c, y: origin.y },
    { x: origin.x, y: origin.y },
  ];
}

// ---------- 3D (proyección axonométrica en SVG) ----------

export interface ProjectedPoint {
  x: number;
  y: number;
  depth: number;
}

/** Gira en planta (azimut) y luego inclina la cámara (elevación). */
export function project(p: LotPoint, z: number, center: LotPoint, azimuthDeg: number, elevationDeg: number): ProjectedPoint {
  const a = (azimuthDeg * Math.PI) / 180;
  const e = (elevationDeg * Math.PI) / 180;
  const x = p.x - center.x;
  const y = p.y - center.y;
  const rx = x * Math.cos(a) - y * Math.sin(a);
  const ry = x * Math.sin(a) + y * Math.cos(a);
  return {
    x: rx,
    y: -(ry * Math.sin(e)) - z * Math.cos(e),
    depth: ry,
  };
}
