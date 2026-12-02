import { ChangeDetectorRef, Component, EventEmitter, HostListener, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { debounceTime, distinctUntilChanged, Subject, takeUntil } from 'rxjs';
import { LucideAngularModule, ChevronDown } from 'lucide-angular';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { MoreFiltersPanelComponent } from '../../../../core/components/more-filters-panel/more-filters-panel.component';
import { OrderFilters } from '../../models/filters.model';
import { OrderStatus, PaymentStatus } from '../../models/purchase-order.model';
import { VendorService } from '../../../settings/services/vendor.service';
import { FiscalConfiguration } from '../../../settings/models/fiscal-configuration.model';
import { Branch } from '../../../settings/models/branch.model';
import { Warehouse } from '../../../settings/models/warehouse.model';
import { Vendor } from '../../../settings/models/vendor.model';
import { formatVendorPickerLabel, sortVendorsByLabel } from '../../utils/purchase-order-display.util';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { PurchaseOrderLocationFiscal } from '../../models/purchase-order-location.model';
import {
  activePurchaseOrderBranches,
  activePurchaseOrderFiscals,
  activePurchaseOrderWarehouses,
} from '../../utils/purchase-order-location.util';

@Component({
  selector: 'app-filter-bar',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatAutocompleteModule,
    LucideAngularModule,
    SearchComponent,
    MoreFiltersPanelComponent
  ],
  templateUrl: './filter-bar.component.html',
  styleUrl: './filter-bar.component.scss'
})
export class FilterBarComponent implements OnInit, OnChanges, OnDestroy {
  /** Sincroniza el campo búsqueda con la URL o el listado (p. ej. ?search=uuid tras editar). */
  @Input() initialSearch: string | null = null;
  @Input() initialFiscalConfigurationId: string | null = null;
  @Input() initialBillingBranchId: string | null = null;
  @Input() refreshing = false;
  /** Muestra el control proyectado a la derecha de la búsqueda. */
  @Input() showGlance = false;
  @Output() filtersChange = new EventEmitter<OrderFilters>();
  @Output() refresh = new EventEmitter<void>();
  /** Hay filtros que vienen solo de la URL (proveedor, por pagar): también cuentan para "Limpiar todos". */
  @Input() externalActive = false;
  /** "Limpiar todos": la página quita además los filtros de la URL. */
  @Output() clearedAll = new EventEmitter<void>();

  searchControl = new FormControl<string>('', { nonNullable: true });
  dateRangeControl = new FormControl<string>('', { nonNullable: true });
  dateFromControl = new FormControl<string>('', { nonNullable: true });
  dateToControl = new FormControl<string>('', { nonNullable: true });
  statusControl = new FormControl<string>('', { nonNullable: true });
  paymentStatusControl = new FormControl<string>('', { nonNullable: true });
  vendorControl = new FormControl<string>('', { nonNullable: true });
  vendorSearchControl = new FormControl<string>('', { nonNullable: true });
  fiscalConfigurationControl = new FormControl<string>('', { nonNullable: true });
  billingBranchControl = new FormControl<string>('', { nonNullable: true });
  warehouseControl = new FormControl<string>('', { nonNullable: true });

  @ViewChild(MoreFiltersPanelComponent) moreFilters?: MoreFiltersPanelComponent;

  locationTree: PurchaseOrderLocationFiscal[] = [];
  fiscalConfigurations: FiscalConfiguration[] = [];
  branches: Branch[] = [];
  warehouses: Warehouse[] = [];
  vendors: Vendor[] = [];
  filteredVendors: Vendor[] = [];
  readonly allVendorsOption = { id: '' } as Vendor;
  readonly ChevronDown = ChevronDown;

  dateRangeOptions = [
    { label: 'Hoy', value: 'today' },
    { label: 'Semana', value: 'week' },
    { label: 'Mes', value: 'month' },
    { label: 'Rango', value: 'range' }
  ];

  showCustomDateRange = false;

  statusOptions: { label: string; value: OrderStatus }[] = [
    { label: 'Creada', value: 'Creada' },
    { label: 'Recibida', value: 'Recibida' },
    { label: 'Cancelada', value: 'Cancelada' }
  ];

  paymentStatusOptions: { label: string; value: Extract<PaymentStatus, 'Pendiente' | 'Pagado'> }[] = [
    { label: 'Pendiente', value: 'Pendiente' },
    { label: 'Pagado', value: 'Pagado' }
  ];

  /**
   * Sube cada vez que cambian los catálogos (razones sociales, sucursales, almacenes,
   * proveedores). La página (zoneless) lo lee para recalcular las etiquetas de los chips.
   */
  readonly catalogVersion = signal(0);

  private destroy$ = new Subject<void>();

  constructor(
    private purchaseOrderService: PurchaseOrderService,
    private vendorService: VendorService,
    private cdr: ChangeDetectorRef
  ) {}

  get hasActiveFilters(): boolean {
    return Boolean(
      this.searchControl.value.trim() ||
      this.fiscalConfigurationControl.value ||
      this.billingBranchControl.value ||
      this.vendorControl.value ||
      this.extraFilterCount
    );
  }

  compactFilters = false;

  @HostListener('window:resize')
  syncCompactFilters(): void {
    this.compactFilters = window.innerWidth < 1024;
  }

  get keyFilterCount(): number {
    let count = 0;
    if (this.fiscalConfigurationControl.value) count += 1;
    if (this.billingBranchControl.value) count += 1;
    if (this.vendorControl.value) count += 1;
    return count;
  }

  /** En móvil razón social, sucursal y proveedor viven dentro de Filtros. */
  get panelFilterCount(): number {
    return this.extraFilterCount + (this.compactFilters ? this.keyFilterCount : 0);
  }

  get extraFilterCount(): number {
    let count = 0;
    if (this.dateRangeControl.value || this.dateFromControl.value || this.dateToControl.value) count += 1;
    if (this.statusControl.value) count += 1;
    if (this.paymentStatusControl.value) count += 1;
    if (this.warehouseControl.value) count += 1;
    return count;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['initialSearch']) {
      return;
    }
    const v = (this.initialSearch ?? '').trim();
    if (this.searchControl.value !== v) {
      this.searchControl.setValue(v, { emitEvent: false });
    }
  }

  ngOnInit(): void {
    this.syncCompactFilters();
    const fiscalId = (this.initialFiscalConfigurationId ?? '').trim();
    const branchId = (this.initialBillingBranchId ?? '').trim();
    if (fiscalId) {
      this.fiscalConfigurationControl.setValue(fiscalId, { emitEvent: false });
    }
    if (branchId) {
      this.billingBranchControl.setValue(branchId, { emitEvent: false });
    }
    this.loadLocations();
    this.loadVendors();

    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.emitFilters());

    this.dateRangeControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((value) => this.onDateRangeChange(value));

    this.dateFromControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.emitFilters());

    this.dateToControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.emitFilters());

    this.statusControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.emitFilters());

    this.paymentStatusControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.emitFilters());

    this.vendorControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.emitFilters());

    this.vendorSearchControl.valueChanges
      .pipe(debounceTime(120), takeUntil(this.destroy$))
      .subscribe((value) => {
        if (value && typeof value !== 'string') {
          return;
        }
        this.onVendorSearchChange(value);
      });

    this.fiscalConfigurationControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.onFiscalConfigurationChange());

    this.billingBranchControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.onBillingBranchChange());

    this.warehouseControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.emitFilters());
  }

  fiscalOptionLabel(fc: FiscalConfiguration): string {
    const name = fc.razon_social?.trim() || 'Sin razón social';
    const rfc = fc.rfc?.trim();
    return rfc ? `${name} (${rfc})` : name;
  }

  branchLabel(branch: Branch): string {
    return branch.code?.trim() || branch.display_name?.trim() || '—';
  }

  vendorLabel(vendor: Vendor): string {
    return formatVendorPickerLabel(vendor) || '—';
  }

  displayVendor = (vendor: Vendor | string | null): string => {
    if (!vendor) {
      return '';
    }
    if (typeof vendor === 'string') {
      return vendor;
    }
    if (!vendor.id) {
      return '';
    }
    return this.vendorLabel(vendor);
  };

  currentVendorSearchTerm(): string {
    return this.vendorSearchControl.value.trim().toLowerCase();
  }

  onVendorSearchFocus(): void {
    const selected = this.vendors.find((vendor) => vendor.id === this.vendorControl.value);
    this.filteredVendors = this.filterVendorsLocally(selected ? '' : this.currentVendorSearchTerm());
  }

  onVendorSelected(vendor: Vendor | null): void {
    if (!vendor?.id) {
      this.vendorControl.setValue('');
      this.vendorSearchControl.setValue('', { emitEvent: false });
      this.filteredVendors = this.vendors;
      return;
    }
    this.vendorControl.setValue(vendor.id);
    this.vendorSearchControl.setValue(this.vendorLabel(vendor), { emitEvent: false });
  }

  onDateRangeChange(value: string): void {
    const today = new Date();
    let dateFrom: Date | null = null;
    let dateTo: Date | null = null;

    switch (value) {
      case 'today':
        dateFrom = new Date(today.setHours(0, 0, 0, 0));
        dateTo = new Date(today.setHours(23, 59, 59, 999));
        this.showCustomDateRange = false;
        break;
      case 'week':
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() - today.getDay());
        weekStart.setHours(0, 0, 0, 0);
        dateFrom = weekStart;
        dateTo = new Date();
        this.showCustomDateRange = false;
        break;
      case 'month':
        dateFrom = new Date(today.getFullYear(), today.getMonth(), 1);
        dateTo = new Date();
        this.showCustomDateRange = false;
        break;
      case 'range':
        this.showCustomDateRange = true;
        return;
      default:
        this.showCustomDateRange = false;
        this.dateFromControl.setValue('', { emitEvent: false });
        this.dateToControl.setValue('', { emitEvent: false });
        this.emitFilters();
        break;
    }

    if (dateFrom && dateTo && !this.showCustomDateRange) {
      this.dateFromControl.setValue(this.formatDateForInput(dateFrom), { emitEvent: false });
      this.dateToControl.setValue(this.formatDateForInput(dateTo), { emitEvent: false });
      this.emitFilters();
    }
  }

  formatDateForInput(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.dateRangeControl.setValue('', { emitEvent: false });
    this.dateFromControl.setValue('', { emitEvent: false });
    this.dateToControl.setValue('', { emitEvent: false });
    this.statusControl.setValue('', { emitEvent: false });
    this.paymentStatusControl.setValue('', { emitEvent: false });
    this.vendorControl.setValue('', { emitEvent: false });
    this.vendorSearchControl.setValue('', { emitEvent: false });
    this.filteredVendors = this.vendors;
    this.fiscalConfigurationControl.setValue('', { emitEvent: false });
    this.billingBranchControl.setValue('', { emitEvent: false });
    this.warehouseControl.setValue('', { emitEvent: false });
    this.syncLocationOptions('', '');
    this.showCustomDateRange = false;
    this.moreFilters?.close();
    this.emitFilters();
    this.clearedAll.emit();
  }

  /** Búsqueda del `app-search` (ya trae su propio debounce). */
  onSearchInput(value: string): void {
    const next = (value ?? '').trim();
    if (next === this.searchControl.value.trim()) return;
    this.searchControl.setValue(next, { emitEvent: false });
    this.emitFilters();
  }

  /** Atajo de la tira de stats: fija estado y/o pago y limpia el otro. */
  setQuickFilter(status: OrderStatus | '', paymentStatus: string): void {
    this.statusControl.setValue(status, { emitEvent: false });
    this.paymentStatusControl.setValue(paymentStatus, { emitEvent: false });
    this.emitFilters();
  }

  /** Quita un filtro (chip). La llave es la de `OrderFilters`; las fechas usan `date`. */
  clearKey(key: string): void {
    switch (key) {
      case 'search':
        this.searchControl.setValue('', { emitEvent: false });
        this.emitFilters();
        return;
      case 'fiscal_configuration_id':
        this.fiscalConfigurationControl.setValue('');
        return;
      case 'billing_branch_id':
        this.billingBranchControl.setValue('');
        return;
      case 'vendorId':
        this.onVendorSelected(null);
        return;
      case 'warehouseId':
        this.warehouseControl.setValue('');
        return;
      case 'status':
        this.statusControl.setValue('');
        return;
      case 'paymentStatus':
      case 'unpaid':
        this.paymentStatusControl.setValue('');
        return;
      case 'date':
        this.dateRangeControl.setValue('', { emitEvent: false });
        this.dateFromControl.setValue('', { emitEvent: false });
        this.dateToControl.setValue('', { emitEvent: false });
        this.showCustomDateRange = false;
        this.emitFilters();
        return;
    }
  }

  fiscalLabelById(id: string): string {
    const fc = this.fiscalConfigurations.find((item) => item.id === id);
    return fc ? fc.razon_social?.trim() || 'Razón social' : 'Razón social';
  }

  branchLabelById(id: string): string {
    const branch = this.locationTree
      .flatMap((fiscal) => activePurchaseOrderBranches(fiscal))
      .find((item) => item.id === id);
    return branch?.name?.trim() || 'Sucursal';
  }

  warehouseLabelById(id: string): string {
    const warehouse = this.locationTree
      .flatMap((fiscal) => activePurchaseOrderBranches(fiscal))
      .flatMap((branch) => activePurchaseOrderWarehouses(branch))
      .find((item) => item.id === id);
    return warehouse?.name?.trim() || 'Almacén';
  }

  vendorLabelById(id: string): string {
    const vendor = this.vendors.find((item) => item.id === id);
    return vendor ? this.vendorLabel(vendor) : 'Proveedor';
  }

  dateRangeLabel(): string {
    const option = this.dateRangeOptions.find((item) => item.value === this.dateRangeControl.value);
    return option && option.value !== 'range' ? option.label : '';
  }

  onRefresh(): void {
    if (this.refreshing) return;
    this.refresh.emit();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private onFiscalConfigurationChange(): void {
    const fiscalId = this.toQueryValue(this.fiscalConfigurationControl.value);
    this.billingBranchControl.setValue('', { emitEvent: false });
    this.warehouseControl.setValue('', { emitEvent: false });
    this.syncLocationOptions(fiscalId, '');
    this.emitFilters();
  }

  private onBillingBranchChange(): void {
    const branchId = this.toQueryValue(this.billingBranchControl.value);
    this.warehouseControl.setValue('', { emitEvent: false });
    this.syncLocationOptions(this.toQueryValue(this.fiscalConfigurationControl.value), branchId);
    this.emitFilters();
  }

  private loadLocations(): void {
    this.purchaseOrderService.getLocations().subscribe({
      next: (res) => {
        this.locationTree = res.data ?? [];
        this.fiscalConfigurations = activePurchaseOrderFiscals(this.locationTree).map((fiscal) => ({
          id: fiscal.id,
          razon_social: fiscal.razon_social,
          rfc: fiscal.rfc,
          status: fiscal.status,
        })) as FiscalConfiguration[];
        this.syncLocationOptions(
          this.toQueryValue(this.fiscalConfigurationControl.value),
          this.toQueryValue(this.billingBranchControl.value),
        );
        this.catalogVersion.update((v) => v + 1);
        this.cdr.detectChanges();
      },
      error: () => {
        this.locationTree = [];
        this.fiscalConfigurations = [];
        this.branches = [];
        this.warehouses = [];
        this.cdr.detectChanges();
      },
    });
  }

  private syncLocationOptions(fiscalId: string, branchId: string): void {
    const fiscal = this.locationTree.find((item) => item.id === fiscalId);
    const sourceBranches = fiscal
      ? activePurchaseOrderBranches(fiscal)
      : this.locationTree.flatMap((item) => activePurchaseOrderBranches(item));
    this.branches = sourceBranches.map((branch) => ({
      id: branch.id,
      code: branch.name,
      display_name: branch.name,
    })) as Branch[];

    const selectedBranch = sourceBranches.find((branch) => branch.id === branchId);
    const sourceWarehouses = selectedBranch
      ? activePurchaseOrderWarehouses(selectedBranch)
      : sourceBranches.flatMap((branch) => activePurchaseOrderWarehouses(branch));
    this.warehouses = sourceWarehouses.map((warehouse) => ({
      id: warehouse.id,
      name: warehouse.name,
      status: warehouse.status,
    })) as Warehouse[];
  }

  private loadVendors(): void {
    this.vendorService.getAllActiveVendors().subscribe({
      next: (vendors) => {
        this.vendors = sortVendorsByLabel(vendors, (vendor) => formatVendorPickerLabel(vendor));
        this.filteredVendors = this.filterVendorsLocally(this.currentVendorSearchTerm());
        this.syncVendorSearchFromSelection();
        this.catalogVersion.update((v) => v + 1);
        this.cdr.detectChanges();
      },
      error: () => {
        this.vendors = [];
        this.filteredVendors = [];
        this.cdr.detectChanges();
      },
    });
  }

  private emitFilters(): void {
    this.filtersChange.emit(this.currentFilters());
  }

  /** Filtros que tienen hoy los controles (sin emitir). */
  currentFilters(): OrderFilters {
    const filters: OrderFilters = {};

    const search = this.toQueryValue(this.searchControl.value);
    if (search) {
      filters.search = search;
    }

    const dateFrom = this.toQueryValue(this.dateFromControl.value);
    if (dateFrom) {
      filters.dateFrom = dateFrom;
    }

    const dateTo = this.toQueryValue(this.dateToControl.value);
    if (dateTo) {
      filters.dateTo = dateTo;
    }

    const status = this.toQueryValue(this.statusControl.value);
    if (status) {
      filters.status = status as OrderStatus;
    }

    const paymentStatus = this.toQueryValue(this.paymentStatusControl.value);
    if (paymentStatus) {
      filters.paymentStatus = paymentStatus;
    }

    const vendorId = this.toQueryValue(this.vendorControl.value);
    if (vendorId) {
      filters.vendorId = vendorId;
    }

    const fiscalConfigurationId = this.toQueryValue(this.fiscalConfigurationControl.value);
    if (fiscalConfigurationId) {
      filters.fiscal_configuration_id = fiscalConfigurationId;
    }

    const billingBranchId = this.toQueryValue(this.billingBranchControl.value);
    if (billingBranchId) {
      filters.billing_branch_id = billingBranchId;
    }

    const warehouseId = this.toQueryValue(this.warehouseControl.value);
    if (warehouseId) {
      filters.warehouseId = warehouseId;
    }

    return filters;
  }

  private onVendorSearchChange(value: string): void {
    const term = (value ?? '').trim();
    const selected = this.vendors.find((vendor) => vendor.id === this.vendorControl.value);
    if (selected && term !== this.vendorLabel(selected)) {
      this.vendorControl.setValue('');
    }
    if (!term && this.vendorControl.value) {
      this.vendorControl.setValue('');
    }
    this.filteredVendors = this.filterVendorsLocally(term);
    this.cdr.detectChanges();
  }

  private filterVendorsLocally(term: string): Vendor[] {
    const query = term.trim().toLowerCase();
    if (!query) {
      return this.vendors;
    }
    return this.vendors.filter((vendor) => {
      const haystack = `${this.vendorLabel(vendor)} ${vendor.name || ''} ${vendor.company_name || ''} ${vendor.rfc || ''}`.toLowerCase();
      return haystack.includes(query);
    });
  }

  private syncVendorSearchFromSelection(): void {
    const selected = this.vendors.find((vendor) => vendor.id === this.vendorControl.value);
    if (!selected) {
      return;
    }
    const label = this.vendorLabel(selected);
    if (this.vendorSearchControl.value !== label) {
      this.vendorSearchControl.setValue(label, { emitEvent: false });
    }
  }

  private toQueryValue(value: string | null | undefined): string | undefined {
    const trimmed = (value ?? '').trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') {
      return undefined;
    }
    return trimmed;
  }
}
