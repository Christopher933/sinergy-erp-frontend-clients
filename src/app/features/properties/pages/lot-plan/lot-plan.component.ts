import { Component, ElementRef, OnDestroy, computed, effect, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ArrowLeft, Box, Map as MapIcon, Plus, RotateCcw, Trash2, LucideAngularModule } from 'lucide-angular';
import {
  LotPlanLot,
  LotPlanStatus,
  LotPoint,
  LotSide,
  cornerPoints,
  frontAndDepth,
  lotSides,
  polygonArea,
  polygonCentroid,
  project,
  rectanglePoints,
  round,
  setSideLength,
  vertexLabel,
} from '../../utils/lot-geometry';

const STORAGE_KEY = 'polux.lot-plan.v1';

const STATUS_LABELS: Record<LotPlanStatus, string> = {
  disponible: 'Disponible',
  reservado: 'Reservado',
  vendido: 'Vendido',
};

/** Manzana inicial: seis lotes regulares y el Lote de prueba en la esquina. */
function seedLots(): LotPlanLot[] {
  const statuses: LotPlanStatus[] = ['vendido', 'vendido', 'reservado', 'disponible', 'disponible', 'vendido'];
  const regular = statuses.map((status, i): LotPlanLot => ({
    id: `lot-${i + 1}`,
    name: `Lote ${i + 1}`,
    block: 'A',
    number: String(i + 1),
    status,
    points: rectanglePoints({ x: i * 10, y: 0 }, 10, 20),
    neighbors: ['Manzana B', i === 5 ? 'Lote de prueba' : `Lote ${i + 2}`, 'Av. del Bosque', i === 0 ? 'Andador Pinos' : `Lote ${i}`],
    pricePerM2: 2850,
    wallHeight: 2.2,
    notes: '',
  }));
  const test: LotPlanLot = {
    id: 'lot-test',
    name: 'Lote de prueba',
    block: 'A',
    number: '7',
    status: 'disponible',
    points: [
      { x: 60, y: 20 },
      { x: 73, y: 21.5 },
      { x: 74.5, y: 4 },
      { x: 70.5, y: 0 },
      { x: 60, y: 0 },
    ],
    neighbors: ['Manzana B', 'Calle Encino', 'Ochavo (esquina)', 'Av. del Bosque', 'Lote 6'],
    pricePerM2: 3200,
    wallHeight: 2.4,
    notes: 'Esquina con ochavo; frente principal a Av. del Bosque.',
  };
  return [...regular, test];
}

function loadLots(): LotPlanLot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as LotPlanLot[]) : null;
    if (Array.isArray(parsed) && parsed.length) return parsed;
  } catch {
    /* plano guardado ilegible: se usa el inicial */
  }
  return seedLots();
}

interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function bbox(points: LotPoint[]): { minX: number; minY: number; maxX: number; maxY: number } {
  return {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  };
}

/** Puntos SVG (y invertida: el norte queda arriba). */
const svgPoints = (pts: LotPoint[]): string => pts.map((p) => `${p.x},${-p.y}`).join(' ');

@Component({
  selector: 'app-lot-plan',
  standalone: true,
  imports: [DecimalPipe, RouterLink, LucideAngularModule],
  templateUrl: './lot-plan.component.html',
  styleUrl: './lot-plan.component.scss',
})
export class LotPlanComponent implements OnDestroy {
  readonly icons = { ArrowLeft, Box, MapIcon, Plus, RotateCcw, Trash2 };
  readonly statusLabels = STATUS_LABELS;
  readonly statuses: LotPlanStatus[] = ['disponible', 'reservado', 'vendido'];
  readonly vertexLabel = vertexLabel;
  readonly svgPoints = svgPoints;

  readonly lots = signal<LotPlanLot[]>(loadLots());
  readonly selectedId = signal<string>('lot-test');
  readonly view = signal<'plan' | '3d'>('plan');
  readonly azimuth = signal(-28);
  readonly elevation = signal(38);
  readonly spinning = signal(false);
  readonly draggingVertex = signal<number | null>(null);
  readonly presetWidth = signal(12);
  readonly presetDepth = signal(20);

  private readonly editorSvg = viewChild<ElementRef<SVGSVGElement>>('editorSvg');
  private readonly editorCard = viewChild<ElementRef<HTMLElement>>('editorCard');
  private orbit: { x: number; y: number; az: number; el: number } | null = null;
  private spinFrame = 0;

  readonly selected = computed(() => this.lots().find((l) => l.id === this.selectedId()) ?? this.lots()[0] ?? null);

  readonly sides = computed<LotSide[]>(() => {
    const lot = this.selected();
    return lot ? lotSides(lot) : [];
  });

  readonly metrics = computed(() => {
    const lot = this.selected();
    if (!lot) return { area: 0, perimeter: 0, front: 0, frontName: '', depth: 0, total: 0 };
    const sides = this.sides();
    const area = polygonArea(lot.points);
    const { front, depth } = frontAndDepth(sides);
    return {
      area,
      perimeter: sides.reduce((s, x) => s + x.length, 0),
      front: front?.length ?? 0,
      frontName: front ? `${front.from}–${front.to}` : '',
      depth,
      total: area * (lot.pricePerM2 || 0),
    };
  });

  readonly siteSummary = computed(() => {
    const lots = this.lots();
    const count = (s: LotPlanStatus) => lots.filter((l) => l.status === s).length;
    return {
      total: lots.length,
      area: lots.reduce((s, l) => s + polygonArea(l.points), 0),
      available: count('disponible'),
      reserved: count('reservado'),
      sold: count('vendido'),
    };
  });

  // ---------- Plano general ----------

  readonly siteBox = computed<ViewBox>(() => {
    const all = this.lots().flatMap((l) => l.points);
    const b = bbox(all);
    const pad = 9;
    return { x: b.minX - pad, y: -b.maxY - pad, w: b.maxX - b.minX + pad * 2, h: b.maxY - b.minY + pad * 2 };
  });

  readonly siteLots = computed(() =>
    this.lots().map((lot) => {
      const c = polygonCentroid(lot.points);
      return { lot, points: svgPoints(lot.points), cx: c.x, cy: -c.y, area: polygonArea(lot.points) };
    }),
  );

  // ---------- Editor 2D ----------

  readonly editorBox = computed<ViewBox>(() => {
    const lot = this.selected();
    if (!lot) return { x: 0, y: 0, w: 10, h: 10 };
    const b = bbox(lot.points);
    const size = Math.max(b.maxX - b.minX, b.maxY - b.minY);
    const pad = Math.max(4, size * 0.22);
    return { x: b.minX - pad, y: -b.maxY - pad, w: b.maxX - b.minX + pad * 2, h: b.maxY - b.minY + pad * 2 };
  });

  readonly editorScale = computed(() => Math.max(this.editorBox().w, this.editorBox().h) / 100);

  readonly gridLines = computed(() => {
    const vb = this.editorBox();
    const lines: { x1: number; y1: number; x2: number; y2: number; major: boolean }[] = [];
    for (let x = Math.ceil(vb.x); x <= vb.x + vb.w; x++) lines.push({ x1: x, y1: vb.y, x2: x, y2: vb.y + vb.h, major: x % 5 === 0 });
    for (let y = Math.ceil(vb.y); y <= vb.y + vb.h; y++) lines.push({ x1: vb.x, y1: y, x2: vb.x + vb.w, y2: y, major: y % 5 === 0 });
    return lines;
  });

  readonly sideLabels = computed(() => {
    const k = this.editorScale();
    return this.sides().map((s) => {
      const lot = this.selected()!;
      const a = lot.points[s.index];
      const b = lot.points[(s.index + 1) % lot.points.length];
      let angle = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      return {
        side: s,
        x: s.mid.x + s.normal.x * 3.2 * k,
        y: -(s.mid.y + s.normal.y * 3.2 * k),
        hx: s.mid.x,
        hy: -s.mid.y,
        angle,
      };
    });
  });

  // ---------- Vista 3D ----------

  readonly scene = computed(() => {
    const lot = this.selected();
    if (!lot) return null;
    const az = this.azimuth();
    const el = this.elevation();
    const center = polygonCentroid(lot.points);
    const slab = 0.35;
    const wall = Math.max(0, lot.wallHeight || 0);
    const P = (p: LotPoint, z: number) => project(p, z, center, az, el);

    const b = bbox(lot.points);
    const m = Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.35;
    const ground = [
      { x: b.minX - m, y: b.minY - m },
      { x: b.maxX + m, y: b.minY - m },
      { x: b.maxX + m, y: b.maxY + m },
      { x: b.minX - m, y: b.maxY + m },
    ].map((p) => P(p, 0));

    const top = lot.points.map((p) => P(p, slab));
    const sides = lotSides(lot);
    const faces = sides
      .map((s) => {
        const a = lot.points[s.index];
        const c = lot.points[(s.index + 1) % lot.points.length];
        const quad = (z0: number, z1: number) => [P(a, z0), P(c, z0), P(c, z1), P(a, z1)];
        const depth = (P(a, 0).depth + P(c, 0).depth) / 2;
        // Cara visible si su normal apunta hacia la cámara.
        const facing = project({ x: center.x + s.normal.x, y: center.y + s.normal.y }, 0, center, az, el).depth < 0;
        const shade = 0.55 + 0.35 * Math.abs(s.normal.x * Math.cos((az * Math.PI) / 180) + s.normal.y * Math.sin((az * Math.PI) / 180));
        const labelPos = P({ x: s.mid.x + s.normal.x * 1.2, y: s.mid.y + s.normal.y * 1.2 }, slab + wall + 0.6);
        return {
          side: s,
          depth,
          facing,
          shade,
          slab: quad(0, slab),
          wall: wall > 0 ? quad(slab, slab + wall) : null,
          label: labelPos,
        };
      })
      .sort((p, q) => q.depth - p.depth);

    const all = [...ground, ...faces.flatMap((f) => [...f.slab, ...(f.wall ?? []), f.label])];
    const minX = Math.min(...all.map((p) => p.x));
    const maxX = Math.max(...all.map((p) => p.x));
    const minY = Math.min(...all.map((p) => p.y));
    const maxY = Math.max(...all.map((p) => p.y));
    const pad = Math.max(maxX - minX, maxY - minY) * 0.08;
    const pts = (list: { x: number; y: number }[]) => list.map((p) => `${round(p.x, 3)},${round(p.y, 3)}`).join(' ');
    return {
      viewBox: `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`,
      unit: Math.max(maxX - minX, maxY - minY) / 100,
      ground: pts(ground),
      top: pts(top),
      back: faces.filter((f) => !f.facing),
      front: faces.filter((f) => f.facing),
      pts,
      vertices: lot.points.map((p, i) => ({ label: vertexLabel(i), ...P(p, slab + wall + 0.15) })),
      status: lot.status,
      wall,
    };
  });

  /** Giro de la brújula en pantalla: hacia dónde queda el norte con la cámara actual. */
  readonly compassAngle = computed(() => {
    const a = (this.azimuth() * Math.PI) / 180;
    const e = (this.elevation() * Math.PI) / 180;
    return (Math.atan2(-Math.sin(a), Math.cos(a) * Math.sin(e)) * 180) / Math.PI;
  });

  constructor() {
    effect(() => {
      const lots = this.lots();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(lots));
      } catch {
        /* sin almacenamiento: el plano vive solo en esta sesión */
      }
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.spinFrame);
  }

  // ---------- Acciones ----------

  select(id: string): void {
    this.selectedId.set(id);
    // En celular/iPad el editor queda abajo del plano: se lleva a la vista.
    if (window.innerWidth < 1280) {
      this.editorCard()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  private updateSelected(change: (lot: LotPlanLot) => LotPlanLot): void {
    const id = this.selected()?.id;
    if (!id) return;
    this.lots.update((lots) => lots.map((l) => (l.id === id ? change(l) : l)));
  }

  setField<K extends 'name' | 'block' | 'number' | 'notes'>(key: K, value: string): void {
    this.updateSelected((l) => ({ ...l, [key]: value }));
  }

  setNumberField(key: 'pricePerM2' | 'wallHeight', value: string): void {
    const n = Number(String(value).replace(/[^0-9.]/g, ''));
    this.updateSelected((l) => ({ ...l, [key]: Number.isFinite(n) ? n : 0 }));
  }

  setStatus(value: string): void {
    this.updateSelected((l) => ({ ...l, status: value as LotPlanStatus }));
  }

  setSide(index: number, value: string): void {
    const n = Number(String(value).replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return;
    this.updateSelected((l) => ({ ...l, points: setSideLength(l.points, index, n) }));
  }

  setNeighbor(index: number, value: string): void {
    this.updateSelected((l) => {
      const neighbors = [...l.neighbors];
      neighbors[index] = value;
      return { ...l, neighbors };
    });
  }

  setVertex(index: number, axis: 'x' | 'y', value: string): void {
    const n = Number(String(value).replace(',', '.'));
    if (!Number.isFinite(n)) return;
    this.updateSelected((l) => ({ ...l, points: l.points.map((p, i) => (i === index ? { ...p, [axis]: round(n, 3) } : p)) }));
  }

  /** Inserta un vértice a la mitad del lado (la colindancia se duplica). */
  insertVertex(sideIndex: number): void {
    this.updateSelected((l) => {
      const a = l.points[sideIndex];
      const b = l.points[(sideIndex + 1) % l.points.length];
      const points = [...l.points];
      points.splice(sideIndex + 1, 0, { x: round((a.x + b.x) / 2, 3), y: round((a.y + b.y) / 2, 3) });
      const neighbors = [...l.neighbors];
      neighbors.splice(sideIndex + 1, 0, l.neighbors[sideIndex] ?? '');
      return { ...l, points, neighbors };
    });
  }

  removeVertex(index: number): void {
    this.updateSelected((l) => {
      if (l.points.length <= 3) return l;
      const points = l.points.filter((_, i) => i !== index);
      const neighbors = l.neighbors.filter((_, i) => i !== index);
      return { ...l, points, neighbors };
    });
  }

  applyPreset(kind: 'rect' | 'corner'): void {
    const w = Math.max(1, this.presetWidth());
    const d = Math.max(1, this.presetDepth());
    this.updateSelected((l) => {
      const b = bbox(l.points);
      const origin = { x: b.minX, y: b.minY };
      const points = kind === 'rect' ? rectanglePoints(origin, w, d) : cornerPoints(origin, w, d);
      const neighbors = points.map((_, i) => l.neighbors[i] ?? '');
      return { ...l, points, neighbors };
    });
  }

  setPreset(key: 'width' | 'depth', value: string): void {
    const n = Number(String(value).replace(',', '.'));
    if (!Number.isFinite(n)) return;
    (key === 'width' ? this.presetWidth : this.presetDepth).set(n);
  }

  addLot(): void {
    const all = this.lots().flatMap((l) => l.points);
    const b = bbox(all);
    const n = this.lots().length + 1;
    const lot: LotPlanLot = {
      id: `lot-${Date.now()}`,
      name: `Lote ${n}`,
      block: 'A',
      number: String(n),
      status: 'disponible',
      points: rectanglePoints({ x: round(b.maxX + 2), y: 0 }, 10, 20),
      neighbors: ['', '', '', ''],
      pricePerM2: 2850,
      wallHeight: 2.2,
      notes: '',
    };
    this.lots.update((lots) => [...lots, lot]);
    this.selectedId.set(lot.id);
  }

  removeLot(): void {
    const id = this.selected()?.id;
    if (!id || this.lots().length <= 1) return;
    this.lots.update((lots) => lots.filter((l) => l.id !== id));
    this.selectedId.set(this.lots()[0].id);
  }

  resetPlan(): void {
    this.lots.set(seedLots());
    this.selectedId.set('lot-test');
  }

  // ---------- Arrastre de vértices (mouse y toque) ----------

  startVertexDrag(index: number, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();
    (event.target as Element).setPointerCapture?.(event.pointerId);
    this.draggingVertex.set(index);
  }

  moveVertex(event: PointerEvent): void {
    const index = this.draggingVertex();
    const svg = this.editorSvg()?.nativeElement;
    if (index == null || !svg) return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    const step = event.shiftKey ? 1 : 0.1;
    const x = round(Math.round(pt.x / step) * step, 2);
    const y = round(Math.round(-pt.y / step) * step, 2);
    this.updateSelected((l) => ({ ...l, points: l.points.map((p, i) => (i === index ? { x, y } : p)) }));
  }

  endVertexDrag(): void {
    this.draggingVertex.set(null);
  }

  // ---------- Órbita 3D ----------

  startOrbit(event: PointerEvent): void {
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    this.orbit = { x: event.clientX, y: event.clientY, az: this.azimuth(), el: this.elevation() };
    this.stopSpin();
  }

  moveOrbit(event: PointerEvent): void {
    if (!this.orbit) return;
    const dx = event.clientX - this.orbit.x;
    const dy = event.clientY - this.orbit.y;
    this.azimuth.set(this.orbit.az - dx * 0.45);
    this.elevation.set(Math.min(80, Math.max(12, this.orbit.el + dy * 0.3)));
  }

  endOrbit(): void {
    this.orbit = null;
  }

  setElevation(value: string): void {
    this.elevation.set(Number(value));
  }

  toggleSpin(): void {
    if (this.spinning()) {
      this.stopSpin();
      return;
    }
    this.spinning.set(true);
    const tick = () => {
      this.azimuth.update((a) => a - 0.4);
      this.spinFrame = requestAnimationFrame(tick);
    };
    this.spinFrame = requestAnimationFrame(tick);
  }

  private stopSpin(): void {
    cancelAnimationFrame(this.spinFrame);
    this.spinning.set(false);
  }

  shadeColor(status: LotPlanStatus, shade: number): string {
    const base: Record<LotPlanStatus, [number, number, number]> = {
      disponible: [34, 160, 107],
      reservado: [217, 140, 26],
      vendido: [100, 116, 139],
    };
    const [r, g, b] = base[status];
    return `rgb(${Math.round(r * shade)}, ${Math.round(g * shade)}, ${Math.round(b * shade)})`;
  }

  trackIndex = (i: number) => i;
}
