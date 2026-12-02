import { Component, OnInit, TemplateRef, ViewChild, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, forkJoin, of } from 'rxjs';
import { LucideAngularModule, Plus } from 'lucide-angular';
import { FiscalConfigurationService } from '../../services/fiscal-configuration.service';
import { BranchService } from '../../services/branch.service';
import { FiscalConfiguration, FISCAL_REGIMES } from '../../models/fiscal-configuration.model';
import { Branch } from '../../models/branch.model';
import { getFinkokRegistrationStatusLabel } from '../../models/finkok-configuration.model';
import { isBrandHex } from '../../../../core/brand/brand-nav-colors';
import { FiscalConfigurationModalComponent } from '../fiscal-configuration-modal/fiscal-configuration-modal.component';
import { FinkokIntegrationPanelComponent } from '../finkok-integration-panel/finkok-integration-panel.component';
import { CustomSnackbarComponent } from '../../../../core/components/custom-snackbar/custom-snackbar.component';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig, IPaginationEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';

/** Fila de la lista: razón social + datos derivados de lo ya cargado (sin llamadas extra). */
type FiscalRow = FiscalConfiguration & {
  branches_count: number;
  warehouses_count: number;
  branch_names: string[];
  branch_cities: string[];
};

type CsdState = 'ready' | 'partial' | 'missing';
type QuickFilter = 'no_csd' | 'finkok_pending';
type StatusFilter = '' | 'active' | 'inactive';

/**
 * Razones sociales (estructura base: src/app/core/docs/UI_LIST_PAGE_STANDARD.md).
 * Tabla densa desde 1280px y tarjetas .lp-card abajo. La búsqueda y los filtros rápidos
 * trabajan sobre lo ya cargado (el API no tiene búsqueda).
 */
@Component({
  selector: 'app-fiscal-configuration-list',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    DatatableWrapperComponent,
    FinkokIntegrationPanelComponent,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    SearchComponent,
    EmptyStageComponent,
    FilterClearButtonComponent,
  ],
  templateUrl: './fiscal-configuration-list.component.html',
  styleUrl: './fiscal-configuration-list.component.scss',
})
export class FiscalConfigurationListComponent implements OnInit {
  @ViewChild('tableTemplate', { static: true }) tableTemplate!: TemplateRef<unknown>;

  readonly Plus = Plus;

  readonly tabs = [
    { id: 'razones-sociales', title: 'Razones sociales' },
    { id: 'finkok', title: 'Integración Finkok' },
  ];

  readonly activeTab = signal<'razones-sociales' | 'finkok'>('razones-sociales');
  readonly search = signal('');
  readonly quickFilter = signal<QuickFilter | null>(null);
  readonly statusFilter = signal<StatusFilter>('');
  readonly statusOptions: Array<{ value: StatusFilter; label: string }> = [
    { value: '', label: 'Todos los estados' },
    { value: 'active', label: 'Activas' },
    { value: 'inactive', label: 'Inactivas' },
  ];
  private readonly allRows = signal<FiscalRow[]>([]);

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Razón social', prop: 'razon_social', sortable: true, canAutoResize: true, width: 260 },
      { name: 'RFC', prop: 'rfc', sortable: false, canAutoResize: true, width: 130 },
      { name: 'Serie', prop: 'prefix', sortable: false, canAutoResize: true, width: 80 },
      { name: 'Sucursales', prop: 'branches_count', sortable: false, canAutoResize: true, width: 190 },
      { name: 'Sello digital', prop: 'digital_seal', sortable: false, canAutoResize: true, width: 120 },
      { name: 'Timbrado', prop: 'finkok_registration_status', sortable: false, canAutoResize: true, width: 150 },
      { name: 'Vigencia cotiz.', prop: 'quotation_expiration_days', sortable: false, canAutoResize: true, width: 100 },
      { name: 'Estado', prop: 'status', sortable: true, canAutoResize: true, width: 90 },
      { name: '', prop: 'go', sortable: false, canAutoResize: false, width: 36 },
    ],
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron razones sociales' },
    columnMode: 'force',
    reorderable: false,
  });

  /** Conteos con lo cargado: razones, activas, sucursales/almacenes, sin sello y timbrado pendiente. */
  readonly stats = computed<StatStripItem[]>(() => {
    const rows = this.allRows();
    const active = rows.filter((r) => r.status === 'active').length;
    const branches = rows.reduce((sum, r) => sum + r.branches_count, 0);
    const warehouses = rows.reduce((sum, r) => sum + r.warehouses_count, 0);
    const noCsd = rows.filter((r) => this.csdState(r) !== 'ready').length;
    const pending = rows.filter((r) => r.finkok_registration_status !== 'registered').length;
    return [
      { key: null, label: 'Razones sociales', count: rows.length, meta: `${active} activas` },
      {
        key: 'branches',
        label: 'Sucursales',
        count: branches,
        meta: warehouses ? `${warehouses} almacenes` : 'Sin almacenes',
        clickable: false,
      },
      {
        key: 'no_csd',
        label: 'Sin sello digital',
        count: noCsd,
        meta: noCsd ? 'Falta .cer, .key o contraseña' : 'Todas listas',
        tone: noCsd ? 'late' : 'good',
      },
      {
        key: 'finkok_pending',
        label: 'Timbrado pendiente',
        count: pending,
        meta: pending ? 'Sin registrar en Finkok' : 'Todas registradas',
        tone: pending ? 'late' : 'good',
      },
    ];
  });

  /** Filas visibles tras búsqueda y filtro rápido. */
  readonly rows = computed<FiscalRow[]>(() => {
    const term = this.normalize(this.search());
    const filter = this.quickFilter();
    const status = this.statusFilter();
    return this.allRows().filter((row) => {
      if (status === 'active' && row.status !== 'active') return false;
      if (status === 'inactive' && row.status === 'active') return false;
      if (filter === 'no_csd' && this.csdState(row) === 'ready') return false;
      if (filter === 'finkok_pending' && row.finkok_registration_status === 'registered') return false;
      if (!term) return true;
      const haystack = this.normalize(
        [row.razon_social, row.rfc, row.prefix, ...row.branch_names, ...row.branch_cities].join(' '),
      );
      return haystack.includes(term);
    });
  });

  readonly activeChips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const term = this.search().trim();
    if (term) chips.push({ key: 'search', label: `Búsqueda: ${term}` });
    const filter = this.quickFilter();
    if (filter) chips.push({ key: 'quick', label: this.quickFilterLabel(filter) });
    const status = this.statusFilter();
    if (status) chips.push({ key: 'status', label: status === 'active' ? 'Activas' : 'Inactivas' });
    return chips;
  });

  readonly totalPages = computed(() => {
    const c = this.table_config();
    return Math.max(1, Math.ceil((c.totalResults ?? 0) / (c.limit || 20)));
  });

  constructor(
    private fiscalConfigService: FiscalConfigurationService,
    private branchService: BranchService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const nextTab = params.get('tab');
      if (nextTab === 'finkok') {
        this.activeTab.set('finkok');
      } else if (nextTab === 'razones-sociales' || !nextTab) {
        this.activeTab.set('razones-sociales');
      }
    });

    this.loadFiscalConfigurations();
  }

  onTabChange(tabId: string): void {
    this.activeTab.set(tabId === 'finkok' ? 'finkok' : 'razones-sociales');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tabId === 'razones-sociales' ? null : tabId },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  loadFiscalConfigurations(): void {
    this.table_config.update((c) => ({ ...c, loading: true }));

    forkJoin({
      response: this.fiscalConfigService.listFiscalConfigurations({
        page: this.table_config().page,
        limit: this.table_config().limit,
      }),
      branches: this.branchService.getAllBranches().pipe(catchError(() => of([] as Branch[]))),
    }).subscribe({
      next: ({ response, branches }) => {
        const byFiscal = new Map<string, Branch[]>();
        for (const branch of branches) {
          const fiscalId =
            branch.fiscal_configuration_id ||
            (branch as { fiscal_configuration?: { id?: string } }).fiscal_configuration?.id;
          if (!fiscalId) continue;
          const list = byFiscal.get(fiscalId) ?? [];
          list.push(branch);
          byFiscal.set(fiscalId, list);
        }

        const rows: FiscalRow[] = (response.data ?? []).map((item) => {
          const own = byFiscal.get(item.id) ?? [];
          return {
            ...item,
            branches_count: this.resolveBranchCount(item, own.length),
            warehouses_count: own.reduce((sum, b) => sum + this.branchWarehouses(b), 0),
            branch_names: own.map((b) => String(b.name || b.code || b.display_name || '').trim()).filter(Boolean),
            branch_cities: Array.from(new Set(own.map((b) => String(b.city || '').trim()).filter(Boolean))),
          };
        });

        this.allRows.set(rows);
        this.table_config.update((c) => ({
          ...c,
          rows: this.rows(),
          totalResults: response.total,
          loading: false,
          hasNext: rows.length === c.limit,
        }));
      },
      error: () => {
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: 'Error al cargar razones sociales', type: 'error' },
          duration: 3000,
        });
        this.table_config.update((c) => ({ ...c, loading: false }));
      },
    });
  }

  // ---------- Filtros (sobre lo cargado) ----------
  onSearchChange(term: string): void {
    this.search.set(term ?? '');
    this.syncRows();
  }

  applyQuickFilter(key: string | null): void {
    const next = key === 'no_csd' || key === 'finkok_pending' ? key : null;
    this.quickFilter.set(this.quickFilter() === next ? null : next);
    this.syncRows();
  }

  removeChip(key: string): void {
    if (key === 'search') this.search.set('');
    if (key === 'quick') this.quickFilter.set(null);
    if (key === 'status') this.statusFilter.set('');
    this.syncRows();
  }

  clearFilters(): void {
    this.search.set('');
    this.quickFilter.set(null);
    this.statusFilter.set('');
    this.syncRows();
  }

  onStatusFilterChange(value: string): void {
    this.statusFilter.set(value === 'active' || value === 'inactive' ? value : '');
    this.syncRows();
  }

  private syncRows(): void {
    this.table_config.update((c) => ({ ...c, rows: this.rows() }));
  }

  private quickFilterLabel(filter: QuickFilter): string {
    switch (filter) {
      case 'no_csd':
        return 'Sin sello digital';
      case 'finkok_pending':
        return 'Timbrado pendiente';
    }
  }

  // ---------- Paginación ----------
  onPageChange(event: IPaginationEvent): void {
    this.table_config.update((c) => ({ ...c, page: event.page, limit: event.limit }));
    this.loadFiscalConfigurations();
  }

  goToPage(page: number): void {
    if (page < 1) return;
    this.table_config.update((c) => ({ ...c, page }));
    this.loadFiscalConfigurations();
  }

  // ---------- Modales ----------
  openCreateDialog(): void {
    const dialogRef = this.dialog.open(FiscalConfigurationModalComponent, {
      width: '920px',
      maxWidth: '96vw',
      data: { fiscalConfig: null },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.table_config.update((c) => ({ ...c, page: 1 }));
        this.loadFiscalConfigurations();
      }
    });
  }

  openEditDialog(config: FiscalConfiguration): void {
    const dialogRef = this.dialog.open(FiscalConfigurationModalComponent, {
      width: '920px',
      maxWidth: '96vw',
      data: { fiscalConfig: config },
    });

    dialogRef.afterClosed().subscribe(() => {
      this.loadFiscalConfigurations();
    });
  }

  // ---------- Datos de la fila ----------
  getBranchCount(item: FiscalRow): number {
    return item.branches_count ?? 0;
  }

  private resolveBranchCount(item: FiscalConfiguration, fallback: number): number {
    if (item.branches_count != null) return Number(item.branches_count) || 0;
    if (item.branch_count != null) return Number(item.branch_count) || 0;
    if (Array.isArray(item.branches)) return item.branches.length;
    return fallback;
  }

  private branchWarehouses(branch: Branch): number {
    if (branch.warehouses_count != null) return Number(branch.warehouses_count) || 0;
    return Array.isArray(branch.warehouses) ? branch.warehouses.length : 0;
  }

  branchSummary(item: FiscalRow): string {
    const parts: string[] = [];
    if (item.warehouses_count) {
      parts.push(`${item.warehouses_count} ${item.warehouses_count === 1 ? 'almacén' : 'almacenes'}`);
    }
    if (item.branch_names.length) {
      const names = item.branch_names.slice(0, 2).join(', ');
      parts.push(item.branch_names.length > 2 ? `${names} +${item.branch_names.length - 2}` : names);
    }
    return parts.join(' · ');
  }

  branchCountLabel(item: FiscalRow): string {
    const n = item.branches_count;
    const branches = `${n} ${n === 1 ? 'sucursal' : 'sucursales'}`;
    if (!item.warehouses_count) return branches;
    const w = item.warehouses_count;
    return `${branches} · ${w} ${w === 1 ? 'almacén' : 'almacenes'}`;
  }

  regimeLabel(item: FiscalConfiguration): string {
    const code = String(item.fiscal_regime || '').trim();
    if (!code) return item.persona_type || 'Sin régimen';
    const regime = FISCAL_REGIMES.find((r) => r.id === code);
    const name = regime ? regime.name.replace(/^\d+\s*-\s*/, '') : '';
    return name ? `${code} · ${name}` : code;
  }

  csdState(item: FiscalConfiguration): CsdState {
    const has = (flag: unknown, value: unknown) =>
      flag === true || flag === 1 || (typeof value === 'string' && value.trim().length > 0);
    const parts = [
      has(item.has_digital_seal, item.digital_seal),
      has(item.has_private_key, item.private_key),
      has(item.has_digital_seal_password, item.digital_seal_password),
    ];
    const count = parts.filter(Boolean).length;
    if (count === 3) return 'ready';
    return count === 0 ? 'missing' : 'partial';
  }

  csdLabel(item: FiscalConfiguration): string {
    const state = this.csdState(item);
    if (state === 'ready') return 'CSD listo';
    return state === 'partial' ? 'CSD incompleto' : 'Sin CSD';
  }

  csdTone(item: FiscalConfiguration): string {
    const state = this.csdState(item);
    if (state === 'ready') return 'good';
    return state === 'partial' ? 'warn' : 'bad';
  }

  finkokLabel(item: FiscalConfiguration): string {
    return getFinkokRegistrationStatusLabel(item.finkok_registration_status as never);
  }

  finkokTone(item: FiscalConfiguration): string {
    const status = item.finkok_registration_status;
    if (status === 'registered') return 'good';
    if (status === 'failed') return 'bad';
    return 'neutral';
  }

  statusTone(status: string): string {
    return status === 'active' ? 'good' : 'neutral';
  }

  getStatusLabel(status: string): string {
    return status === 'active' ? 'Activa' : 'Inactiva';
  }

  cardMeta(item: FiscalRow): string {
    const parts: string[] = [];
    if (item.branch_cities.length) parts.push(item.branch_cities.slice(0, 2).join(', '));
    parts.push(item.prefix ? `Serie ${item.prefix}` : 'Sin serie');
    parts.push(this.finkokLabel(item));
    return parts.join(' · ');
  }

  menuMarks(item: FiscalConfiguration): Array<{ label: string; title: string; color: string | null }> {
    const marks: Array<{ label: string; title: string; color: string | null }> = [];
    if (this.isOn(item.use_as_system_logo)) {
      marks.push({
        label: 'Plantilla',
        title: 'Esta razón social define el diseño del menú',
        color: this.swatch(item.brand_color_start),
      });
    }
    const sales = this.swatch(item.pos_sales_bar_color);
    if (sales) {
      marks.push({ label: 'Ventas', title: 'Color de la barra de POS Ventas', color: sales });
    }
    const cash = this.swatch(item.pos_cash_bar_color);
    if (cash) {
      marks.push({ label: 'Caja', title: 'Color de la barra de POS Caja', color: cash });
    }
    return marks;
  }

  private isOn(value: unknown): boolean {
    return value === true || value === 1 || value === '1' || value === 'true';
  }

  private swatch(value: string | null | undefined): string | null {
    return isBrandHex(value) ? String(value).toLowerCase() : null;
  }

  expirationLabel(item: FiscalConfiguration): string {
    const days = Number(item.quotation_expiration_days);
    if (!Number.isFinite(days) || days <= 0) {
      return '—';
    }
    return `${Math.trunc(days)} d`;
  }

  private normalize(value: string): string {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .trim();
  }
}
