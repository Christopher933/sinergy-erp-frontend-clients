import { Component, OnDestroy, TemplateRef, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Subject, filter, switchMap, takeUntil, tap } from 'rxjs';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import {
  IDatatableConfig,
  IPaginationEvent,
} from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { TRUCK_PERMISSIONS } from '../../config/permissions.config';
import { ShippingDetailDialogComponent } from '../../components/shipping-detail-dialog/shipping-detail-dialog.component';
import {
  Truck,
  TruckStatus,
  truckShippingFolio,
  truckUsageTitle,
} from '../../models/truck.model';
import { TruckService } from '../../services/truck.service';
import { LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';
import { TruckFormModalComponent } from '../../components/truck-form-modal/truck-form-modal.component';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-trucks-list',
  standalone: true,
  imports: [
    CommonModule,
    DatatableWrapperComponent,
    FilterClearButtonComponent,
    HasPermissionDirective,
  ],
  templateUrl: './trucks-list.component.html',
  styleUrl: './trucks-list.component.scss',
})
export class TrucksListComponent implements OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;

  readonly permissions = TRUCK_PERMISSIONS;

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: '', prop: 'photo', sortable: false, canAutoResize: false, width: 56 },
      { name: 'Nombre', prop: 'name', sortable: false, canAutoResize: true, width: 200 },
      { name: 'Placa', prop: 'placa', sortable: false, canAutoResize: true, width: 120 },
      { name: 'Sucursal', prop: 'branch', sortable: false, canAutoResize: true, width: 180 },
      {
        name: 'CP',
        prop: 'carta_porte',
        sortable: false,
        canAutoResize: true,
        width: 130,
        headerTitle: 'Puede hacer carta porte',
      },
      { name: 'Uso', prop: 'usage', sortable: false, canAutoResize: false, width: 176 },
      { name: 'Estado', prop: 'status', sortable: false, canAutoResize: true, width: 100 },
      { name: 'Acciones', prop: 'actions', sortable: false, canAutoResize: true, width: 200 },
    ],
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin unidades', subtitle: 'Crea la primera para tu flota' },
    columnMode: 'force',
    reorderable: false,
  });

  search = '';
  onlyActive = true;
  private destroy$ = new Subject<void>();
  private searchTimer?: ReturnType<typeof setTimeout>;
  private lastQueryParams = '';

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private truckService: TruckService,
    readonly branchScope: LogisticsBranchScopeService,
    private dialog: MatDialog,
    private toast: ToastService
  ) {
    this.route.queryParams
      .pipe(
        takeUntil(this.destroy$),
        filter((query) => {
          const queryString = JSON.stringify(query);
          if (queryString === this.lastQueryParams) return false;
          this.lastQueryParams = queryString;
          return true;
        }),
        tap((query) => {
          this.search = query?.['search'] ?? '';
          const status = query?.['status'];
          this.onlyActive = status !== 'inactive' && status !== 'all';
          const page = query?.['page'] ? Number(query['page']) : 1;
          const limit = query?.['limit'] ? Number(query['limit']) : 20;
          this.table_config.update((c) => ({
            ...c,
            page: Number.isNaN(page) ? 1 : page,
            limit: Number.isNaN(limit) ? 20 : limit,
          }));
        }),
        switchMap(() => {
          this.table_config.update((c) => ({ ...c, loading: true }));
          return this.branchScope.ensureLoaded().pipe(
            switchMap(() => this.truckService.getTrucks(this.buildQueryParams())),
          );
        })
      )
      .subscribe({
        next: (res) => this.applyResponse(res),
        error: (err) => this.handleLoadError(err),
      });
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
    this.destroy$.next();
    this.destroy$.complete();
  }

  private buildQueryParams() {
    const config = this.table_config();
    const params: {
      page: number;
      limit: number;
      search?: string;
      status?: TruckStatus;
    } = {
      page: Number.isNaN(config.page) ? 1 : config.page,
      limit: Number.isNaN(config.limit) ? 20 : config.limit,
    };
    const normalizedSearch = this.search?.trim();
    if (normalizedSearch) params.search = normalizedSearch;
    if (this.onlyActive) params.status = 'active';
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

  private applyResponse(res: {
    data: Truck[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
  }): void {
    this.table_config.update((c) => ({
      ...c,
      rows: res.data ?? [],
      totalResults: res.total ?? 0,
      page: res.page ?? c.page,
      limit: res.limit ?? c.limit,
      hasNext: res.hasNext ?? res.page < res.totalPages,
      loading: false,
    }));
  }

  private handleLoadError(error: unknown): void {
    console.error('Error loading trucks:', error);
    this.table_config.update((c) => ({
      ...c,
      rows: [],
      totalResults: 0,
      hasNext: false,
      loading: false,
    }));
    this.toast.notify({ message: 'Error al cargar camiones', type: 'error', duration: 5000 });
  }

  private syncQuery(extra: Record<string, string | number | undefined> = {}): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: this.table_config().page,
        limit: this.table_config().limit,
        search: this.search || undefined,
        status: this.onlyActive ? 'active' : undefined,
        ...extra,
      },
      queryParamsHandling: 'merge',
    });
  }

  onPageChange(event: IPaginationEvent): void {
    this.syncQuery({ page: event.page, limit: event.limit });
  }

  onSearchInput(value: string): void {
    this.search = value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.syncQuery({ page: 1, search: value.trim() || undefined });
    }, 400);
  }

  onOnlyActiveChange(checked: boolean): void {
    this.onlyActive = checked;
    this.syncQuery({ page: 1, status: checked ? 'active' : undefined });
  }

  get hasActiveFilters(): boolean {
    return !!this.search?.trim() || !this.onlyActive;
  }

  clearFilters(): void {
    this.search = '';
    this.onlyActive = true;
    this.syncQuery({ page: 1, search: undefined, status: 'active' });
  }

  openCreate(): void {
    const ref = this.dialog.open(TruckFormModalComponent, {
      width: '700px',
      maxWidth: '95vw',
      disableClose: true,
      data: { truck: null },
    });
    ref.afterClosed().subscribe((result) => {
      if (result) {
        this.upsertRow(result);
        this.reload();
      }
    });
  }

  openEdit(truck: Truck, event?: Event): void {
    event?.stopPropagation();
    const ref = this.dialog.open(TruckFormModalComponent, {
      width: '700px',
      maxWidth: '95vw',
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
    this.table_config.update((c) => {
      const rows = (c.rows as Truck[]) ?? [];
      const exists = rows.some((row) => row.id === saved.id);
      return {
        ...c,
        rows: exists
          ? rows.map((row) => (row.id === saved.id ? { ...row, ...saved } : row))
          : [saved, ...rows],
      };
    });
  }

  private reload(): void {
    this.lastQueryParams = '';
    this.table_config.update((c) => ({ ...c, loading: true }));
    this.truckService
      .getTrucks(this.buildQueryParams())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => this.applyResponse(res),
        error: (err) => this.handleLoadError(err),
      });
  }

  shippingFolio(truck: Truck): string {
    return truckShippingFolio(truck.active_shipping_id);
  }

  usageTitle(truck: Truck): string {
    return truckUsageTitle(truck);
  }

  isRoute(truck: Truck): boolean {
    return truck.active_shipping_status?.trim().toLowerCase() === 'en ruta';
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

  getStatusClass(status: string): string {
    return status === 'active'
      ? 'dt-status-pill dt-status-pill--success'
      : 'dt-status-pill dt-status-pill--neutral';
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
}
