import { Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { MatDialog } from '@angular/material/dialog';
import { LucideAngularModule, AlertTriangle, ArrowRightLeft, ClipboardCheck, ChartColumn, Download, PackagePlus, Search, X } from 'lucide-angular';
import { InventoryService } from '../../services/inventory.service';
import { InventoryListState } from '../../services/inventory-list-state.service';
import { InventoryLocationFiscal } from '../../models/inventory-location.model';
import { InventoryStats } from '../../models/inventory-stats.model';
import { InventoryStatsCardsComponent } from '../inventory-stats-cards/inventory-stats-cards.component';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import { FilterChip, FilterChipsComponent, PageHeaderComponent } from '../../../../core/components/list-page';
import {
  InventoryExportDialogComponent,
  InventoryExportDialogResult,
} from '../inventory-export-dialog/inventory-export-dialog.component';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { INVENTORY_ADJUSTMENT_PERMISSIONS, INVENTORY_PERMISSIONS } from '../../config/permissions.config';
import { canViewInventoryMargin } from '../../utils/inventory-margin-access.util';
import {
  INVENTORY_ALL_FISCAL,
  inventoryFiscalFromQuery,
  replaceInventoryQuery,
} from '../../utils/inventory-list.util';

@Component({
  selector: 'app-inventory-batch-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    LucideAngularModule,
    FilterClearButtonComponent,
    FilterChipsComponent,
    PageHeaderComponent,
    InventoryStatsCardsComponent,
  ],
  providers: [InventoryListState],
  templateUrl: './inventory-batch-list.component.html',
  styleUrl: './inventory-batch-list.component.scss',
})
export class InventoryBatchListComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private fiscalChoice: string | 'all' | null = null;
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  readonly state = inject(InventoryListState);
  readonly canViewStats = signal(this.auth.hasPermission(INVENTORY_PERMISSIONS.viewStats));
  readonly canViewMargin = signal(canViewInventoryMargin(this.auth));
  readonly branchReport = signal(this.isBranchReportUrl(this.router.url));

  readonly ArrowRightLeft = ArrowRightLeft;
  readonly ClipboardCheck = ClipboardCheck;
  readonly ChartColumn = ChartColumn;
  readonly PackagePlus = PackagePlus;
  readonly canViewAdjustments =
    this.auth.hasAdminRole() ||
    this.auth.hasPermission(INVENTORY_ADJUSTMENT_PERMISSIONS.read) ||
    this.auth.hasPermission(INVENTORY_ADJUSTMENT_PERMISSIONS.create);
  readonly X = X;
  readonly AlertTriangle = AlertTriangle;
  readonly Download = Download;
  readonly Search = Search;

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  locations = signal<InventoryLocationFiscal[]>([]);
  stats = signal<InventoryStats | null>(null);
  statsLoading = signal(this.canViewStats());
  statsFailed = signal(false);

  selectedFiscal = computed(() =>
    this.locations().find((fiscal) => fiscal.id === this.state.selectedFiscalId()) ?? null
  );

  branchOptions = computed(() => this.selectedFiscal()?.branches ?? []);

  warehouseOptions = computed(() =>
    this.branchOptions().find((branch) => branch.id === this.state.selectedBranchId())?.warehouses ?? []
  );

  /** Avisos del header: datos incompletos que afectan costo y margen. */
  readonly batchesWithoutCost = computed(() => (this.statsReadyForWarnings() ? this.stats()!.batches_without_cost : 0));
  readonly productsWithoutPrice = computed(() => (this.statsReadyForWarnings() ? this.stats()!.products_without_price : 0));

  /** Chips de filtros activos. La razón social no va: siempre trae una por defecto. */
  readonly activeChips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const term = this.state.searchTerm().trim();
    if (term) chips.push({ key: 'search', label: `"${term}"` });
    const branch = this.branchOptions().find((b) => b.id === this.state.selectedBranchId());
    if (branch) chips.push({ key: 'branch', label: `Sucursal: ${branch.name}` });
    const warehouse = this.warehouseOptions().find((w) => w.id === this.state.selectedWarehouseId());
    if (warehouse) chips.push({ key: 'warehouse', label: `Almacén: ${warehouse.name}` });
    return chips;
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => this.branchReport.set(this.isBranchReportUrl(event.urlAfterRedirects)));

    effect(() => {
      const epoch = this.state.statsEpoch();
      if (epoch === 0) return;
      untracked(() => this.loadStats());
    });
  }

  ngOnInit(): void {
    this.readFiltersFromUrl();
    let known = false;
    this.auth.permissions$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const allowed = this.auth.hasPermission(INVENTORY_PERMISSIONS.viewStats);
      const changed = known && allowed !== this.canViewStats();
      known = true;
      this.canViewStats.set(allowed);
      this.canViewMargin.set(canViewInventoryMargin(this.auth));
      if (!allowed) {
        this.stats.set(null);
        this.statsLoading.set(false);
        this.statsFailed.set(false);
        return;
      }
      if (changed) this.loadStats();
    });
    this.loadLocations();
    this.destroyRef.onDestroy(() => this.clearSearchTimer());
  }

  onSearchInput(value: string): void {
    this.state.searchTerm.set(value);
    this.writeFilters();
    this.clearSearchTimer();
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.state.reloadList();
    }, 300);
  }

  onSearch(): void {
    this.clearSearchTimer();
    this.writeFilters();
    this.state.reloadList();
  }

  clearSearch(): void {
    this.clearSearchTimer();
    this.state.searchTerm.set('');
    this.writeFilters();
    this.state.reloadList();
  }

  onFiscalChange(id: string): void {
    this.fiscalChoice = id ? id : 'all';
    this.state.selectedFiscalId.set(id || '');
    this.state.selectedBranchId.set('');
    this.state.selectedWarehouseId.set('');
    this.writeFilters();
    this.reloadLocationScope();
  }

  onBranchChange(id: string): void {
    this.state.selectedBranchId.set(id || '');
    this.state.selectedWarehouseId.set('');
    this.writeFilters();
    this.reloadLocationScope();
  }

  onWarehouseChange(id: string): void {
    this.state.selectedWarehouseId.set(id || '');
    this.writeFilters();
    this.reloadLocationScope();
  }

  get hasActiveFilters(): boolean {
    return !!(
      this.state.searchTerm() ||
      this.state.selectedFiscalId() ||
      this.state.selectedBranchId() ||
      this.state.selectedWarehouseId()
    );
  }

  clearFilters(): void {
    this.clearSearchTimer();
    this.fiscalChoice = 'all';
    this.state.searchTerm.set('');
    this.state.selectedFiscalId.set('');
    this.state.selectedBranchId.set('');
    this.state.selectedWarehouseId.set('');
    this.writeFilters();
    this.reloadLocationScope();
  }

  removeChip(key: string): void {
    if (key === 'search') this.clearSearch();
    else if (key === 'branch') this.onBranchChange('');
    else if (key === 'warehouse') this.onWarehouseChange('');
  }

  quantityWithoutCostTip(): string {
    return `${this.formatQty(this.stats()?.quantity_without_cost)} u sin costo de OC`;
  }

  quantityWithoutPriceTip(): string {
    return `${this.formatQty(this.stats()?.quantity_without_price)} u sin lista de precios`;
  }

  private statsReadyForWarnings(): boolean {
    return !this.statsLoading() && !this.statsFailed() && !!this.stats();
  }

  private formatQty(value: string | number | undefined | null): string {
    const n = typeof value === 'string' ? parseFloat(value) : (value ?? 0);
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 }).format(Number.isFinite(n) ? n : 0);
  }

  fiscalOptionLabel(fiscal: InventoryLocationFiscal): string {
    const name = fiscal.razon_social?.trim() || 'Sin razón social';
    const rfc = fiscal.rfc?.trim();
    return rfc ? `${name} (${rfc})` : name;
  }

  private isBranchReportUrl(url: string): boolean {
    return url.split('?')[0].endsWith('/sucursal');
  }

  openExportModal(): void {
    const isSummary = this.router.url.split('?')[0].endsWith('/totalizado');
    const defaultType = isSummary ? 'summary' : 'batches';

    this.dialog
      .open(InventoryExportDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data: {
          defaultType,
          search: this.state.searchTerm() || undefined,
          ...this.state.locationFilters(),
          only_available: defaultType === 'summary' ? true : undefined,
        },
      })
      .afterClosed()
      .subscribe((result: InventoryExportDialogResult | undefined) => {
        if (result?.downloaded) {
          this.toast.success('Reporte descargado');
        }
      });
  }

  private clearSearchTimer(): void {
    if (!this.searchTimer) return;
    clearTimeout(this.searchTimer);
    this.searchTimer = null;
  }

  private reloadLocationScope(): void {
    this.loadStats();
    this.state.reloadList();
  }

  private readFiltersFromUrl(): void {
    const params = this.route.snapshot.queryParamMap;
    const search = params.get('search') ?? '';
    if (search) this.state.searchTerm.set(search);
    this.fiscalChoice = inventoryFiscalFromQuery(params.get('fiscal_configuration_id'));
    if (typeof this.fiscalChoice === 'string' && this.fiscalChoice !== 'all') {
      this.state.selectedFiscalId.set(this.fiscalChoice);
    }
    const branch = params.get('billing_branch_id') ?? '';
    const warehouse = params.get('warehouse_id') ?? '';
    if (branch) this.state.selectedBranchId.set(branch);
    if (warehouse) this.state.selectedWarehouseId.set(warehouse);
  }

  /**
   * Razón social inicial: 1) la de las sucursales asignadas al empleado (primero la principal),
   * 2) la predeterminada de la organización, 3) la primera de la lista.
   */
  private preferredFiscal(locations: InventoryLocationFiscal[]): InventoryLocationFiscal | null {
    const assigned = this.auth.getAssignedBranches();
    if (assigned.length) {
      const ordered = [...assigned].sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary));
      for (const branch of ordered) {
        const byFiscal = branch.fiscal_configuration_id
          ? locations.find((item) => item.id === branch.fiscal_configuration_id)
          : undefined;
        const byBranch = locations.find((item) => item.branches.some((row) => row.id === branch.id));
        const match = byFiscal ?? byBranch;
        if (match) {
          // Si la predeterminada también es de sus sucursales, se prefiere esa.
          const fallbackDefault = locations.find((item) => this.isOn(item.is_default));
          const ownsDefault =
            !!fallbackDefault &&
            assigned.some(
              (row) =>
                row.fiscal_configuration_id === fallbackDefault.id ||
                fallbackDefault.branches.some((b) => b.id === row.id)
            );
          return ownsDefault ? fallbackDefault! : match;
        }
      }
    }
    return locations.find((item) => this.isOn(item.is_default)) ?? locations[0] ?? null;
  }

  private isOn(value: unknown): boolean {
    return value === true || value === 1 || value === '1';
  }

  private applyLocationFromCatalog(locations: InventoryLocationFiscal[]): void {
    const explicitAll = this.fiscalChoice === 'all';
    const fiscal = locations.find((item) => item.id === this.state.selectedFiscalId());
    if (!fiscal) {
      const preferred = !explicitAll ? this.preferredFiscal(locations) : null;
      if (preferred) {
        this.state.selectedFiscalId.set(preferred.id);
        this.fiscalChoice = preferred.id;
      } else {
        this.state.selectedFiscalId.set('');
        this.state.selectedBranchId.set('');
        this.state.selectedWarehouseId.set('');
      }
      return;
    }
    const branch = fiscal.branches.find((item) => item.id === this.state.selectedBranchId());
    if (!branch) {
      this.state.selectedBranchId.set('');
      this.state.selectedWarehouseId.set('');
      return;
    }
    if (!branch.warehouses.some((item) => item.id === this.state.selectedWarehouseId())) {
      this.state.selectedWarehouseId.set('');
    }
  }

  private writeFilters(): void {
    const fiscalId = this.state.selectedFiscalId();
    const fiscal =
      fiscalId || this.fiscalChoice === 'all' ? fiscalId || INVENTORY_ALL_FISCAL : null;
    replaceInventoryQuery(this.router, this.route, {
      search: this.state.searchTerm().trim() || null,
      fiscal_configuration_id: fiscal,
      billing_branch_id: this.state.selectedBranchId() || null,
      warehouse_id: this.state.selectedWarehouseId() || null,
    });
  }

  private loadLocations(): void {
    this.inventoryService.getLocations().subscribe({
      next: (locations) => {
        this.locations.set(locations);
        this.applyLocationFromCatalog(locations);
        this.writeFilters();
        this.state.locationsReady.set(true);
        this.loadStats();
      },
      error: (err) => {
        this.state.locationsReady.set(true);
        this.loadStats();
        this.toast.error(resolveHttpErrorMessage(err, 'No se pudo cargar el catálogo de ubicaciones'));
      },
    });
  }

  private loadStats(): void {
    if (!this.canViewStats()) {
      this.stats.set(null);
      this.statsLoading.set(false);
      this.statsFailed.set(false);
      return;
    }
    this.statsLoading.set(true);
    this.statsFailed.set(false);

    this.inventoryService.getStats(this.state.locationFilters()).subscribe({
      next: (stats) => {
        this.stats.set(stats);
        this.statsLoading.set(false);
      },
      error: (err) => {
        this.stats.set(null);
        this.statsFailed.set(true);
        this.statsLoading.set(false);
        this.toast.error(resolveHttpErrorMessage(err, 'No se pudieron cargar las estadísticas de inventario'));
      },
    });
  }
}
