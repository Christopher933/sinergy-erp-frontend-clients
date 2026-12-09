import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { filter, switchMap, tap } from 'rxjs';
import { Download, LucideAngularModule, Pencil, Plus, Power, Truck as TruckIcon } from 'lucide-angular';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { TRUCK_PERMISSIONS } from '../../config/permissions.config';
import { ShippingDetailDialogComponent } from '../../components/shipping-detail-dialog/shipping-detail-dialog.component';
import { Truck, TruckStatus, truckShippingFolio, truckUsageTitle } from '../../models/truck.model';
import { TruckService } from '../../services/truck.service';
import { LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';
import { TruckFormModalComponent } from '../../components/truck-form-modal/truck-form-modal.component';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { GpsTrackingService } from '../../services/gps-tracking.service';
import { GPS_TRACKING_PERMISSIONS } from '../../config/permissions.config';

interface TruckPage {
  data: Truck[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
}

const DEFAULT_LIMIT = 20;

/**
 * Flota y remolques. Estructura base: src/app/core/docs/UI_LIST_PAGE_STANDARD.md.
 * Paginación, búsqueda y "solo activos" viven en la URL (page, limit, search, status);
 * la API pagina del lado del servidor.
 */
@Component({
  selector: 'app-trucks-list',
  standalone: true,
  imports: [
    LogisticsTabsComponent,
    LucideAngularModule,
    HasPermissionDirective,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    SearchComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trucks-list.component.html',
  styleUrl: './trucks-list.component.scss',
})
export class TrucksListComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly truckService = inject(TruckService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly branchScope = inject(LogisticsBranchScopeService);

  readonly permissions = TRUCK_PERMISSIONS;
  readonly Plus = Plus;
  readonly Download = Download;
  private readonly gpsService = inject(GpsTrackingService);
  private readonly auth = inject(AuthService);
  /** Nombre del proveedor de rastreo GPS conectado. */
  readonly gpsProvider = '3D Tracking';
  readonly importing = signal(false);
  /** Ventana de confirmación del import (crear y enlazar). */
  readonly importAskOpen = signal(false);
  readonly importLinkExisting = signal(true);

  askImportFromGps(): void {
    this.importLinkExisting.set(true);
    this.importAskOpen.set(true);
  }

  closeImportAsk(): void {
    if (!this.importing()) this.importAskOpen.set(false);
  }

  /** Importar del GPS: crear camiones y tener acceso a Rastreo GPS. */
  get canImportGps(): boolean {
    return (
      this.auth.hasPermission(this.permissions.create) &&
      (this.auth.hasPermission(GPS_TRACKING_PERMISSIONS.read) || this.auth.hasPermission(GPS_TRACKING_PERMISSIONS.viewMenu))
    );
  }

  importFromGps(): void {
    if (this.importing()) return;
    this.importing.set(true);
    this.gpsService.importTrucks(this.branchScope.selectedId() || null, this.importLinkExisting()).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.importAskOpen.set(false);
        const parts: string[] = [];
        if (result.created) parts.push(`${result.created} ${result.created === 1 ? 'unidad nueva' : 'unidades nuevas'}`);
        if (result.linked) parts.push(`${result.linked} ${result.linked === 1 ? 'camión enlazado' : 'camiones enlazados'}`);
        if (result.assigned) parts.push(`${result.assigned} con sucursal asignada`);
        this.toast.success(
          parts.length
            ? `${result.provider}: ${parts.join(' y ')}. Completa placa y carta porte en cada una.`
            : `${result.provider}: todas las unidades ya estaban en tu flota.`
        );
        this.reload();
      },
      error: (err) => {
        this.importing.set(false);
        this.toast.error(err?.error?.message || `No se pudo importar de ${this.gpsProvider}`);
      },
    });
  }
  readonly Pencil = Pencil;
  readonly Power = Power;
  readonly TruckIcon = TruckIcon;
  readonly skeletonRows = [0, 1, 2, 3, 4, 5];

  readonly rows = signal<Truck[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly limit = signal(DEFAULT_LIMIT);
  readonly hasNext = signal(false);
  readonly loading = signal(true);
  readonly search = signal('');
  readonly onlyActive = signal(true);

  private lastQueryParams = '';

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly rangeLabel = computed(() => {
    const total = this.total();
    if (!total) return '0 unidades';
    const start = (this.page() - 1) * this.limit() + 1;
    const end = Math.min(start + this.rows().length - 1, total);
    return `${start}–${end} de ${total}`;
  });

  /** Los números salen de la respuesta actual (sin llamadas extra a la API). */
  readonly statItems = computed<StatStripItem[]>(() => {
    const rows = this.rows();
    const partial = this.total() > rows.length;
    const scope = partial ? 'En esta página' : null;
    const busy = rows.filter((t) => !!t.active_shipping_id).length;
    const route = rows.filter((t) => this.isRoute(t)).length;
    const incomplete = rows.filter((t) => !t.carta_porte_ready).length;
    return [
      {
        key: 'all',
        label: 'Unidades',
        count: this.total(),
        meta: this.onlyActive() ? 'Activas' : 'Activas e inactivas',
        clickable: false,
      },
      {
        key: 'free',
        label: 'Disponibles',
        count: rows.length - busy,
        meta: scope ?? 'Sin viaje activo',
        clickable: false,
      },
      {
        key: 'busy',
        label: 'En viaje',
        count: busy,
        meta: scope ?? (route ? `${route} en ruta` : 'Viajes creados o en ruta'),
        clickable: false,
      },
      {
        key: 'cp',
        label: 'Carta porte',
        count: incomplete,
        meta: scope ?? (incomplete ? 'Por completar' : 'Todas completas'),
        tone: incomplete ? 'late' : 'good',
        hint: 'Unidades a las que les faltan datos para timbrar la carta porte',
        clickable: false,
      },
    ];
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const term = this.search().trim();
    if (term) chips.push({ key: 'search', label: `“${term}”` });
    if (!this.onlyActive()) chips.push({ key: 'status', label: 'Incluye inactivas' });
    return chips;
  });

  readonly emptyText = computed(() =>
    this.chips().length ? 'Sin unidades con estos filtros.' : 'Sin unidades. Crea la primera para tu flota.',
  );

  constructor() {
    this.route.queryParams
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        filter((query) => {
          const queryString = JSON.stringify(query);
          if (queryString === this.lastQueryParams) return false;
          this.lastQueryParams = queryString;
          return true;
        }),
        tap((query) => {
          this.search.set(query?.['search'] ?? '');
          const status = query?.['status'];
          this.onlyActive.set(status !== 'inactive' && status !== 'all');
          const page = query?.['page'] ? Number(query['page']) : 1;
          const limit = query?.['limit'] ? Number(query['limit']) : DEFAULT_LIMIT;
          this.page.set(Number.isNaN(page) ? 1 : page);
          this.limit.set(Number.isNaN(limit) ? DEFAULT_LIMIT : limit);
        }),
        switchMap(() => {
          this.loading.set(true);
          return this.branchScope
            .ensureLoaded()
            .pipe(switchMap(() => this.truckService.getTrucks(this.buildQueryParams())));
        }),
      )
      .subscribe({
        next: (res) => this.applyResponse(res),
        error: (err) => this.handleLoadError(err),
      });
  }

  private buildQueryParams() {
    const params: {
      page: number;
      limit: number;
      search?: string;
      status?: TruckStatus;
    } = {
      page: Number.isNaN(this.page()) ? 1 : this.page(),
      limit: Number.isNaN(this.limit()) ? DEFAULT_LIMIT : this.limit(),
    };
    const normalizedSearch = this.search().trim();
    if (normalizedSearch) params.search = normalizedSearch;
    if (this.onlyActive()) params.status = 'active';
    const branchId = this.branchScope.selectedId();
    if (branchId) {
      return { ...params, billing_branch_ids: branchId, assigned_only: '1' };
    }
    return params;
  }

  onBranchChange(id: string): void {
    if (!id || id === this.branchScope.selectedId()) return;
    this.branchScope.setSelected(id);
    this.reload();
  }

  private applyResponse(res: TruckPage): void {
    this.rows.set(res.data ?? []);
    this.total.set(res.total ?? 0);
    if (res.page) this.page.set(res.page);
    if (res.limit) this.limit.set(res.limit);
    this.hasNext.set(res.hasNext ?? res.page < res.totalPages);
    this.loading.set(false);
  }

  private handleLoadError(error: unknown): void {
    console.error('Error loading trucks:', error);
    this.rows.set([]);
    this.total.set(0);
    this.hasNext.set(false);
    this.loading.set(false);
    this.toast.notify({ message: 'Error al cargar camiones', type: 'error', duration: 5000 });
  }

  private syncQuery(extra: Record<string, string | number | undefined> = {}): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: this.page(),
        limit: this.limit(),
        search: this.search() || undefined,
        status: this.onlyActive() ? 'active' : undefined,
        ...extra,
      },
      queryParamsHandling: 'merge',
    });
  }

  goPage(page: number): void {
    this.syncQuery({ page: Math.min(Math.max(1, page), this.pageCount()), limit: this.limit() });
  }

  onSearch(value: string): void {
    const term = (value ?? '').trim();
    if (term === this.search().trim()) return;
    this.search.set(term);
    this.syncQuery({ page: 1, search: term || undefined });
  }

  onOnlyActiveChange(checked: boolean): void {
    this.onlyActive.set(checked);
    this.syncQuery({ page: 1, status: checked ? 'active' : undefined });
  }

  removeChip(key: string): void {
    if (key === 'search') this.onSearch('');
    if (key === 'status') this.onOnlyActiveChange(true);
  }

  clearFilters(): void {
    this.search.set('');
    this.onlyActive.set(true);
    this.syncQuery({ page: 1, search: undefined, status: 'active' });
  }

  openCreate(): void {
    this.openEditor(null);
  }

  openEdit(truck: Truck, event?: Event): void {
    event?.stopPropagation();
    this.openEditor(truck);
  }

  private openEditor(truck: Truck | null): void {
    const ref = this.dialog.open(TruckFormModalComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      disableClose: true,
      data: { truck },
    });
    ref.afterClosed().subscribe((result) => {
      if (result) {
        this.upsertRow(result);
        this.reload();
      }
    });
  }

  deactivate(truck: Truck, event?: Event): void {
    event?.stopPropagation();
    const confirmRef = this.dialog.open(AlertDialogComponent, {
      width: '420px',
      data: {
        type: 'warning',
        title: 'Desactivar camión',
        message: `¿Desactivar «${truck.name}» (${truck.placa})? Seguirá en el historial de envíos.`,
        text_accept: 'Desactivar',
        text_cancel: 'Cancelar',
      },
    });

    confirmRef.afterClosed().subscribe((confirmed) => {
      if (!confirmed) return;
      this.truckService.deleteTruck(truck.id).subscribe({
        next: (res) => {
          this.toast.notify({
            message: res.message || 'Camión desactivado',
            type: 'success',
            duration: 4000,
          });
          this.reload();
        },
        error: (err) => {
          const message =
            err?.error?.message ||
            (err?.status === 404 ? 'No encontrado' : 'No se pudo desactivar el camión');
          this.toast.notify({ message, type: 'error', duration: 6000 });
        },
      });
    });
  }

  private upsertRow(saved: Truck): void {
    this.rows.update((rows) =>
      rows.some((row) => row.id === saved.id)
        ? rows.map((row) => (row.id === saved.id ? { ...row, ...saved } : row))
        : [saved, ...rows],
    );
  }

  private reload(): void {
    this.lastQueryParams = '';
    this.loading.set(true);
    this.truckService
      .getTrucks(this.buildQueryParams())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.applyResponse(res),
        error: (err) => this.handleLoadError(err),
      });
  }

  shippingFolio(truck: Truck): string {
    return truckShippingFolio(truck.active_shipping_id, truck.active_shipping_folio);
  }

  usageTitle(truck: Truck): string {
    return truckUsageTitle(truck);
  }

  isRoute(truck: Truck): boolean {
    return truck.active_shipping_status?.trim().toLowerCase() === 'en ruta';
  }

  usageLabel(truck: Truck): string {
    if (!truck.active_shipping_id) return 'Disponible';
    return this.isRoute(truck) ? 'En ruta' : 'En uso';
  }

  usageTone(truck: Truck): string {
    if (!truck.active_shipping_id) return 'good';
    return this.isRoute(truck) ? 'warn' : 'info';
  }

  openShipping(truck: Truck, event: Event): void {
    event.stopPropagation();
    const shippingId = truck.active_shipping_id;
    if (!shippingId) return;
    const ref = this.dialog.open(ShippingDetailDialogComponent, {
      width: '96vw',
      maxWidth: '1680px',
      maxHeight: '96vh',
      data: { shippingId },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.updated) this.reload();
    });
  }

  getStatusLabel(status: string): string {
    return status === 'active' ? 'Activo' : 'Inactivo';
  }

  cartaPorteTitle(truck: Truck): string {
    if (truck.carta_porte_ready) return 'Puede hacer carta porte. Completa.';
    const missing = (truck.carta_porte_missing ?? []).map((item) => item.trim()).filter(Boolean);
    return missing.length
      ? `Puede hacer carta porte. No completa: ${missing.join('. ')}`
      : 'Puede hacer carta porte. No completa.';
  }

  /** Prefijo razón social + sucursal, p. ej. MAD-CUN. */
  branchMark(truck: Truck): string {
    const fiscal = truck.default_billing_fiscal_prefix?.trim().toUpperCase() || '';
    const branch = truck.default_billing_branch_prefix?.trim().toUpperCase() || '';
    if (fiscal && branch) return `${fiscal}-${branch}`;
    return fiscal || branch;
  }

  branchTitle(truck: Truck): string {
    const name = truck.default_billing_branch_name?.trim();
    if (!name) return 'Sin sucursal';
    const razon = truck.default_billing_razon_social?.trim();
    const mark = this.branchMark(truck);
    const place = [razon, name].filter(Boolean).join(' · ');
    return mark ? `${place} (${mark})` : place;
  }

  /** Línea gris bajo el nombre: año, serie y GPS. */
  unitDetail(truck: Truck): string {
    return [truck.anio?.trim(), truck.serial_number?.trim(), truck.gps_unit_name?.trim() && `GPS ${truck.gps_unit_name.trim()}`]
      .filter(Boolean)
      .join(' · ');
  }

  /** Meta de la tarjeta móvil: sucursal, año/serie y conductor del viaje. */
  cardMeta(truck: Truck): string {
    const name = truck.default_billing_branch_name?.trim();
    const mark = name ? this.branchMark(truck) : '';
    const branch = name ? (mark ? `${name} (${mark})` : name) : 'Sin sucursal';
    const driver = truck.active_shipping_id ? truck.active_shipping_driver_name?.trim() : '';
    return [branch, truck.anio?.trim(), driver]
      .filter(Boolean)
      .join(' · ');
  }
}
