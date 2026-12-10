import { Component, OnInit, OnDestroy, Inject, ChangeDetectorRef, DestroyRef, inject, signal, ViewChildren, QueryList } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { canViewInventoryMargin } from '../../../inventory/utils/inventory-margin-access.util';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { LucideAngularModule, ExternalLink, Pencil, Plus, ChevronDown } from 'lucide-angular';
import { Subject } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { WritePurchaseOrderDto } from '../../models/filters.model';
import { VendorService } from '../../../../features/settings/services/vendor.service';
import { Vendor } from '../../../../features/settings/models/vendor.model';
import { VendorDetailModalComponent, VENDOR_FORM_DIALOG_CONFIG } from '../../../../features/settings/components/vendor-detail-modal/vendor-detail-modal.component';
import { PurchaseOrderLocationBranch, PurchaseOrderLocationFiscal, PurchaseOrderLocationWarehouse, PurchaseOrderWarehouseLookup } from '../../models/purchase-order-location.model';
import {
  activePurchaseOrderBranches,
  activePurchaseOrderFiscals,
  activePurchaseOrderWarehouses,
  filterWarehouseLookups,
  flattenPurchaseOrderWarehouses,
  warehouseLookupLabel,
} from '../../utils/purchase-order-location.util';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import {
  catalogInputNumber,
  formatVendorPickerLabel,
  collectVendorInvoiceInputs,
  sortVendorsByLabel,
  VENDOR_INVOICE_MAX_COUNT,
  VENDOR_INVOICE_MAX_LENGTH,
} from '../../utils/purchase-order-display.util';
import {
  PEDIMENTO_HINT,
  PEDIMENTO_INPUT_MAX_LENGTH,
  PEDIMENTO_MASK_PLACEHOLDER,
  parsePedimentoNumber,
  pedimentoNumberValidator,
} from '../../utils/pedimento-number.util';
import { PedimentoMaskDirective } from '../../directives/pedimento-mask.directive';
import { VendorCatalogProduct, VendorCatalogUom } from '../../models/vendor-catalog.model';
import { isFiscalFlagOn } from '../../../settings/utils/fiscal-tax-flags.util';
import {
  VendorCostCurrency,
  currencyMismatchMessage,
  normalizeVendorCostCurrency,
} from '../../../settings/utils/vendor-cost-currency.util';
import { CloneBannerComponent } from '../../../../core/components/clone-banner/clone-banner.component';
import {
  OrderCloneChangeTracker,
  OrderCloneSnapshot,
  OrderCloneSource,
  orderCloneLineKey,
  orderCloneTitle,
  readOrderCloneSource,
} from '../../../../core/utils/order-clone.util';
import { PurchaseOrder } from '../../models/purchase-order.model';

interface LineItem {
  product_id: string;
  product_name?: string;
  product_sku?: string;
  uom_id: string;
  /** Nombre de la unidad cuando el producto no está en el catálogo del proveedor (clon). */
  uom_name?: string;
  quantity: number | null;
  unit_total: number | null;
  iva_percentage: number | null;
  iva_unit: number;
  ieps_percentage: number | null;
  ieps_unit: number;
  currency: VendorCostCurrency;
  notes?: string;
}

@Component({
  selector: 'app-create-purchase-order-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, LucideAngularModule, PedimentoMaskDirective, CloneBannerComponent],
  templateUrl: './create-purchase-order-modal.component.html',
  styleUrls: ['./create-purchase-order-modal.component.scss']
})
export class CreatePurchaseOrderModalComponent implements OnInit, OnDestroy {
  form: FormGroup;
  loading = false;
  saving = false;
  lineItems: LineItem[] = [];
  vendorProducts: VendorCatalogProduct[] = [];
  loadingProducts = false;

  // Dropdowns data
  locationTree: PurchaseOrderLocationFiscal[] = [];
  fiscalConfigurations: PurchaseOrderLocationFiscal[] = [];
  branches: PurchaseOrderLocationBranch[] = [];
  warehouses: PurchaseOrderLocationWarehouse[] = [];
  warehouseLookups: PurchaseOrderWarehouseLookup[] = [];
  filteredWarehouseLookups: PurchaseOrderWarehouseLookup[] = [];
  vendorOptions: any[] = [];
  filteredVendors: any[] = [];
  loadingVendors = false;
  locationHint = '';
  private destroy$ = new Subject<void>();
  /** < 1024px: una columna y renglones como tarjetas. */
  readonly compact = signal(false);
  private readonly destroyRef = inject(DestroyRef);
  /** Búsqueda en línea de la sección Productos (abre la captura con el producto elegido). */
  inlineProductTerm = '';
  addProductModalOpen = false;
  productSearchTerm: string | VendorCatalogProduct = '';
  selectedProduct: any = null;
  selectedUomId = '';
  selectedQuantity: number | null = null;
  selectedUnitTotal: number | null = null;
  selectedIva: number | null = null;
  selectedIeps: number | null = null;
  selectedCurrency: VendorCostCurrency = 'MXN';
  selectedCurrencyLocked = false;
  readonly ExternalLink = ExternalLink;
  readonly Pencil = Pencil;
  readonly Plus = Plus;
  readonly ChevronDown = ChevronDown;
  readonly pedimentoMaxLength = PEDIMENTO_INPUT_MAX_LENGTH;
  readonly pedimentoPlaceholder = PEDIMENTO_MASK_PLACEHOLDER;
  readonly pedimentoHint = PEDIMENTO_HINT;
  readonly vendorInvoiceMaxLength = VENDOR_INVOICE_MAX_LENGTH;
  readonly vendorInvoiceMaxCount = VENDOR_INVOICE_MAX_COUNT;
  vendorInvoiceInputs = signal<string[]>(['']);
  selectedVendor: (Vendor & { display_name?: string }) | null = null;
  private readonly authService = inject(AuthService);
  /** COM-01: OC origen cuando el modal abre como clon. */
  readonly cloneSource: OrderCloneSource | null;
  cloneFolio: string | null = null;
  private readonly cloneTracker = new OrderCloneChangeTracker({
    vendor_id: 'Proveedor',
    fiscal_configuration_id: 'Razón social',
    billing_branch_id: 'Sucursal',
    warehouse_id: 'Almacén',
    notes: 'Notas',
  });

  get isCloning(): boolean {
    return !!this.cloneSource;
  }

  get cloneTitle(): string {
    return orderCloneTitle(this.cloneFolio);
  }

  /** Chips de cambios contra la OC original (referencia estable para la plantilla). */
  get cloneChanges(): string[] {
    if (!this.cloneTracker.ready) return [];
    return this.cloneTracker.changes(this.cloneSnapshot());
  }

  private cloneSnapshot(): OrderCloneSnapshot {
    const fv = this.form.getRawValue();
    return {
      fields: {
        vendor_id: String(fv.vendor_id ?? ''),
        fiscal_configuration_id: String(fv.fiscal_configuration_id ?? ''),
        billing_branch_id: String(fv.billing_branch_id ?? ''),
        warehouse_id: String(fv.warehouse_id ?? ''),
        notes: String(fv.notes ?? ''),
      },
      lines: this.lineItems.map((item) => ({
        key: orderCloneLineKey(item.product_id, item.uom_id),
        quantity: Number(item.quantity) || 0,
        price: Number(item.unit_total) || 0,
        notes: item.notes ?? '',
      })),
    };
  }

  get canViewCost(): boolean {
    return canViewInventoryMargin(this.authService);
  }

  constructor(
    private fb: FormBuilder,
    private purchaseOrderService: PurchaseOrderService,
    private vendorService: VendorService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
    private dialog: MatDialog,
    public dialogRef: MatDialogRef<CreatePurchaseOrderModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any
  ) {
    this.form = this.fb.group({
      fiscal_configuration_id: ['', Validators.required],
      billing_branch_id: [{ value: '', disabled: true }, Validators.required],
      warehouse_id: [{ value: '', disabled: true }, Validators.required],
      warehouse_search: [''],
      vendor_search: [''],
      vendor_id: ['', Validators.required],
      expected_delivery_date: ['', Validators.required],
      payment_status: ['Pendiente', Validators.required],
      pedimento_number: ['', [pedimentoNumberValidator]],
      notes: ['']
    });
    this.cloneSource = readOrderCloneSource(data, 'purchase-order');
    this.cloneFolio = this.cloneSource?.folio ?? null;
  }

  ngOnInit(): void {
    this.watchViewport();
    this.loadLocations();
    this.setupLocationCascade();
    this.loadVendorOptions();
    this.setupVendorSearch();
    this.setupWarehouseSearch();
  }

  private loadLocations(): void {
    this.loading = true;
    this.purchaseOrderService.getLocations().subscribe({
      next: (res) => {
        this.locationTree = res.data ?? [];
        this.fiscalConfigurations = activePurchaseOrderFiscals(this.locationTree);
        this.warehouseLookups = flattenPurchaseOrderWarehouses(
          this.locationTree,
          res.unassigned_warehouses ?? [],
        );
        this.filteredWarehouseLookups = this.warehouseLookups;
        this.loading = false;
        this.cdr.detectChanges();
        if (this.isCloning) this.hydrateClone();
      },
      error: () => {
        this.toast.error('Error al cargar razones sociales y almacenes');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  /** COM-01: carga la OC origen y prellena todo (editable). Pedimento y facturas no se copian. */
  private hydrateClone(): void {
    const source = this.cloneSource;
    if (!source) return;
    this.loading = true;
    this.purchaseOrderService.getOrderById(source.id).subscribe({
      next: (order) => this.applyCloneSource(order),
      error: () => {
        this.loading = false;
        this.toast.error('No se pudo cargar la orden de compra a clonar');
        this.cdr.detectChanges();
      },
    });
  }

  private applyCloneSource(order: PurchaseOrder): void {
    this.cloneFolio = order.folio || this.cloneFolio;
    const fiscalId = order.fiscal_configuration_id || '';
    const branchId = order.billing_branch_id || '';
    const warehouseId = order.warehouse_id || '';

    if (fiscalId && this.fiscalConfigurations.some((row) => row.id === fiscalId)) {
      this.form.patchValue({ fiscal_configuration_id: fiscalId }, { emitEvent: false });
      this.applyFiscal(fiscalId, { resetChildren: false });
      if (branchId) {
        this.form.patchValue({ billing_branch_id: branchId }, { emitEvent: false });
        this.applyBranch(branchId, { resetWarehouse: false });
        const warehouse = this.warehouses.find((row) => row.id === warehouseId);
        if (warehouse) {
          this.form.patchValue({ warehouse_id: warehouse.id, warehouse_search: warehouse.name }, { emitEvent: false });
        }
      }
    }

    this.form.patchValue(
      {
        expected_delivery_date: this.todayInput(),
        payment_status: 'Pendiente',
        notes: order.notes || '',
      },
      { emitEvent: false },
    );

    const paymentCurrency = normalizeVendorCostCurrency(order.payment_currency) ?? 'MXN';
    const lines: LineItem[] = (order.line_items || []).map((line) => {
      const item: LineItem = {
        product_id: line.product_id,
        product_name: line.product?.name || 'Producto',
        product_sku: line.product?.sku || '',
        uom_id: line.uom_id,
        uom_name: line.uom?.name || '',
        quantity: Number(line.quantity) || 0,
        unit_total: Number(line.unit_total ?? line.unit_price ?? 0),
        iva_percentage: this.showIva ? Number(line.iva_percentage || 0) : 0,
        iva_unit: 0,
        ieps_percentage: this.showIeps ? Number(line.ieps_percentage || 0) : 0,
        ieps_unit: 0,
        currency: normalizeVendorCostCurrency(line.currency) ?? paymentCurrency,
        notes: line.notes?.trim() || '',
      };
      this.calculateTotals(item);
      return item;
    });

    const finish = () => {
      this.lineItems = lines;
      this.cloneTracker.setOriginal(this.cloneSnapshot());
      this.loading = false;
      this.loadingProducts = false;
      this.cdr.detectChanges();
    };

    const vendor =
      this.vendorOptions.find((row) => row.id === order.vendor_id) ??
      (order.vendor ? { ...order.vendor, id: order.vendor.id || order.vendor_id } : null);
    if (!vendor?.id) {
      finish();
      return;
    }
    // Selecciona el proveedor sin borrar renglones y carga su catálogo para las unidades.
    this.applySelectedVendor(vendor as Vendor, false);
    this.loadingProducts = true;
    this.purchaseOrderService.getVendorProducts(vendor.id).subscribe({
      next: (products) => {
        this.vendorProducts = products;
        finish();
      },
      error: () => finish(),
    });
  }

  private todayInput(): string {
    const now = new Date();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${m}-${d}`;
  }

  private setupLocationCascade(): void {
    this.form.get('fiscal_configuration_id')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((fiscalId) => {
        this.applyFiscal(fiscalId, { resetChildren: true });
        this.cdr.detectChanges();
      });

    this.form.get('billing_branch_id')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((branchId) => {
        this.applyBranch(branchId, { resetWarehouse: true });
        this.cdr.detectChanges();
      });
  }

  private setupWarehouseSearch(): void {
    this.form.get('warehouse_search')?.valueChanges
      .pipe(debounceTime(120), takeUntil(this.destroy$))
      .subscribe((value) => {
        if (value && typeof value !== 'string') {
          return;
        }
        this.filteredWarehouseLookups = filterWarehouseLookups(this.warehouseLookups, value || '');
        this.cdr.detectChanges();
      });
  }

  private applyFiscal(fiscalId: string, options: { resetChildren: boolean }): void {
    const fiscal = this.fiscalConfigurations.find((item) => item.id === fiscalId);
    if (options.resetChildren) {
      this.form.patchValue({ billing_branch_id: '', warehouse_id: '' }, { emitEvent: false });
    }
    this.branches = activePurchaseOrderBranches(fiscal);
    this.warehouses = [];
    this.locationHint = '';

    if (fiscalId) {
      this.form.get('billing_branch_id')?.enable({ emitEvent: false });
      if (!this.branches.length) {
        this.locationHint = 'Esta razón social no tiene sucursales activas.';
      }
    } else {
      this.form.get('billing_branch_id')?.disable({ emitEvent: false });
    }
    this.form.get('warehouse_id')?.disable({ emitEvent: false });
    this.clampLineTaxes();
  }

  get showIva(): boolean {
    const fiscalId = this.form?.get('fiscal_configuration_id')?.value;
    const fiscal = this.fiscalConfigurations.find((item) => item.id === fiscalId);
    return isFiscalFlagOn(fiscal?.iva_enabled, true);
  }

  get showIeps(): boolean {
    const fiscalId = this.form?.get('fiscal_configuration_id')?.value;
    const fiscal = this.fiscalConfigurations.find((item) => item.id === fiscalId);
    return isFiscalFlagOn(fiscal?.ieps_enabled, true);
  }

  private clampLineTaxes(): void {
    if (this.showIva && this.showIeps) return;
    for (const item of this.lineItems) {
      if (!this.showIva) item.iva_percentage = 0;
      if (!this.showIeps) item.ieps_percentage = 0;
      this.calculateTotals(item);
    }
  }

  private applyBranch(branchId: string, options: { resetWarehouse: boolean }): void {
    const fiscalId = this.form.get('fiscal_configuration_id')?.value;
    const fiscal = this.fiscalConfigurations.find((item) => item.id === fiscalId);
    const branch = this.branches.find((item) => item.id === branchId)
      ?? fiscal?.branches.find((item) => item.id === branchId);
    if (options.resetWarehouse) {
      this.form.patchValue({ warehouse_id: '' }, { emitEvent: false });
    }
    this.warehouses = activePurchaseOrderWarehouses(branch);
    this.locationHint = '';

    if (branchId) {
      this.form.get('warehouse_id')?.enable({ emitEvent: false });
      if (!this.warehouses.length) {
        this.locationHint = 'Esta sucursal no tiene almacenes activos. Revisa que el CEDIS / bodega tenga sucursal asignada.';
      }
    } else {
      this.form.get('warehouse_id')?.disable({ emitEvent: false });
    }
  }

  branchLabel(branch: PurchaseOrderLocationBranch): string {
    return branch.name?.trim() || '—';
  }

  displayWarehouseLookup = (item: PurchaseOrderWarehouseLookup | string | null): string => {
    if (!item) {
      return '';
    }
    if (typeof item === 'string') {
      return item;
    }
    return warehouseLookupLabel(item);
  };

  onWarehouseLookupFocus(): void {
    const term = String(this.form.get('warehouse_search')?.value || '');
    this.filteredWarehouseLookups = filterWarehouseLookups(
      this.warehouseLookups,
      typeof term === 'string' ? term : '',
    );
  }

  onWarehouseLookupSelected(item: PurchaseOrderWarehouseLookup): void {
    if (!item?.id) {
      return;
    }
    if (!item.assigned || !item.fiscalId || !item.branchId) {
      this.toast.warning(
        `${item.name} no tiene sucursal ni razón social. Asígnasela en Configuración → Almacenes.`,
      );
      this.form.patchValue({ warehouse_search: '' }, { emitEvent: false });
      this.filteredWarehouseLookups = this.warehouseLookups;
      this.cdr.detectChanges();
      return;
    }

    this.form.patchValue({ fiscal_configuration_id: item.fiscalId }, { emitEvent: false });
    this.applyFiscal(item.fiscalId, { resetChildren: false });
    this.form.patchValue({ billing_branch_id: item.branchId }, { emitEvent: false });
    this.applyBranch(item.branchId, { resetWarehouse: false });
    this.form.patchValue({ warehouse_id: item.id, warehouse_search: item.name }, { emitEvent: false });
    this.cdr.detectChanges();
  }

  private loadVendorOptions(): void {
    this.loadingVendors = true;
    this.vendorService.getAllActiveVendors().subscribe({
      next: (vendors) => {
        this.vendorOptions = sortVendorsByLabel(
          vendors.map((vendor) => ({
            ...vendor,
            display_name: this.formatVendorLabel(vendor),
          })),
          (vendor) => vendor.display_name || '',
        );
        this.filteredVendors = this.filterVendorsLocally(this.currentVendorSearchTerm());
        this.loadingVendors = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadingVendors = false;
        this.toast.error('Error al cargar proveedores');
        this.cdr.detectChanges();
      },
    });
  }

  private setupVendorSearch(): void {
    this.form.get('vendor_search')?.valueChanges
      .pipe(debounceTime(120), takeUntil(this.destroy$))
      .subscribe((value) => {
        if (value && typeof value !== 'string') {
          return;
        }

        if (typeof value === 'string') {
          this.selectedVendor = null;
          this.form.patchValue({ vendor_id: '', pedimento_number: '' }, { emitEvent: false });
        }

        this.filteredVendors = this.filterVendorsLocally(typeof value === 'string' ? value : '');
        this.cdr.detectChanges();
      });
  }

  onVendorSearchFocus(): void {
    this.filteredVendors = this.filterVendorsLocally(this.currentVendorSearchTerm());
    if (!this.vendorOptions.length && !this.loadingVendors) {
      this.loadVendorOptions();
    }
  }

  currentVendorSearchTerm(): string {
    const value = this.form.get('vendor_search')?.value;
    if (!value || typeof value !== 'string') return '';
    return value.trim().toLowerCase();
  }

  private filterVendorsLocally(term: string): any[] {
    const query = term.trim().toLowerCase();
    if (!query) return this.vendorOptions;
    return this.vendorOptions.filter((vendor) => {
      const haystack = `${vendor.display_name || ''} ${vendor.company_name || ''} ${vendor.name || ''} ${vendor.rfc || ''}`.toLowerCase();
      return haystack.includes(query);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get hasVendor(): boolean {
    return !!this.form.get('vendor_id')?.value;
  }

  /** Sigue el ancho de pantalla para cambiar entre tabla y tarjetas. */
  private watchViewport(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(max-width: 1023.98px)');
    const sync = () => this.compact.set(query.matches);
    sync();
    query.addEventListener('change', sync);
    this.destroyRef.onDestroy(() => query.removeEventListener('change', sync));
  }

  /** Ctrl/Cmd + Enter guarda (escritorio). No aplica con la captura de producto abierta. */
  onSaveShortcut(event: Event): void {
    if (this.addProductModalOpen || this.saving) return;
    event.preventDefault();
    this.save();
  }

  get inlineProductResults(): VendorCatalogProduct[] {
    const term = this.inlineProductTerm.toLowerCase().trim();
    if (!term) return this.vendorProducts;
    return this.vendorProducts.filter((product) => {
      const haystack = `${product.product_name || ''} ${product.product_sku || product.sku || ''}`.toLowerCase();
      return haystack.includes(term);
    });
  }

  onInlineProductSearch(value: unknown): void {
    this.inlineProductTerm = typeof value === 'string' ? value : '';
  }

  /** Listas de búsqueda (en línea y del modal): se cierran al elegir para que no queden encima en iPad. */
  @ViewChildren(MatAutocompleteTrigger) private acTriggers?: QueryList<MatAutocompleteTrigger>;

  private closeProductLists(): void {
    this.acTriggers?.forEach((trigger) => trigger.closePanel());
    const active = document.activeElement as HTMLElement | null;
    active?.blur?.();
  }

  /** El input en línea queda vacío al elegir: la captura sigue en el modal de agregar. */
  displayInlineProduct = (): string => '';

  /** Elegir en la búsqueda abre la captura (UOM, costo, moneda, impuestos) con el producto ya puesto. */
  onInlineProductPicked(product: VendorCatalogProduct | null): void {
    this.inlineProductTerm = '';
    this.closeProductLists();
    if (!product) return;
    this.openAddProductModal();
    if (this.addProductModalOpen) {
      this.onProductSelectedForModal(product);
      // La lista del modal se abre sola al pintarse (foco / toque en iPad): se cierra después.
      setTimeout(() => this.closeProductLists(), 0);
      setTimeout(() => this.closeProductLists(), 250);
    }
  }

  /** "+ Nota" como en orden de venta: la nota de la línea se abre al pedirla. */
  isNoteOpen(item: LineItem): boolean {
    return !!(item as LineItem & { note_open?: boolean }).note_open || !!item.notes?.trim();
  }

  openLineNote(item: LineItem, inputId: string): void {
    (item as LineItem & { note_open?: boolean }).note_open = true;
    this.cdr.detectChanges();
    setTimeout(() => (document.getElementById(inputId) as HTMLTextAreaElement | null)?.focus(), 0);
  }

  /** Botones − / + de la tarjeta: suma o resta 1 sin bajar de 1. */
  stepQty(item: LineItem, delta: number): void {
    const current = Number(item.quantity) || 0;
    const next = Math.round((current + delta) * 1000) / 1000;
    if (next < 1 && delta < 0) {
      if (current > 1) item.quantity = 1;
      return;
    }
    item.quantity = Math.max(next, 0.001);
  }

  /** Importe estimado del renglón: cantidad × costo + IVA + IEPS (el servidor calcula el definitivo). */
  lineNet(item: LineItem): number {
    return (Number(item.quantity) || 0) * (Number(item.unit_total) || 0);
  }

  lineTotal(item: LineItem): number {
    const net = this.lineNet(item);
    const iva = this.showIva ? (Number(item.iva_percentage) || 0) : 0;
    const ieps = this.showIeps ? (Number(item.ieps_percentage) || 0) : 0;
    return net + (net * iva) / 100 + (net * ieps) / 100;
  }

  get draftSubtotal(): number {
    return this.lineItems.reduce((sum, item) => sum + this.lineNet(item), 0);
  }

  get draftIva(): number {
    if (!this.showIva) return 0;
    return this.lineItems.reduce((sum, item) => sum + (this.lineNet(item) * (Number(item.iva_percentage) || 0)) / 100, 0);
  }

  get draftIeps(): number {
    if (!this.showIeps) return 0;
    return this.lineItems.reduce((sum, item) => sum + (this.lineNet(item) * (Number(item.ieps_percentage) || 0)) / 100, 0);
  }

  get draftTotal(): number {
    return this.draftSubtotal + this.draftIva + this.draftIeps;
  }

  formatMoney(value: number): string {
    const amount = Number.isFinite(value) ? value : 0;
    return new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  }

  onVendorChange(): void {
    const vendorId = this.form.get('vendor_id')?.value;
    if (!vendorId) {
      this.selectedVendor = null;
      this.form.patchValue({ pedimento_number: '' }, { emitEvent: false });
      this.vendorProducts = [];
      this.lineItems = [];
      this.resetAddProductForm();
      return;
    }

    this.loadingProducts = true;
    this.purchaseOrderService.getVendorProducts(vendorId).subscribe({
      next: (products) => {
        this.vendorProducts = products;
        if (!this.isCloning) this.lineItems = [];
        this.resetAddProductForm();
        this.loadingProducts = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Error loading vendor products:', error);
        this.toast.error('Error al cargar productos del proveedor');
        this.loadingProducts = false;
        this.cdr.detectChanges();
      }
    });
  }

  onVendorSelected(vendor: any): void {
    if (!vendor) return;
    this.selectedVendor = vendor;
    const patch: Record<string, string> = {
      vendor_id: vendor.id,
      vendor_search: vendor.display_name
    };
    if (vendor.vendor_type !== 'INTERNATIONAL') {
      patch['pedimento_number'] = '';
    }
    this.form.patchValue(patch, { emitEvent: false });
    this.onVendorChange();
  }

  get isInternationalVendor(): boolean {
    return this.selectedVendor?.vendor_type === 'INTERNATIONAL';
  }

  pedimentoError(): string | null {
    const control = this.form.get('pedimento_number');
    const message = control?.errors?.['pedimentoFormat']?.message as string | undefined;
    if (!message) {
      return null;
    }
    const digits = String(control.value ?? '').replace(/\D/g, '').length;
    if (control.touched || digits >= 15) {
      return message;
    }
    return null;
  }

  canAddVendorInvoice(): boolean {
    return this.vendorInvoiceInputs().length < this.vendorInvoiceMaxCount;
  }

  addVendorInvoice(): void {
    if (!this.canAddVendorInvoice()) {
      return;
    }
    this.vendorInvoiceInputs.update((current) => [...current, '']);
  }

  removeVendorInvoice(index: number): void {
    this.vendorInvoiceInputs.update((current) => {
      const next = current.filter((_, i) => i !== index);
      return next.length ? next : [''];
    });
  }

  updateVendorInvoice(index: number, value: string): void {
    this.vendorInvoiceInputs.update((current) =>
      current.map((item, i) => (i === index ? value : item))
    );
  }

  openCreateVendor(): void {
    this.dialog.open(VendorDetailModalComponent, {
      ...VENDOR_FORM_DIALOG_CONFIG,
      data: { vendor: null },
    }).afterClosed().subscribe((created?: Vendor) => {
      if (!created) return;
      this.applySelectedVendor(created, true);
    });
  }

  openSelectedVendorDetail(): void {
    const vendorId = this.form.get('vendor_id')?.value;
    if (!vendorId) {
      this.toast.warning('Selecciona un proveedor primero');
      return;
    }

    const openModal = (vendor: Vendor) => {
      this.dialog.open(VendorDetailModalComponent, {
        ...VENDOR_FORM_DIALOG_CONFIG,
        data: { vendor },
      }).afterClosed().subscribe((updated?: Vendor) => {
        if (!updated) return;
        this.applySelectedVendor(updated, false);
      });
    };

    this.vendorService.getVendor(String(vendorId)).subscribe({
      next: (vendor) => openModal(vendor),
      error: () => {
        if (this.selectedVendor?.id) {
          openModal(this.selectedVendor);
          return;
        }
        this.toast.error('No se pudo cargar el proveedor');
      },
    });
  }

  displayVendor(vendor: any): string {
    if (!vendor) return '';
    if (typeof vendor === 'string') return vendor;
    return vendor?.display_name || this.formatVendorLabel(vendor) || '';
  }

  private applySelectedVendor(vendor: Vendor, reloadProducts: boolean): void {
    const displayName = this.formatVendorLabel(vendor);
    this.selectedVendor = { ...vendor, display_name: displayName };
    const patch: Record<string, string> = {
      vendor_id: vendor.id,
      vendor_search: displayName,
    };
    if (vendor.vendor_type !== 'INTERNATIONAL') {
      patch['pedimento_number'] = '';
    }
    this.form.patchValue(patch, { emitEvent: false });
    const exists = this.vendorOptions.some((row) => row.id === vendor.id);
    if (!exists) {
      this.vendorOptions = sortVendorsByLabel(
        [this.selectedVendor, ...this.vendorOptions],
        (row) => row.display_name || '',
      );
    }
    this.filteredVendors = this.filterVendorsLocally('');
    if (reloadProducts) {
      this.onVendorChange();
    }
    this.cdr.detectChanges();
  }

  private formatVendorLabel(vendor: any): string {
    return formatVendorPickerLabel(vendor);
  }

  get filteredProductsForModal(): VendorCatalogProduct[] {
    const term = this.currentProductSearchTerm();
    if (!term) return this.vendorProducts;
    return this.vendorProducts.filter((product) => {
      const haystack = `${product.product_name || ''} ${product.product_sku || product.sku || ''}`.toLowerCase();
      return haystack.includes(term);
    });
  }

  get selectedProductUoms(): VendorCatalogUom[] {
    if (!this.selectedProduct) return [];
    return this.selectedProduct?.uoms || [];
  }

  get selectedProductHasVendorCost(): boolean {
    return this.productHasVendorCost(this.selectedProduct);
  }

  get orderCurrency(): VendorCostCurrency | null {
    const first = this.lineItems[0]?.currency;
    return normalizeVendorCostCurrency(first);
  }

  get selectedUom(): VendorCatalogUom | undefined {
    return this.selectedProductUoms.find((row) => row.uom_id === this.selectedUomId);
  }

  get selectedLineCurrency(): VendorCostCurrency {
    return this.selectedUomCurrency ?? this.selectedCurrency;
  }

  get selectedUomCurrency(): VendorCostCurrency | null {
    return normalizeVendorCostCurrency(this.selectedUom?.currency);
  }

  get selectedCurrencyMismatch(): boolean {
    const order = this.orderCurrency;
    const product = this.selectedLineCurrency;
    return !!order && order !== product;
  }

  get currencyMismatchText(): string {
    const order = this.orderCurrency;
    if (!order || !this.selectedCurrencyMismatch) return '';
    return currencyMismatchMessage(order, this.selectedLineCurrency);
  }

  get canConfirmAddProduct(): boolean {
    return !!(
      this.selectedProduct &&
      this.selectedUomId &&
      Number(this.selectedQuantity) > 0 &&
      !this.selectedCurrencyMismatch
    );
  }

  productHasVendorCost(product: VendorCatalogProduct | null): boolean {
    if (!product) return false;
    if (typeof product.has_vendor_cost === 'boolean') {
      return product.has_vendor_cost;
    }
    return (product.uoms || []).length > 0;
  }

  private currentProductSearchTerm(): string {
    const raw =
      typeof this.productSearchTerm === 'string'
        ? this.productSearchTerm
        : this.getProductOptionLabel(this.productSearchTerm);
    return String(raw || '').toLowerCase().trim();
  }

  openAddProductModal(): void {
    if (!this.form.get('vendor_id')?.value) {
      this.toast.warning('Selecciona un proveedor antes de agregar productos');
      return;
    }
    this.addProductModalOpen = true;
    this.resetAddProductForm();
  }

  closeAddProductModal(): void {
    this.addProductModalOpen = false;
  }

  onProductSelectedForModal(product: any): void {
    this.closeProductLists();
    this.selectedProduct = product;
    this.productSearchTerm = product;
    const firstUom = (product?.uoms || [])[0];
    this.selectedUomId = firstUom?.uom_id || '';
    this.applySelectedUom();
  }

  /** Ver / configurar el producto en otra pestaña; al volver a esta, se recarga su costo. */
  openSelectedProductDetail(): void {
    const productId = this.selectedProduct?.product_id;
    if (!productId) {
      this.toast.warning('Selecciona un producto primero');
      return;
    }
    this.closeProductLists();
    const uomIdToRestore = this.selectedUomId;
    const tab = this.canViewCost ? 'costos' : 'detalles';
    const url = `/products?open=${encodeURIComponent(productId)}&tab=${tab}`;
    window.open(url, '_blank', 'noopener');
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
      if (this.addProductModalOpen && this.selectedProduct?.product_id === productId) {
        this.refreshSelectedProductFromVendor(productId, uomIdToRestore);
      }
    };
    setTimeout(() => {
      document.addEventListener('visibilitychange', onBack);
      window.addEventListener('focus', onBack);
    }, 500);
  }

  private refreshSelectedProductFromVendor(productId: string, preferredUomId: string): void {
    const vendorId = this.form.get('vendor_id')?.value;
    if (!vendorId) return;

    this.purchaseOrderService.getVendorProducts(vendorId).subscribe({
      next: (products) => {
        this.vendorProducts = products;
        const wasMissingCost = !this.productHasVendorCost(this.selectedProduct);
        const updated = products.find((product) => product.product_id === productId);
        if (!updated) {
          this.toast.warning('El producto sigue sin costo de proveedor. Puedes capturarlo aquí o configurarlo en el producto.');
          this.cdr.detectChanges();
          return;
        }

        this.selectedProduct = updated;
        this.productSearchTerm = updated;
        this.selectedUomId = preferredUomId || updated.uoms?.[0]?.uom_id || '';
        this.applySelectedUom();

        if (!this.productHasVendorCost(updated)) {
          this.toast.info('Sin costo de proveedor. Captura costo y moneda para agregarlo.');
          this.cdr.detectChanges();
          return;
        }

        if (wasMissingCost) {
          this.toast.success('Costo de proveedor actualizado. Ya puedes agregar el producto.');
        }

        this.cdr.detectChanges();
      },
      error: () => {
        this.toast.error('No se pudo actualizar la información del producto');
      },
    });
  }

  setSelectedCurrency(currency: VendorCostCurrency): void {
    if (this.selectedCurrencyLocked) return;
    this.selectedCurrency = currency;
  }

  onSelectedUomChange(): void {
    this.applySelectedUom();
  }

  private applySelectedUom(): void {
    const uom = this.selectedUom;
    if (!uom) {
      this.selectedCurrencyLocked = false;
      this.selectedCurrency = this.orderCurrency ?? 'MXN';
      this.selectedUnitTotal = null;
      this.selectedIva = null;
      this.selectedIeps = null;
      return;
    }

    const locked = this.selectedUomCurrency;
    if (locked) {
      this.selectedCurrency = locked;
      this.selectedCurrencyLocked = true;
    } else if (this.orderCurrency) {
      this.selectedCurrency = this.orderCurrency;
      this.selectedCurrencyLocked = true;
    } else {
      this.selectedCurrency = 'MXN';
      this.selectedCurrencyLocked = false;
    }

    this.selectedUnitTotal = catalogInputNumber(uom.cost);
    this.selectedIva = this.showIva ? catalogInputNumber(uom.iva_percentage) : 0;
    this.selectedIeps = this.showIeps ? catalogInputNumber(uom.ieps_percentage) : 0;
  }

  confirmAddProduct(): void {
    if (!this.selectedProduct || !this.selectedUomId) {
      this.toast.warning('Selecciona producto y UOM');
      return;
    }
    if (this.selectedCurrencyMismatch) {
      this.toast.warning(this.currencyMismatchText);
      return;
    }
    const quantity = Number(this.selectedQuantity || 0);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      this.toast.warning('Cantidad inválida');
      return;
    }

    const newItem: LineItem = {
      product_id: this.selectedProduct.product_id,
      product_name: this.selectedProduct.product_name,
      product_sku: this.selectedProduct.product_sku || this.selectedProduct.sku || '',
      uom_id: this.selectedUomId,
      quantity,
      unit_total: this.selectedUnitTotal,
      iva_percentage: this.showIva ? this.selectedIva : 0,
      iva_unit: 0,
      ieps_percentage: this.showIeps ? this.selectedIeps : 0,
      ieps_unit: 0,
      currency: this.selectedLineCurrency,
      notes: '',
    };
    this.calculateTotals(newItem);
    this.lineItems.push(newItem);
    this.closeAddProductModal();
  }

  private resetAddProductForm(): void {
    this.productSearchTerm = '';
    this.selectedProduct = null;
    this.selectedUomId = '';
    this.selectedQuantity = null;
    this.selectedUnitTotal = null;
    this.selectedIva = null;
    this.selectedIeps = null;
    this.selectedCurrency = this.orderCurrency ?? 'MXN';
    this.selectedCurrencyLocked = !!this.orderCurrency;
  }

  getAvailableQty(product: any): number {
    const raw = product?.available_quantity ?? product?.available_qty ?? product?.stock ?? product?.on_hand ?? product?.inventory_qty ?? 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  getProductOptionLabel(product: any): string {
    const name = product?.product_name || 'Producto';
    const productSku = product?.product_sku || product?.sku || '';
    const sku = productSku ? ` | SKU: ${productSku}` : '';
    const missing = this.productHasVendorCost(product) ? '' : ' · Sin costo de proveedor';
    return `${name}${sku}${missing}`;
  }

  displayProductSearch(): string {
    return this.selectedProduct ? this.getProductOptionLabel(this.selectedProduct) : '';
  }

  displayProduct(value: any): string {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return this.getProductOptionLabel(value);
  }

  removeLineItem(index: number): void {
    this.lineItems.splice(index, 1);
  }

  calculateTotals(item: LineItem): void {
    const unit = Number(item.unit_total || 0);
    const iva = this.showIva ? Number(item.iva_percentage || 0) : 0;
    const ieps = this.showIeps ? Number(item.ieps_percentage || 0) : 0;
    if (!this.showIva) item.iva_percentage = 0;
    if (!this.showIeps) item.ieps_percentage = 0;
    item.iva_unit = (unit * iva) / 100;
    item.ieps_unit = (unit * ieps) / 100;
  }

  getProductUoms(lineItemIndex: number): any[] {
    const item = this.lineItems[lineItemIndex];
    if (!item.product_id) return [];
    
    const product = this.vendorProducts.find(p => p.product_id === item.product_id);
    return product?.uoms || [];
  }

  onProductChange(lineItemIndex: number): void {
    const item = this.lineItems[lineItemIndex];
    const product = this.vendorProducts.find(p => p.product_id === item.product_id);
    
    if (product && product.uoms && product.uoms.length > 0) {
      // Set default UOM to the first one
      const defaultUom = product.uoms[0];
      item.uom_id = defaultUom.uom_id;
      item.unit_total = catalogInputNumber(defaultUom.cost);
      item.iva_percentage = catalogInputNumber(defaultUom.iva_percentage);
      item.ieps_percentage = catalogInputNumber(defaultUom.ieps_percentage);
      this.calculateTotals(item);
    }
  }

  onUomChange(lineItemIndex: number): void {
    const item = this.lineItems[lineItemIndex];
    const product = this.vendorProducts.find(p => p.product_id === item.product_id);
    
    if (product && product.uoms) {
      const selectedUom = product.uoms.find(u => u.uom_id === item.uom_id);
      if (selectedUom) {
        const uomCurrency = normalizeVendorCostCurrency(selectedUom.currency);
        if (uomCurrency && this.orderCurrency && uomCurrency !== this.orderCurrency) {
          this.toast.warning(currencyMismatchMessage(this.orderCurrency, uomCurrency));
        }
        item.unit_total = catalogInputNumber(selectedUom.cost);
        item.iva_percentage = this.showIva ? catalogInputNumber(selectedUom.iva_percentage) : 0;
        item.ieps_percentage = this.showIeps ? catalogInputNumber(selectedUom.ieps_percentage) : 0;
        item.currency = uomCurrency ?? item.currency ?? this.orderCurrency ?? 'MXN';
        this.calculateTotals(item);
      }
    }
  }

  save(): void {
    if (!this.form.valid || this.lineItems.length === 0) {
      this.form.markAllAsTouched();
      const pedimentoMessage = this.form.get('pedimento_number')?.errors?.['pedimentoFormat']?.message;
      this.toast.warning(pedimentoMessage || 'Por favor completa todos los campos y agrega al menos un producto');
      return;
    }

    this.saving = true;
    const fv = this.form.getRawValue();
    const paymentCurrency = this.orderCurrency ?? this.lineItems[0]?.currency ?? 'MXN';
    const line_items = this.lineItems.map((li) => ({
      product_id: li.product_id,
      uom_id: li.uom_id,
      quantity: Number(li.quantity),
      unit_total: Number(li.unit_total || 0),
      iva_percentage: this.showIva ? Number(li.iva_percentage || 0) : 0,
      ieps_percentage: this.showIeps ? Number(li.ieps_percentage || 0) : 0,
      currency: li.currency || paymentCurrency,
      ...(li.notes?.trim() ? { notes: li.notes.trim() } : {}),
    }));

    const payload: WritePurchaseOrderDto = {
      fiscal_configuration_id: fv.fiscal_configuration_id,
      billing_branch_id: fv.billing_branch_id,
      warehouse_id: fv.warehouse_id,
      vendor_id: fv.vendor_id,
      expected_delivery_date: fv.expected_delivery_date,
      payment_currency: paymentCurrency,
      line_items
    };

    const ps = (fv.payment_status || '').trim();
    if (ps) {
      payload.payment_status = ps === 'Pagada' ? 'Pagado' : ps;
    }
    const notes = (fv.notes || '').trim();
    if (notes) {
      payload.notes = notes;
    }
    if (this.isInternationalVendor) {
      const parsed = parsePedimentoNumber(fv.pedimento_number);
      payload.pedimento_number = parsed.valid
        ? parsed.formatted
        : String(fv.pedimento_number || '').trim() || null;
    }
    payload.vendor_invoice_numbers = collectVendorInvoiceInputs(this.vendorInvoiceInputs());

    this.purchaseOrderService.createOrder(payload).subscribe({
      next: (order) => {
        this.saving = false;
        this.cdr.detectChanges();
        this.toast.success(
          this.isCloning
            ? `Orden ${order?.folio ?? ''} creada desde ${this.cloneFolio ?? 'el original'}`.replace(/\s+/g, ' ')
            : 'Orden de compra creada exitosamente',
        );
        this.dialogRef.close(order);
      },
      error: (error) => {
        this.saving = false;
        this.cdr.detectChanges();
        console.error('Error creating order:', error);
        const errorMessage = error.message || error.error?.message || 'Error al crear la orden de compra';
        this.toast.error(errorMessage);
      }
    });
  }

  cancel(): void {
    this.dialogRef.close();
  }
}
