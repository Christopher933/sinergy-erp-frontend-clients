import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  TemplateRef,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { Download, LucideAngularModule, Plus } from 'lucide-angular';
import { VendorService } from '../../services/vendor.service';
import { Vendor, VendorQueryParams, VendorType } from '../../models/vendor.model';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import {
  IColumn,
  IDatatableConfig,
  IPaginationEvent,
} from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { VendorDetailModalComponent, VENDOR_FORM_DIALOG_CONFIG } from '../vendor-detail-modal/vendor-detail-modal.component';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
} from '../../../../core/components/list-page';
import {
  VendorExportDialogComponent,
  VendorExportDialogResult,
} from '../vendor-export-dialog/vendor-export-dialog.component';
import { ToastService } from '../../../../core/services/toast.service';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { SETTINGS_PERMISSIONS } from '../../config/permissions.config';
import { vendorCompanyName, VENDOR_MATCH_REASON_LABELS } from '../../utils/vendor-profile.util';

@Component({
  selector: 'app-vendor-list',
  standalone: true,
  imports: [
    CommonModule,
    DatatableWrapperComponent,
    SearchComponent,
    HasPermissionDirective,
    PageHeaderComponent,
    FilterChipsComponent,
    EmptyStageComponent,
    LucideAngularModule,
  ],
  templateUrl: './vendor-list.component.html',
  styleUrl: './vendor-list.component.scss',
})
export class VendorListComponent implements AfterViewInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;

  readonly Plus = Plus;
  readonly Download = Download;
  readonly Math = Math;

  readonly vendorDeletePermission = SETTINGS_PERMISSIONS.vendors.delete;
  readonly vendorCompanyName = vendorCompanyName;

  /** Columnas opcionales: se ocultan en este orden cuando la tabla no cabe; su dato pasa a otra celda. */
  private static readonly COLLAPSE_ORDER = ['location', 'looks_similar', 'profile_completeness', 'vendor_type'];

  private static readonly ALL_COLUMNS: IColumn[] = [
    { name: 'Proveedor', prop: 'company_name', sortable: true, canAutoResize: true, width: 240 },
    { name: 'Tipo', prop: 'vendor_type', sortable: true, canAutoResize: true, width: 105 },
    { name: 'Ubicación', prop: 'location', sortable: false, canAutoResize: true, width: 160 },
    { name: 'Ficha', prop: 'profile_completeness', sortable: false, canAutoResize: true, width: 115 },
    { name: 'Similar', prop: 'looks_similar', sortable: false, canAutoResize: true, width: 100 },
    { name: 'Estado', prop: 'status', sortable: true, canAutoResize: true, width: 100 },
    { name: '', prop: 'actions', sortable: false, canAutoResize: false, width: 80 },
  ];

  /** Las celdas renderizadas salen más anchas que el ancho configurado (padding, etiquetas). */
  private static readonly RENDER_SLACK = 1.14;

  private readonly host = inject(ElementRef<HTMLElement>);
  private resizeObserver?: ResizeObserver;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: VendorListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron proveedores' },
    columnMode: 'force',
    reorderable: false,
  });

  readonly search = signal('');
  readonly vendorTypeFilter = signal<VendorType | ''>('');
  readonly similarOnly = signal(false);

  readonly vendorTypeFilterOptions: { value: VendorType | ''; label: string }[] = [
    { value: '', label: 'Todos los tipos' },
    { value: 'NATIONAL', label: 'Nacional (México)' },
    { value: 'INTERNATIONAL', label: 'Internacional' },
  ];

  readonly activeChips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const term = this.search().trim();
    if (term) chips.push({ key: 'search', label: `Búsqueda: ${term}` });
    const type = this.vendorTypeFilter();
    if (type) chips.push({ key: 'vendor_type', label: this.getVendorTypeLabel(type) });
    if (this.similarOnly()) chips.push({ key: 'similar_only', label: 'Solo parecidos' });
    return chips;
  });

  readonly totalPages = computed(() => {
    const config = this.table_config();
    return Math.max(1, Math.ceil((config.totalResults ?? 0) / (config.limit || 20)));
  });

  private destroy$ = new Subject<void>();
  private lastQueryParams = '';

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private vendorService: VendorService,
    private dialog: MatDialog,
    private toast: ToastService,
  ) {
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe((query) => {
      const queryString = JSON.stringify(query);
      if (queryString === this.lastQueryParams) {
        return;
      }
      this.lastQueryParams = queryString;

      this.search.set(query?.['search'] ?? '');
      const type = query?.['vendor_type'];
      this.vendorTypeFilter.set(type === 'NATIONAL' || type === 'INTERNATIONAL' ? type : '');
      this.similarOnly.set(query?.['similar_only'] === 'true' || query?.['similar_only'] === true);

      const page = query?.['page'] ? Number(query['page']) : 1;
      const limit = query?.['limit'] ? Number(query['limit']) : 20;

      this.table_config.update((c) => ({
        ...c,
        page: Number.isNaN(page) ? 1 : page,
        limit: Number.isNaN(limit) ? 20 : limit,
      }));

      this.loadVendors();
    });
  }

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector('.list-body') as HTMLElement | null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => this.fitColumns(body.clientWidth));
    this.resizeObserver.observe(body);
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
    this.destroy$.next();
    this.destroy$.complete();
  }

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  private fitColumns(available: number): void {
    if (!available) return;
    const hidden = new Set<string>();
    const widthOf = () =>
      VendorListComponent.ALL_COLUMNS
        .filter((column) => !hidden.has(column.prop))
        .reduce((sum, column) => sum + (column.width ?? 0), 0) * VendorListComponent.RENDER_SLACK;
    for (const prop of VendorListComponent.COLLAPSE_ORDER) {
      if (widthOf() <= available - 24) break;
      hidden.add(prop);
    }
    const current = this.hiddenColumns();
    if (hidden.size === current.size && [...hidden].every((prop) => current.has(prop))) return;
    this.hiddenColumns.set(hidden);
    this.table_config.update((config) => ({
      ...config,
      columns: VendorListComponent.ALL_COLUMNS.filter((column) => !hidden.has(column.prop)),
    }));
  }

  loadVendors() {
    this.table_config.update((c) => ({ ...c, loading: true }));
    const config = this.table_config();
    const page = Number.isNaN(config.page) ? 1 : config.page;
    const limit = Number.isNaN(config.limit) ? 20 : config.limit;

    const params: VendorQueryParams = { page, limit };
    const term = this.search().trim();
    if (term) {
      params.search = term;
    }
    if (this.vendorTypeFilter()) {
      params.vendor_type = this.vendorTypeFilter() as VendorType;
    }
    if (this.similarOnly()) {
      params.similar_only = true;
    }

    this.vendorService.getVendors(params).subscribe({
      next: (res) => {
        this.table_config.update((c) => ({
          ...c,
          rows: res.data,
          totalResults: res.total,
          hasNext: res.hasNext ?? false,
          loading: false,
        }));
      },
      error: (error) => {
        console.error('Error loading vendors:', error);
        this.table_config.update((c) => ({ ...c, loading: false }));
      },
    });
  }

  onPageChange(event: IPaginationEvent) {
    this.navigateFilters({ page: event.page, limit: event.limit });
  }

  goToPage(page: number): void {
    const config = this.table_config();
    this.onPageChange({ page, limit: config.limit ?? 20 });
  }

  onSearchChange(searchTerm: string) {
    this.search.set(searchTerm);
    this.navigateFilters({ page: 1, search: searchTerm || undefined });
  }

  clearFilters(): void {
    this.vendorTypeFilter.set('');
    this.similarOnly.set(false);
    this.search.set('');
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: 1,
        search: null,
        vendor_type: null,
        similar_only: null,
      },
      queryParamsHandling: 'merge',
    });
  }

  removeChip(key: string): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: 1, [key]: null },
      queryParamsHandling: 'merge',
    });
  }

  onVendorTypeFilterChange(value: string): void {
    const vendorType = value === 'NATIONAL' || value === 'INTERNATIONAL' ? value : '';
    this.navigateFilters({ page: 1, vendor_type: vendorType || undefined });
  }

  toggleSimilarOnly(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: 1,
        similar_only: this.similarOnly() ? null : 'true',
      },
      queryParamsHandling: 'merge',
    });
  }

  private navigateFilters(extra: Record<string, string | number | undefined>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: this.search() || undefined,
        vendor_type: this.vendorTypeFilter() || undefined,
        similar_only: this.similarOnly() ? 'true' : undefined,
        ...extra,
      },
      queryParamsHandling: 'merge',
    });
  }

  openCreateVendorModal() {
    const dialogRef = this.dialog.open(VendorDetailModalComponent, {
      ...VENDOR_FORM_DIALOG_CONFIG,
      data: { vendor: null },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.loadVendors();
      }
    });
  }

  viewDetail(event: { data: Vendor }) {
    const vendor = event.data;
    const dialogRef = this.dialog.open(VendorDetailModalComponent, {
      ...VENDOR_FORM_DIALOG_CONFIG,
      data: { vendor },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.loadVendors();
      }
    });
  }

  statusTone(status: string): 'good' | 'neutral' {
    return status === 'active' ? 'good' : 'neutral';
  }

  getStatusLabel(status: string): string {
    return status === 'active' ? 'Activo' : 'Inactivo';
  }

  getVendorTypeLabel(type?: string): string {
    return type === 'INTERNATIONAL' ? 'Internacional' : 'Nacional';
  }

  completenessLevel(value?: number): 'high' | 'mid' | 'low' {
    const percent = Number(value) || 0;
    if (percent >= 80) return 'high';
    if (percent >= 50) return 'mid';
    return 'low';
  }

  /** Ciudad, estado (y país si es internacional). Vacío si no hay datos. */
  getLocation(vendor: Vendor): string {
    const parts = [vendor.city, vendor.state];
    if (vendor.vendor_type === 'INTERNATIONAL') {
      parts.push(vendor.country);
    }
    return parts.map((part) => part?.trim()).filter(Boolean).join(', ');
  }

  /** Línea secundaria del proveedor: ID fiscal + lo que haya colapsado de otras columnas. */
  nameSubline(vendor: Vendor): string {
    const parts: string[] = [];
    if (!this.showColumn('vendor_type')) {
      parts.push(this.getVendorTypeLabel(vendor.vendor_type));
    }
    const fiscal = this.getFiscalId(vendor);
    parts.push(fiscal === '—' ? 'Sin ID fiscal' : fiscal);
    if (!this.showColumn('location')) {
      const location = this.getLocation(vendor);
      if (location) parts.push(location);
    }
    return parts.join(' · ');
  }

  /** Línea gris de la tarjeta móvil: tipo · ubicación · aviso de parecido. */
  cardMeta(vendor: Vendor): string {
    const parts = [this.getVendorTypeLabel(vendor.vendor_type)];
    const location = this.getLocation(vendor);
    if (location) parts.push(location);
    if (vendor.looks_similar) parts.push('Parecido a otro');
    return parts.join(' · ');
  }

  similarLabel(vendor: Vendor): string {
    if (!vendor.looks_similar) {
      return '';
    }
    const names = (vendor.similar_vendors ?? [])
      .map((item) => vendorCompanyName(item))
      .filter(Boolean);
    const reasons = (vendor.similar_vendors ?? [])
      .flatMap((item) => item.match_reasons ?? [])
      .map((reason) => VENDOR_MATCH_REASON_LABELS[reason])
      .filter(Boolean);
    const uniqueReasons = [...new Set(reasons)];
    const who = names.length ? names.join(', ') : 'otro proveedor';
    const why = uniqueReasons.length ? ` (${uniqueReasons.join(', ')})` : '';
    return `Parecido a ${who}${why}`;
  }

  openExportModal(): void {
    const vendorType = this.vendorTypeFilter();
    this.dialog
      .open(VendorExportDialogComponent, {
        width: '420px',
        maxWidth: '100vw',
        panelClass: ['stm-modal-panel', 'stm-modal-panel--compact'],
        autoFocus: false,
        data: {
          search: this.search().trim() || undefined,
          vendor_type: vendorType || undefined,
          vendor_type_label: vendorType ? this.getVendorTypeLabel(vendorType) : undefined,
        },
      })
      .afterClosed()
      .subscribe((result: VendorExportDialogResult | undefined) => {
        if (result?.downloaded) {
          this.toast.success('Reporte descargado');
        }
      });
  }

  getFiscalId(vendor: Vendor): string {
    if (vendor.vendor_type === 'INTERNATIONAL') {
      return vendor.tax_id || '—';
    }
    return vendor.rfc || '—';
  }

  deleteVendor(vendor: Vendor, event: Event) {
    event.stopPropagation();

    const similarName = vendorCompanyName(vendor.similar_vendors?.[0]);
    const label = vendorCompanyName(vendor) || 'este proveedor';
    const message = similarName
      ? `¿Eliminar "${label}"? Si tiene compras, se conservarán en "${similarName}".`
      : `¿Eliminar "${label}"? Si tiene compras y no hay otro parecido, se desactivará para conservar el historial.`;

    const dialogRef = this.dialog.open(AlertDialogComponent, {
      width: '400px',
      data: {
        title: 'Eliminar proveedor',
        message,
        text_accept: 'Eliminar',
        text_cancel: 'Cancelar',
        type: 'danger',
      },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }

      this.vendorService.deleteVendor(vendor.id).subscribe({
        next: (response) => {
          const text = response?.message || 'Proveedor eliminado correctamente';
          if (response?.action === 'deactivated') {
            this.toast.success(text);
          } else {
            this.toast.notify({ message: text, type: 'success', duration: 4000 });
          }
          this.loadVendors();
        },
        error: (error) => {
          this.toast.notify({
            message: error.error?.message || 'Error al eliminar proveedor',
            type: 'error',
            duration: 5000,
          });
        },
      });
    });
  }
}
