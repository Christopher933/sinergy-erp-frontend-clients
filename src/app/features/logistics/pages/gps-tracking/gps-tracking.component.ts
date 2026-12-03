import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  computed,
  signal,
} from '@angular/core';
import { formatDate } from '@angular/common';
import { LucideAngularModule, MapPin, Navigation, RefreshCw, Search, Truck, X } from 'lucide-angular';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { GoogleMapsLoaderService } from '../../../../core/services/google-maps-loader.service';
import { GpsUnit } from '../../models/gps-unit.model';
import { GpsTrackingService } from '../../services/gps-tracking.service';
import { truckFacesLeft, truckMarkerColor, truckMarkerUrl } from '../../utils/truck-marker';

/** Estado visible de una unidad (lista, stats y filtros). */
export type GpsUnitState = 'moving' | 'stopped' | 'offline';

type StateFilter = GpsUnitState | null;

/** Sin reporte en este lapso = "Sin señal" aunque tenga coordenadas viejas. */
const STALE_MS = 24 * 60 * 60 * 1000;

const STATE_LABEL: Record<GpsUnitState, string> = {
  moving: 'En movimiento',
  stopped: 'Detenida',
  offline: 'Sin señal',
};

// Mapa claro y sobrio (mismo tono que el resto de la app); sin POIs ni transporte.
const LIGHT_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#f5f7fa' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#64748b' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#cbd5e1' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#334155' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#eef2f6' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#e2e8f0' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e0e7ff' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#c7d2fe' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#94a3b8' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dbeafe' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#93c5fd' }] },
];

/**
 * Rastreo GPS: posición de las unidades (3D Tracking).
 * Header + tira de números (filtran) + panel de unidades a la izquierda y mapa grande a la
 * derecha. En táctil angosto (≤960px) el mapa va arriba y las unidades abajo como `.lp-card`.
 * Consulta posiciones al entrar y cada 45 s. Guía: src/app/core/docs/UI_LIST_PAGE_STANDARD.md
 */
@Component({
  selector: 'app-gps-tracking',
  standalone: true,
  imports: [
    LogisticsTabsComponent,LucideAngularModule, PageHeaderComponent, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gps-tracking.component.html',
  styleUrl: './gps-tracking.component.scss',
})
export class GpsTrackingComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapHost') mapHost?: ElementRef<HTMLDivElement>;

  readonly RefreshCw = RefreshCw;
  readonly Search = Search;
  readonly X = X;
  readonly MapPin = MapPin;
  readonly Navigation = Navigation;
  readonly Truck = Truck;

  readonly skeletonRows = [0, 1, 2, 3, 4];
  readonly stateFilters: { key: GpsUnitState; label: string }[] = [
    { key: 'moving', label: 'En movimiento' },
    { key: 'stopped', label: 'Detenidas' },
    { key: 'offline', label: 'Sin señal' },
  ];

  units = signal<GpsUnit[]>([]);
  selectedId = signal<string | null>(null);
  loading = signal(false);
  message = signal<string | null>(null);
  lastUpdated = signal<Date | null>(null);
  query = signal('');
  stateFilter = signal<StateFilter>(null);

  readonly selected = computed<GpsUnit | null>(() => {
    const id = this.selectedId();
    return this.units().find((unit) => unit.uid === id) ?? null;
  });

  readonly counts = computed(() => {
    const result = { total: 0, moving: 0, stopped: 0, offline: 0 };
    for (const unit of this.units()) {
      result.total++;
      result[this.unitState(unit)]++;
    }
    return result;
  });

  readonly statItems = computed<StatStripItem[]>(() => {
    const counts = this.counts();
    return [
      { key: null, label: 'Unidades', count: counts.total, meta: 'Con GPS' },
      { key: 'moving', label: 'En movimiento', count: counts.moving, meta: 'Velocidad > 1 km/h' },
      { key: 'stopped', label: 'Detenidas', count: counts.stopped, meta: 'Con señal reciente' },
      {
        key: 'offline',
        label: 'Sin señal',
        count: counts.offline,
        meta: 'Sin posición o +24 h',
        tone: counts.offline ? 'late' : 'default',
      },
    ];
  });

  readonly filteredUnits = computed(() => {
    const term = this.normalize(this.query());
    const state = this.stateFilter();
    return this.units().filter((unit) => {
      if (state && this.unitState(unit) !== state) return false;
      if (!term) return true;
      const haystack = this.normalize(
        [unit.name, unit.truck_name, unit.truck_placa, unit.driver_name, unit.address].filter(Boolean).join(' ')
      );
      return haystack.includes(term);
    });
  });

  readonly hasFilters = computed(() => !!this.query().trim() || !!this.stateFilter());

  readonly updatedLabel = computed(() => {
    const date = this.lastUpdated();
    return date ? `Actualizado ${formatDate(date, 'HH:mm', 'en-US')}` : '';
  });

  private map: any = null;
  private mapsReady = false;
  private markers: any[] = [];
  private markerByUid = new Map<string, any>();
  private gmaps: any = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;
  private didFit = false;

  constructor(
    private gps: GpsTrackingService,
    private mapsLoader: GoogleMapsLoaderService,
    private ngZone: NgZone
  ) {}

  ngAfterViewInit(): void {
    this.refresh();
    this.timer = setInterval(() => this.refresh(false), 45000);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.timer) clearInterval(this.timer);
    this.clearMarkers();
  }

  refresh(showSpinner = true): void {
    if (showSpinner) this.loading.set(true);
    this.gps.getPositions().subscribe({
      next: (response) => {
        if (this.destroyed) return;
        this.loading.set(false);
        this.units.set(response.units);
        this.lastUpdated.set(new Date());
        this.message.set(response.ok ? null : response.message || 'No se pudo consultar el GPS.');
        if (this.selectedId() && !response.units.some((unit) => unit.uid === this.selectedId())) {
          this.selectedId.set(response.units[0]?.uid ?? null);
        } else if (!this.selectedId() && response.units.length) {
          const withPoint = response.units.find((unit) => this.hasPoint(unit));
          this.selectedId.set((withPoint ?? response.units[0]).uid);
        }
        void this.renderMap();
      },
      error: () => {
        if (this.destroyed) return;
        this.loading.set(false);
        this.message.set('No se pudo consultar el GPS.');
      },
    });
  }

  /** Selecciona la unidad y la centra en el mapa. `fromList` = tocada en la lista. */
  select(unit: GpsUnit, fromList = false): void {
    this.selectedId.set(unit.uid);
    this.paintMarkers();
    if (fromList && this.isStacked()) {
      this.mapHost?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (!this.map || !this.hasPoint(unit)) return;
    this.map.panTo({ lat: Number(unit.latitude), lng: Number(unit.longitude) });
    this.map.setZoom(13);
  }

  onStatSelect(key: string | null): void {
    this.stateFilter.set((key as StateFilter) ?? null);
  }

  toggleState(key: GpsUnitState): void {
    this.stateFilter.update((current) => (current === key ? null : key));
  }

  onQuery(value: string): void {
    this.query.set(value ?? '');
  }

  clearFilters(): void {
    this.query.set('');
    this.stateFilter.set(null);
  }

  // ---------- Presentación ----------

  unitState(unit: GpsUnit): GpsUnitState {
    if (!this.hasPoint(unit)) return 'offline';
    const reported = unit.reported_at ? new Date(unit.reported_at).getTime() : NaN;
    if (Number.isFinite(reported) && Date.now() - reported > STALE_MS) return 'offline';
    if (unit.speed != null && Number(unit.speed) > 1) return 'moving';
    return 'stopped';
  }

  stateLabel(unit: GpsUnit): string {
    return STATE_LABEL[this.unitState(unit)];
  }

  /** Tono de `.lp-status`: azul en movimiento, ámbar detenida encendida, gris apagada, rojo sin señal. */
  stateTone(unit: GpsUnit): string {
    const state = this.unitState(unit);
    if (state === 'moving') return 'info';
    if (state === 'offline') return 'bad';
    return this.ignitionOn(unit) ? 'warn' : 'neutral';
  }

  ignitionOn(unit: GpsUnit): boolean {
    const state = String(unit.ignition ?? '').toLowerCase();
    return state.includes('on') || state.includes('encend') || state === '1' || state === 'true';
  }

  ignitionLabel(unit: GpsUnit): string {
    if (unit.ignition == null || String(unit.ignition).trim() === '') return 'Sin dato';
    return this.ignitionOn(unit) ? 'Encendida' : 'Apagada';
  }

  /** Fecha del último reporte: `Dec 2 26 · 14:05`. */
  formatWhen(value: string | null | undefined): string {
    if (!value) return 'Sin reporte';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return `${formatDate(date, 'MMM d yy', 'en-US')} · ${formatDate(date, 'HH:mm', 'en-US')}`;
  }

  /** "hace 5 min", "hace 3 h"… para leer rápido qué tan fresca es la posición. */
  ago(value: string | null | undefined): string {
    if (!value) return '';
    const time = new Date(value).getTime();
    if (!Number.isFinite(time)) return '';
    const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
    if (minutes < 1) return 'ahora';
    if (minutes < 60) return `hace ${minutes} min`;
    const hours = Math.round(minutes / 60);
    if (hours < 48) return `hace ${hours} h`;
    return `hace ${Math.round(hours / 24)} d`;
  }

  speedLabel(unit: GpsUnit): string {
    if (unit.speed == null || !Number.isFinite(Number(unit.speed))) return '—';
    const measure = unit.speed_measure?.trim() || 'km/h';
    return `${Number(unit.speed).toLocaleString('es-MX', { maximumFractionDigits: 1 })} ${measure}`;
  }

  unitTitle(unit: GpsUnit): string {
    return unit.truck_name || unit.name;
  }

  hasCoords(unit: GpsUnit): boolean {
    return this.hasPoint(unit);
  }

  // ---------- Mapa ----------

  private async renderMap(): Promise<void> {
    const host = this.mapHost?.nativeElement;
    if (!host || this.destroyed) return;
    const gmaps = await this.ensureMaps();
    if (!gmaps || this.destroyed) return;
    this.gmaps = gmaps;

    const located = this.units().filter((unit) => this.hasPoint(unit));
    if (!this.map) {
      const first = located[0];
      this.map = new gmaps.Map(host, {
        center: first
          ? { lat: Number(first.latitude), lng: Number(first.longitude) }
          : { lat: 20.6, lng: -100.4 },
        zoom: first ? 8 : 6,
        styles: LIGHT_MAP_STYLE,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
        clickableIcons: false,
      });
    }

    this.clearMarkers();
    const bounds = new gmaps.LatLngBounds();
    for (const unit of located) {
      const position = { lat: Number(unit.latitude), lng: Number(unit.longitude) };
      bounds.extend(position);
      const marker = new gmaps.Marker({
        map: this.map,
        position,
        title: unit.name,
        icon: this.markerIcon(unit),
        zIndex: unit.uid === this.selectedId() ? 10 : 1,
      });
      marker.addListener('click', () => this.ngZone.run(() => this.select(unit)));
      this.markers.push(marker);
      this.markerByUid.set(unit.uid, marker);
    }

    const selected = this.selected();
    if (!this.didFit) {
      if (selected && this.hasPoint(selected)) {
        this.map.panTo({ lat: Number(selected.latitude), lng: Number(selected.longitude) });
        this.map.setZoom(12);
      } else if (located.length > 1) {
        this.map.fitBounds(bounds, 64);
      } else if (located.length === 1) {
        this.map.setCenter({ lat: Number(located[0].latitude), lng: Number(located[0].longitude) });
        this.map.setZoom(13);
      }
      if (located.length) this.didFit = true;
    }
  }

  /** Camión de costado; la unidad elegida se ve un poco más grande y encima de las demás. */
  private markerIcon(unit: GpsUnit): any {
    const gmaps = this.gmaps;
    const big = unit.uid === this.selectedId();
    const [w, h] = big ? [66, 37] : [54, 30];
    return {
      url: truckMarkerUrl(truckMarkerColor(unit.speed, unit.ignition), truckFacesLeft(unit.heading)),
      scaledSize: new gmaps.Size(w, h),
      anchor: new gmaps.Point(w / 2, Math.round(h * 0.73)),
    };
  }

  private paintMarkers(): void {
    if (!this.gmaps) return;
    for (const unit of this.units()) {
      const marker = this.markerByUid.get(unit.uid);
      if (!marker) continue;
      marker.setIcon(this.markerIcon(unit));
      marker.setZIndex(unit.uid === this.selectedId() ? 10 : 1);
    }
  }

  private isStacked(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 960px)').matches;
  }

  private async ensureMaps(): Promise<any> {
    if (this.mapsReady && (window as any).google?.maps) return (window as any).google.maps;
    await this.mapsLoader.load();
    this.mapsReady = true;
    return (window as any).google?.maps ?? null;
  }

  private clearMarkers(): void {
    for (const marker of this.markers) marker.setMap(null);
    this.markers = [];
    this.markerByUid.clear();
  }

  private hasPoint(unit: GpsUnit): boolean {
    return (
      unit.latitude != null &&
      unit.longitude != null &&
      Number.isFinite(Number(unit.latitude)) &&
      Number.isFinite(Number(unit.longitude))
    );
  }

  private normalize(value: string): string {
    return (value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .trim();
  }
}
