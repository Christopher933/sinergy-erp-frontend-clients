import { openOrderConfirmation } from '../order-confirmation-dialog/order-confirmation-dialog.component';
import { AfterViewInit, Component, OnInit, OnDestroy, Inject, ChangeDetectorRef, DestroyRef, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { CustomerEditModalComponent } from '../../../customers/components/customer-edit-modal/customer-edit-modal.component';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { SUBMODULES } from '../../../../core/config/submodules';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { Observable, Subject, Subscription, forkJoin, from } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, filter, map, mergeMap, switchMap, takeUntil } from 'rxjs/operators';
import { of } from 'rxjs';
import { SalesOrderService } from '../../services/sales-order.service';
import { QuotationService } from '../../../quotations/services/quotation.service';
import { ProductService } from '../../../settings/services/product.service';
import { SalesOrderSaleScope } from '../../models/sales-order.model';
import {
  SalesOrderCreationFieldKey,
  SalesOrderCreationSettings,
  defaultSalesOrderCreationSettings,
  estimatedDateRequired,
  missingForMinimum,
  orderRouteRequired,
  showEstimatedDeliveryDate,
  showOrderRoute,
} from '../../models/sales-order-creation-settings.model';
import {
  AssignClientRouteModalComponent,
} from '../../../customers/components/assign-client-route-modal/assign-client-route-modal.component';
import { UoMCatalog } from '../../../settings/models/product.model';
import { CustomerService } from '../../../../core/services/customer.service';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { BranchService } from '../../../settings/services/branch.service';
import { Branch } from '../../../settings/models/branch.model';
import { isFiscalFlagOn } from '../../../settings/utils/fiscal-tax-flags.util';
import { ExchangeRateService } from '../../../../core/services/exchange-rate.service';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { ProductDetailModalComponent } from '../../../settings/components/product-detail-modal/product-detail-modal.component';
import {
  PRICE_LIST_FALLBACK_TOOLTIP,
  priceListFallbackLabel,
  priceListOptionId,
  resolvePriceListOption,
} from '../../../../core/utils/price-list-fallback.util';
import { CloneBannerComponent } from '../../../../core/components/clone-banner/clone-banner.component';
import { isAdvanceConceptSku } from '../../../quotations/components/advance-wizard-dialog/advance-wizard-dialog.component';
import {
  OrderCloneChangeTracker,
  OrderCloneSnapshot,
  OrderCloneSource,
  orderCloneLineKey,
  orderCloneTitle,
  readOrderCloneSource,
} from '../../../../core/utils/order-clone.util';

import { TimeFieldComponent } from '../../../../core/components/time-field/time-field.component';
import { ConfirmDialogComponent } from '../../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';
import { formatTime12 } from '../../../../core/utils/time-input.util';
import { SalesOrderChangedLine, SalesOrderChanges } from '../../models/sales-order-changes.model';
import { SalesOrderDraft, SalesOrderDraftService } from '../../services/sales-order-draft.service';
import { SalesOrderAiSessionService } from '../../services/sales-order-ai-session.service';
import { ProductMovementsDialogComponent } from '../product-movements-dialog/product-movements-dialog.component';
import {
  OrderChangeNoticeDialogComponent,
  OrderChangeNoticeDialogResult,
} from '../order-change-notice-dialog/order-change-notice-dialog.component';

/** Lo que se compara al modificar una orden (solo se manda lo que cambió). */
type EditableLineValues = Required<Omit<SalesOrderChangedLine, 'id'>>;

interface LineItem {
  /** Renglón que ya existe en la orden (al modificarla). */
  line_id?: string;
  product_id: string;
  product_uom_id: string;
  product_name?: string;
  product_sku?: string;
  description?: string;
  item_kind?: 'goods' | 'service';
  available_quantity?: number;
  warehouse_names?: string[];
  uom_name?: string;
  uoms?: any[];
  pricing_options?: any[];
  selected_pricing_option_id?: string;
  /** Lista de donde salió el precio cuando la del cliente no tenía (PRE-02). */
  price_fallback_list_id?: string;
  /** Pista "Precio de L3" junto al selector de lista. */
  price_fallback_label?: string;
  /** Producto Sobre pedido (VEN-01): se marca en la línea y avisa a Compras al guardar. */
  is_special_order?: boolean;
  product_discount_id?: string;
  quantity: number;
  unit_price: number;
  discount_percentage: number;
  iva_percentage: number;
  ieps_percentage: number;
  notes?: string;
  /** Concepto libre de la OV origen (solo al clonar una OV; reemplaza el nombre en PDF y factura). */
  custom_description?: string;
  /** La nota de la línea se muestra solo al pedirla ("+ Nota") o si ya trae texto. */
  note_open?: boolean;
  /** Móvil: la tarjeta muestra UOM, lista, descuento e impuestos solo al abrirla. */
  details_open?: boolean;
}

@Component({
  selector: 'app-create-sales-order-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, CloneBannerComponent, TimeFieldComponent],
  templateUrl: './create-sales-order-modal.component.html',
  styleUrl: './create-sales-order-modal.component.scss'
})
export class CreateSalesOrderModalComponent implements OnInit, AfterViewInit, OnDestroy {
  /**
   * Atajos del alta (las F se van a funciones de Windows en algunas laptops):
   * Ctrl+B buscar cliente · Ctrl+I nuevo cliente · Ctrl+1 datos · Ctrl+2 productos (Alt+1/2 también).
   * Ctrl+H historial del producto · Ctrl+Enter guarda (en la plantilla).
   */
  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    // Solo si este diálogo es el de hasta arriba (no cuando está abierto el alta de cliente u otro).
    const open = this.dialog.openDialogs;
    if (open.length && open[open.length - 1] !== this.dialogRef) return;
    const ctrl = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
    const alt = event.altKey && !event.ctrlKey && !event.metaKey;
    if (ctrl && event.code === 'KeyB') {
      event.preventDefault();
      this.focusCustomerSearch();
      return;
    }
    if (ctrl && event.code === 'KeyI') {
      event.preventDefault();
      if (!this.isEditingQuotation && !this.isEditingOrder) this.openCreateCustomerModal();
      return;
    }
    if (event.ctrlKey && ctrl && event.code === 'KeyH' && this.rules.product_history) {
      event.preventDefault();
      this.openFocusedProductHistory();
      return;
    }
    if ((ctrl || alt) && (event.code === 'Digit1' || event.code === 'Numpad1')) {
      event.preventDefault();
      this.setTab('data');
      return;
    }
    if ((ctrl || alt) && (event.code === 'Digit2' || event.code === 'Numpad2')) {
      event.preventDefault();
      this.setTab('products');
    }
  }

  /**
   * Captura lineal tipo CONTPAQi: al abrir queda el foco en la fecha (o en el cliente),
   * Enter pasa al siguiente campo y al terminar los datos se va a la búsqueda de productos.
   */
  ngAfterViewInit(): void {
    // Desde "Crear orden con IA" los datos ya vienen capturados: abre en Productos.
    if (this.isEditingQuotation || this.data?.aiOrder || this.isEditingOrder || this.data?.draftId) return;
    setTimeout(() => {
      const first = this.navFields()[0];
      if (first) this.focusNavField(first);
    }, 250);
  }

  /** Enter avanza al siguiente campo; Shift+Enter regresa (en Notas, Shift+Enter es salto de línea). */
  onDataKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const target = event.target as HTMLElement | null;
    if (!target?.hasAttribute('data-nav')) return;
    // Con la lista del cliente abierta, Enter elige la opción marcada.
    if (target.getAttribute('aria-expanded') === 'true') return;
    const isTextarea = target.tagName === 'TEXTAREA';
    if (isTextarea && event.shiftKey) return;
    event.preventDefault();
    this.moveNav(target, event.shiftKey && !isTextarea ? -1 : 1);
  }

  /** Ayuda del tipo de orden (se muestra al pasar el mouse para no llenar la pantalla). */
  get saleScopeHint(): string {
    if (this.saleScope === 'services') return 'Solo cobro de servicios. No pide inventario ni Mesa de Control.';
    if (this.saleScope === 'combined') return 'Puedes mezclar mercancía y servicios. El surtido solo aplica a productos.';
    return 'Venta de mercancía con stock de la sucursal.';
  }

  /** Cliente elegido en la lista: se aplica y el foco pasa al siguiente campo. */
  onCustomerPicked(customer: any): void {
    this.onCustomerSelected(customer);
    const input = this.customerSearchInput?.nativeElement;
    if (input) setTimeout(() => this.moveNav(input, 1), 0);
  }

  private navFields(): HTMLElement[] {
    const root = this.host.nativeElement.querySelector('.oc-top');
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLElement>('[data-nav]'))
      .filter((el) => !(el as HTMLInputElement).disabled && el.getClientRects().length > 0)
      .sort((a, b) => Number(a.dataset['nav']) - Number(b.dataset['nav']));
  }

  private moveNav(from: HTMLElement, step: 1 | -1): void {
    const fields = this.navFields();
    const next = fields[fields.indexOf(from) + step];
    if (next) {
      this.focusNavField(next);
    } else if (step > 0) {
      this.setTab('products');
    }
  }

  private focusNavField(el: HTMLElement): void {
    el.focus();
    if (el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'number')) el.select();
    // En la fecha se abre el calendario (la hora no). showPicker pide un clic reciente: si no, se queda solo el foco.
    if (el instanceof HTMLInputElement && el.type === 'date') {
      try {
        el.showPicker?.();
      } catch {
        /* sin gesto del usuario: el navegador no deja abrirlo */
      }
    }
    // Al llegar al cliente sin elegir, se abre la lista para empezar a buscar.
    if (el === this.customerSearchInput?.nativeElement && !this.form.get('customer_id')?.value) {
      this.customerSearchTrigger?.openPanel();
    }
  }

  /**
   * Renglones: Enter en Cantidad → Precio → regresa a buscar otro producto.
   * Flechas arriba/abajo cambian de renglón en la misma columna.
   */
  /** Orden del Enter en el renglón: Cantidad → Nota → Precio → buscar otro producto (Shift+Enter regresa). */
  private static readonly LINE_FLOW: ('qty' | 'note' | 'price')[] = ['qty', 'note', 'price'];

  onLineKeydown(event: KeyboardEvent, index: number, col: 'qty' | 'note' | 'price'): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const flow = CreateSalesOrderModalComponent.LINE_FLOW;
      const next = flow.indexOf(col) + (event.shiftKey ? -1 : 1);
      if (next >= flow.length) this.focusProductSearch();
      else if (next >= 0) this.focusLineCell(index, flow[next]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const nextIndex = index + (event.key === 'ArrowDown' ? 1 : -1);
      if (nextIndex < 0) return;
      event.preventDefault();
      if (nextIndex >= this.lineItems.length) this.focusProductSearch();
      else this.focusLineCell(nextIndex, col);
    }
  }

  /** Después de elegir una lista, el foco regresa al precio para seguir con Enter. */
  focusLinePrice(index: number): void {
    this.focusLineCell(index, 'price');
  }

  private focusLineCell(index: number, col: 'qty' | 'note' | 'price'): void {
    setTimeout(() => {
      this.cdr.detectChanges();
      const el = this.host.nativeElement.querySelector<HTMLInputElement>(`[data-line="${index}"][data-col="${col}"]`);
      if (!el) return;
      el.focus();
      el.select();
    }, 0);
  }

  focusCustomerSearch(): void {
    this.activeTab.set('data');
    setTimeout(() => {
      const input = this.customerSearchInput?.nativeElement;
      if (!input || input.disabled) return;
      input.focus();
      input.select();
    }, 0);
  }

  setTab(tab: 'data' | 'products'): void {
    this.activeTab.set(tab);
    if (tab === 'products' && !this.compact()) {
      setTimeout(() => this.productSearchInput?.nativeElement.focus(), 0);
    }
  }

  isNoteOpen(item: LineItem): boolean {
    return !!item.note_open || !!item.notes?.trim();
  }

  toggleLineDetails(item: LineItem): void {
    item.details_open = !item.details_open;
  }

  /** Resumen de la tarjeta móvil cerrada: "Pie Tabla · Sugerido · Desc 5% · IVA 16%". */
  lineDetailSummary(item: LineItem, index: number): string {
    const uom = this.getProductUoms(index).find((row) => (row.id || row.product_uom_id || row.uom_id) === item.product_uom_id);
    const parts: string[] = [uom?.uom_name || uom?.name || item.uom_name || 'Sin UOM'];
    const option = this.lineVisiblePricingOptions(item).find(
      (row) => String(row.price_list_id || row.id || '') === String(item.selected_pricing_option_id || ''),
    );
    parts.push(item.price_fallback_label || option?.price_list_name || 'Sugerido');
    if (Number(item.discount_percentage) > 0) parts.push(`Desc ${Number(item.discount_percentage)}%`);
    if (this.showIva) parts.push(`IVA ${Number(item.iva_percentage) || 0}%`);
    if (this.showIeps && Number(item.ieps_percentage) > 0) parts.push(`IEPS ${Number(item.ieps_percentage)}%`);
    return parts.join(' · ');
  }

  /** Precio de la lista elegida (o el sugerido de la unidad si no hay lista). */
  private listPrice(item: LineItem): number | null {
    if (item.selected_pricing_option_id) {
      const option = (item.pricing_options || []).find(
        (row) => String(row.price_list_id || row.id || '') === String(item.selected_pricing_option_id),
      );
      return option ? Number(option.price ?? 0) : null;
    }
    const uom = (item.uoms || []).find((row: any) => (row.id || row.product_uom_id || row.uom_id) === item.product_uom_id);
    return uom ? Number(uom.cost ?? 0) : null;
  }

  /** Precio sugerido de la unidad (para la opción "Sugerido" del combo). */
  suggestedPrice(item: LineItem, index: number): number {
    const uom = this.getProductUoms(index).find((row) => (row.id || row.product_uom_id || row.uom_id) === item.product_uom_id);
    return Number(uom?.cost ?? 0);
  }

  /** El precio se escribió a mano (ya no es el de la lista elegida). */
  isManualPrice(item: LineItem): boolean {
    const base = this.listPrice(item);
    if (base == null) return false;
    return Math.abs(Number(item.unit_price || 0) - base) > 0.005;
  }

  /** De dónde sale el precio: la lista, el sugerido o "Manual". */
  priceSourceLabel(item: LineItem): string {
    if (this.isManualPrice(item)) return 'Manual';
    if (item.price_fallback_label) return item.price_fallback_label;
    if (!item.selected_pricing_option_id) return 'Sugerido';
    const option = (item.pricing_options || []).find(
      (row) => String(row.price_list_id || row.id || '') === String(item.selected_pricing_option_id),
    );
    return option?.price_list_name || 'Lista';
  }

  /** Elegir precio de una lista (o el sugerido) en el combo; reemplaza un precio escrito a mano. */
  pickLinePrice(index: number, optionId: string): void {
    const item = this.lineItems[index];
    if (!item || optionId === '__manual') return;
    item.selected_pricing_option_id = optionId || '';
    this.onLinePricingOptionChange(index);
    if (!optionId) {
      // "Sugerido": siempre vuelve al precio de la unidad.
      item.unit_price = this.suggestedPrice(item, index);
    }
    if (!this.compact()) this.focusLineCell(index, 'price');
  }

  /** Muestra la nota de la línea y le pone el cursor. */
  openLineNote(item: LineItem, inputId: string): void {
    item.note_open = true;
    setTimeout(() => (document.getElementById(inputId) as HTMLTextAreaElement | null)?.focus(), 0);
  }

  form: FormGroup;
  loading = false;
  saving = false;
  lineItems: LineItem[] = [];
  products: any[] = [];
  loadingProducts = false;

  customers: any[] = [];
  filteredCustomers: any[] = [];
  fiscalConfigurations: any[] = [];
  branches: Branch[] = [];
  /** < 1024px: una columna y renglones como tarjetas. */
  readonly compact = signal(false);
  /** Pestaña visible: datos de la orden o productos. */
  readonly activeTab = signal<'data' | 'products'>('data');
  private readonly destroyRef = inject(DestroyRef);
  productSearchTerm = '';
  selectedProduct: any = null;
  customerPriceListIds: string[] = [];
  /** Todas las listas del cliente; las que cuentan dependen de la razón social de la orden. */
  private customerPriceListRows: Array<{ price_list_id: string; is_default: boolean; list_number?: number | null; fiscal_configuration_id?: string | null }> = [];
  customerDefaultPriceListId = '';
  /** Número (L1, L2…) de la lista predeterminada del cliente; base para tomar la siguiente. */
  customerDefaultPriceListNumber: number | null = null;
  readonly priceFallbackTooltip = PRICE_LIST_FALLBACK_TOOLTIP;
  readonly ivaPresets = [0, 8, 16];

  @ViewChild('productSearchInput') productSearchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('customerSearchInput') customerSearchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('productSearchTrigger') productSearchTrigger?: MatAutocompleteTrigger;
  @ViewChild('customerSearchTrigger') customerSearchTrigger?: MatAutocompleteTrigger;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  @ViewChild('linesEnd') linesEnd?: ElementRef<HTMLElement>;
  refreshingProductUoms = false;
  createServiceModalOpen = false;
  savingService = false;
  uomCatalog: UoMCatalog[] = [];
  newService = {
    name: '',
    description: '',
    sku: '',
    sat_clave: '',
    base_uom_catalog_id: '',
    unit_price: 0,
    iva_percentage: 16,
  };

  private destroy$ = new Subject<void>();
  dailyExchangeRate: number | null = null;
  private productSearch$ = new Subject<string>();
  /** Productos de interés del cliente elegido (regla de la organización). */
  customerProducts: any[] = [];
  onlyCustomerProducts = false;
  private customerProductsKey = '';
  private customerProductsSub?: Subscription;
  private productsSub?: Subscription;
  private customerPriceListSub?: Subscription;
  private customerPriceListRequest = 0;
  private hydrating = false;
  private editingWarehouseId: string | null = null;
  private editingSellerUserId: string | null = null;
  private editingGlobalDiscountId: string | null = null;
  private editingQuotationType: 'POS' | 'MANUAL' | null = null;
  editingFolio: string | null = null;
  /** COM-01: documento origen cuando el modal abre como clon (cotización u OV). */
  readonly cloneSource: OrderCloneSource | null;
  /** Folio del origen ya cargado (el de `data.cloneFrom` mientras llega el detalle). */
  cloneFolio: string | null = null;
  private readonly cloneTracker = new OrderCloneChangeTracker({
    customer_id: 'Cliente',
    fiscal_configuration_id: 'Razón social',
    billing_branch_id: 'Sucursal',
    sale_scope: 'Tipo de venta',
    currency: 'Moneda',
    notes: 'Notas',
  });
  creationSettings: SalesOrderCreationSettings = defaultSalesOrderCreationSettings();

  get asQuotation(): boolean {
    return this.data?.asQuotation === true;
  }

  get quotationId(): string | null {
    const id = this.data?.quotationId;
    return typeof id === 'string' && id.trim() ? id.trim() : null;
  }

  get isEditingQuotation(): boolean {
    return this.asQuotation && !!this.quotationId;
  }

  /** Modificar una orden que ya existe, en esta misma ventana. */
  get editOrderId(): string | null {
    const id = this.data?.editOrderId;
    return !this.asQuotation && typeof id === 'string' && id.trim() ? id.trim() : null;
  }

  get isEditingOrder(): boolean {
    return !!this.editOrderId;
  }

  /** Con qué sale y cómo se cobra (solo con Facturación antes de salir, en órdenes con envío). */
  get showDeliveryBilling(): boolean {
    return !this.asQuotation && !!this.creationSettings.delivery_billing && !!this.form.get('for_shipping')?.value;
  }

  get rules() {
    return this.creationSettings.rules;
  }

  /** Cantidad 0 = «por pesar» (regla de la organización; no aplica a cotizaciones). */
  get zeroQtyAllowed(): boolean {
    return !this.asQuotation && this.rules.allow_zero_quantity;
  }

  /** Productos que se quedan por pesar. */
  get toWeighCount(): number {
    return this.zeroQtyAllowed ? this.lineItems.filter((item) => this.isToWeigh(item)).length : 0;
  }

  isToWeigh(item: LineItem): boolean {
    return this.zeroQtyAllowed && Number(item.quantity || 0) === 0;
  }

  /** Lo que falta para el mínimo de la organización (0 = lo cubre). Solo informa. */
  get missingMinimum(): number {
    if (this.asQuotation || !this.lineItems.length) return 0;
    return missingForMinimum(this.rules, this.draftTotal, this.orderCurrency);
  }

  get isCloning(): boolean {
    return !!this.cloneSource;
  }

  get cloneTitle(): string {
    return orderCloneTitle(this.cloneFolio);
  }

  /** Chips de cambios contra el original (referencia estable para la plantilla). */
  get cloneChanges(): string[] {
    if (!this.cloneTracker.ready) return [];
    return this.cloneTracker.changes(this.cloneSnapshot());
  }

  private cloneSnapshot(): OrderCloneSnapshot {
    const fv = this.form.getRawValue();
    return {
      fields: {
        customer_id: String(fv.customer_id ?? ''),
        fiscal_configuration_id: String(fv.fiscal_configuration_id ?? ''),
        billing_branch_id: String(fv.billing_branch_id ?? ''),
        sale_scope: this.asQuotation ? '' : String(fv.sale_scope ?? ''),
        currency: this.asQuotation ? '' : String(fv.currency ?? ''),
        notes: String(fv.notes ?? ''),
      },
      lines: this.lineItems.map((item) => ({
        key: orderCloneLineKey(item.product_id, item.product_uom_id),
        quantity: Number(item.quantity) || 0,
        price: Number(item.unit_price) || 0,
        notes: [item.notes ?? '', item.custom_description ?? ''].join('|'),
      })),
    };
  }

  get lockLocation(): boolean {
    return this.isEditingQuotation && this.editingQuotationType === 'POS';
  }

  /** Sobre pedido al vender: esas líneas se separan en otra OV al guardar (no en cotización). */
  get splitsSpecialOrders(): boolean {
    return !this.asQuotation && this.canSeeSpecialOrder;
  }

  get specialOrderLines(): LineItem[] {
    return this.splitsSpecialOrders ? this.lineItems.filter((item) => !!item.is_special_order) : [];
  }

  /** Chip Sobre pedido solo si el módulo está prendido para la organización. */
  get canSeeSpecialOrder(): boolean {
    return this.auth.hasFeature(SUBMODULES.specialOrders);
  }

  constructor(
    private fb: FormBuilder,
    private salesOrderService: SalesOrderService,
    private quotationService: QuotationService,
    private fiscalConfigService: FiscalConfigurationService,
    private branchService: BranchService,
    private customerService: CustomerService,
    private productService: ProductService,
    private dialog: MatDialog,
    private toast: ToastService,
    private auth: AuthService,
    private exchangeRateService: ExchangeRateService,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<CreateSalesOrderModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private drafts: SalesOrderDraftService,
    private aiSession: SalesOrderAiSessionService,
  ) {
    this.form = this.fb.group({
      fiscal_configuration_id: ['', Validators.required],
      billing_branch_id: [{ value: '', disabled: true }, Validators.required],
      customer_search: [''],
      customer_id: ['', Validators.required],
      expected_delivery_date: ['', Validators.required],
      expected_delivery_time: [''],
      sale_scope: ['inventory' as SalesOrderSaleScope, Validators.required],
      currency: ['MXN' as 'MXN' | 'USD', Validators.required],
      requires_selection_assembly: [false],
      for_shipping: [false],
      route_id: [''],
      delivery_document: [''],
      delivery_payment: [''],
      notes: ['']
    });
    this.cloneSource = readOrderCloneSource(data, this.asQuotation ? 'quotation' : 'sales-order');
    this.cloneFolio = this.cloneSource?.folio ?? null;
  }

  ngOnInit(): void {
    this.watchViewport();
    this.setupLocationCascade();
    this.productSearch$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((term) => this.loadProducts(term));
    this.form.get('sale_scope')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((scope: SalesOrderSaleScope) => {
        if (!this.hydrating) {
          this.lineItems = [];
          this.resetAddProductForm();
        }
        if (scope === 'services') {
          this.form.patchValue({ requires_selection_assembly: false }, { emitEvent: false });
        }
        if (this.hasBillingBranch && !this.hydrating) {
          this.loadProducts();
        }
        this.cdr.detectChanges();
      });
    this.form.get('for_shipping')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.syncLogisticsValidators());
    this.form.get('customer_search')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((value) => {
      if (typeof value === 'string') {
        const hadCustomer = !!this.form.get('customer_id')?.value;
        this.form.patchValue({ customer_id: '' }, { emitEvent: false });
        if (hadCustomer) {
          this.clearCustomerPriceLists();
        }
      }
      this.filterCustomers(value ?? '');
    });
    // Búsqueda en servidor: el modal solo trae 100 clientes; los demás se buscan al escribir.
    this.form.get('customer_search')?.valueChanges
      .pipe(
        filter((value): value is string => typeof value === 'string'),
        debounceTime(300),
        distinctUntilChanged(),
        filter((value) => value.trim().length >= 2),
        switchMap((value) =>
          this.customerService.getCustomers({ search: value.trim(), limit: 30 }).pipe(catchError(() => of(null))),
        ),
        takeUntil(this.destroy$),
      )
      .subscribe((response) => {
        const rows = (response as any)?.data || [];
        if (!rows.length) return;
        const known = new Set(this.customers.map((c) => c.id));
        const extra = rows
          .filter((row: any) => !known.has(row.id))
          .map((row: any) => ({ ...row, display_name: this.formatCustomerLabel(row) }));
        this.customers = [...this.customers, ...extra];
        const serverIds = new Set(rows.map((row: any) => row.id));
        const search = this.form.get('customer_search')?.value;
        this.filterCustomers(typeof search === 'string' ? search : '');
        // Lo que encontró el servidor (p. ej. por RFC) también se muestra.
        const shown = new Set(this.filteredCustomers.map((c) => c.id));
        const fromServer = this.customers.filter((c) => serverIds.has(c.id) && !shown.has(c.id));
        this.filteredCustomers = [...this.filteredCustomers, ...fromServer];
        this.cdr.detectChanges();
      });
    if (!this.asQuotation) {
      this.exchangeRateService.getDailyExchangeRate().subscribe({
        next: (rate) => {
          const value = Number(rate?.exchange_rate);
          this.dailyExchangeRate = value > 0 ? value : null;
          this.cdr.detectChanges();
        },
        error: () => {
          this.dailyExchangeRate = null;
        },
      });
    }
    this.guardUnsavedEdit();
    void this.initForm();
  }

  get orderCurrency(): 'MXN' | 'USD' {
    return this.form.get('currency')?.value === 'USD' ? 'USD' : 'MXN';
  }

  ngOnDestroy(): void {
    this.stopDraft();
    this.productsSub?.unsubscribe();
    this.customerPriceListSub?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  get hasBillingBranch(): boolean {
    return !!this.form.get('billing_branch_id')?.value;
  }

  get saleScope(): SalesOrderSaleScope {
    return (this.form.get('sale_scope')?.value as SalesOrderSaleScope) || 'inventory';
  }

  get showAssemblyCheckbox(): boolean {
    return !this.asQuotation && this.saleScope !== 'services' && this.showField('requires_selection_assembly');
  }

  get showShippingToggle(): boolean {
    return !this.asQuotation && this.showField('for_shipping');
  }

  showField(key: SalesOrderCreationFieldKey): boolean {
    if (this.asQuotation) {
      return key !== 'currency' && key !== 'requires_selection_assembly' && key !== 'for_shipping';
    }
    const field = this.creationSettings.fields[key];
    if (!field?.visible) return false;
    if (key === 'billing_branch_id' && this.branches.length === 1) return false;
    return true;
  }

  showDeliveryDate(): boolean {
    if (this.asQuotation) return this.showField('expected_delivery_date');
    return showEstimatedDeliveryDate(this.creationSettings.fields, !!this.form.get('for_shipping')?.value);
  }

  estimatedDateMark(): boolean {
    return estimatedDateRequired(this.creationSettings.fields, !!this.form.get('for_shipping')?.value);
  }

  routeRequiredMark(): boolean {
    return orderRouteRequired(
      this.creationSettings.fields,
      this.creationSettings.routes_enabled,
      !!this.form.get('for_shipping')?.value,
    );
  }

  showRouteField(): boolean {
    if (this.asQuotation) return false;
    return showOrderRoute(
      this.creationSettings.fields,
      this.creationSettings.routes_enabled,
      !!this.form.get('for_shipping')?.value,
    );
  }

  routeLabel(routeId: string): string {
    const route = this.creationSettings.routes.find((row) => row.id === routeId);
    return route ? `${route.name} · ${route.code}` : 'Ruta';
  }

  openAssignRoute(): void {
    const customerId = this.form.get('customer_id')?.value;
    const ref = this.dialog.open(AssignClientRouteModalComponent, {
      width: '440px',
      maxWidth: '95vw',
      panelClass: 'assign-route-dialog',
      autoFocus: false,
      data: {
        customerId,
        routes: this.creationSettings.routes,
        selectedRouteId: this.form.get('route_id')?.value || null,
        saveAsDefault: true,
      },
    });
    ref.afterClosed().subscribe((result) => {
      if (!result?.route_id) return;
      if (!this.creationSettings.routes.some((row) => row.id === result.route_id)) {
        this.creationSettings = {
          ...this.creationSettings,
          routes: [
            ...this.creationSettings.routes,
            { id: result.route_id, name: result.route_name, code: result.route_code },
          ],
        };
      }
      this.form.patchValue({ route_id: result.route_id });
      this.cdr.detectChanges();
    });
  }

  fieldRequired(key: SalesOrderCreationFieldKey): boolean {
    if (key === 'fiscal_configuration_id' || key === 'customer') return true;
    if (this.asQuotation) {
      return key === 'billing_branch_id' || key === 'expected_delivery_date';
    }
    const field = this.creationSettings.fields[key];
    return !!field?.visible && !!field?.required;
  }

  get canCreateServiceInline(): boolean {
    return this.saleScope === 'services' || this.saleScope === 'combined';
  }

  /** Título de la sección de renglones según el tipo de orden. */
  get productsTitle(): string {
    return this.saleScope === 'services' ? 'Servicios' : 'Productos';
  }

  /** Ctrl/Cmd + Enter guarda (escritorio). No aplica con el modal de servicio abierto. */
  onSaveShortcut(event: Event): void {
    if (this.createServiceModalOpen || this.saving) return;
    event.preventDefault();
    this.save();
  }

  /** Botones − / + de la tarjeta: suma o resta 1 sin bajar de 1 ni dejar cantidades negativas. */
  stepQty(item: LineItem, delta: number): void {
    const current = Number(item.quantity) || 0;
    const next = Math.round((current + delta) * 1000) / 1000;
    if (this.zeroQtyAllowed) {
      item.quantity = Math.max(next, 0);
      return;
    }
    if (next < 1 && delta < 0) {
      if (current > 1) item.quantity = 1;
      return;
    }
    item.quantity = Math.max(next, 0.001);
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

  get capturePlaceholder(): string {
    return this.saleScope === 'services'
      ? 'Código, SKU o nombre del servicio'
      : 'Código, SKU o nombre';
  }

  get productSearchText(): string {
    return typeof this.productSearchTerm === 'string' ? this.productSearchTerm.trim() : '';
  }

  branchLabel(branch: Branch): string {
    return branch.code?.trim() || branch.display_name?.trim() || '—';
  }

  loadDropdownData(): Promise<void> {
    this.loading = true;

    const settingsRequest = this.asQuotation
      ? Promise.resolve(null)
      : this.salesOrderService.getCreationSettings().toPromise();

    return Promise.all([
      this.fiscalConfigService.listFiscalConfigurations({ status: 'active', limit: 100 }).toPromise(),
      this.customerService.getCustomers({ limit: 100 }).toPromise(),
      settingsRequest,
    ]).then(([fiscalConfigs, customers, settings]) => {
      if (settings) {
        this.creationSettings = settings;
        this.applyCreationSettings();
        const fiscalId = this.form.get('fiscal_configuration_id')?.value;
        if (fiscalId) this.applyFiscalOrderDefaults(String(fiscalId));
      }
      this.fiscalConfigurations = (fiscalConfigs as any)?.data || [];
      const customerRows = (customers as any)?.data || [];
      this.customers = customerRows.map((customer: any) => ({
        ...customer,
        display_name: this.formatCustomerLabel(customer)
      }));
      this.filteredCustomers = [...this.customers];
      this.prefillCustomerIfProvided();
      if (
        !this.isEditingQuotation &&
        !this.isEditingOrder &&
        !this.isCloning &&
        !this.applyDraft() &&
        !this.applyAiOrderPrefill()
      ) {
        this.prefillFiscalAndBranch();
      }
      this.loading = false;
      this.cdr.detectChanges();
    }).catch((error) => {
      console.error('Error loading dropdown data:', error);
      this.toast.error('Error al cargar datos');
      this.loading = false;
      this.cdr.detectChanges();
    });
  }

  private async initForm(): Promise<void> {
    await this.loadDropdownData();
    if (this.isEditingQuotation) {
      await this.hydrateQuotation();
    } else if (this.isEditingOrder) {
      await this.hydrateOrder();
    } else if (this.isCloning) {
      await this.hydrateClone();
    }
    this.startDraft();
  }

  // ---------- Borrador (organizaciones con la regla keep_drafts) ----------

  private draftId = '';
  private draftTimer: ReturnType<typeof setInterval> | null = null;
  private lastDraft = '';
  /** Falso hasta que la captura termina de cargar: así no se pisa el borrador con una ventana vacía. */
  private draftReady = false;
  private readonly saveDraftNow = () => this.saveDraft();

  private startDraft(): void {
    if (this.asQuotation || this.isEditingOrder || !this.rules.keep_drafts) return;
    this.draftId = this.data?.draftId || (this.data?.aiOrder ? 'ai' : this.drafts.newId());
    this.drafts.setOpen(this.draftId);
    // Se guarda mientras se captura: el celular puede cerrar la pestaña sin avisar.
    this.draftTimer = setInterval(this.saveDraftNow, 1500);
    document.addEventListener('visibilitychange', this.saveDraftNow);
    window.addEventListener('pagehide', this.saveDraftNow);
  }

  private stopDraft(): void {
    if (this.draftTimer) clearInterval(this.draftTimer);
    this.draftTimer = null;
    document.removeEventListener('visibilitychange', this.saveDraftNow);
    window.removeEventListener('pagehide', this.saveDraftNow);
    if (!this.draftId) return;
    this.saveDraft();
    this.drafts.setOpen(null);
  }

  /** La orden ya se creó: no queda borrador (ni la conversación con IA de donde salió). */
  private finishDraft(): void {
    if (!this.draftId) return;
    this.drafts.remove(this.draftId);
    if (this.draftId === 'ai') this.aiSession.clear();
    this.draftReady = false;
  }

  private saveDraft(): void {
    const aiPending = Array.isArray(this.data?.aiLines) && this.data.aiLines.length && !this.aiLinesLoaded;
    if (!this.draftId || this.loading || this.hydrating || aiPending) return;
    const form = this.form.getRawValue();
    const typed = typeof form.customer_search === 'string' ? form.customer_search.trim() : '';
    if (!form.customer_id && !this.lineItems.length && !typed) {
      // Nada capturado (o se quitó todo): solo borra lo que esta ventana ya había guardado.
      if (this.draftReady) this.drafts.remove(this.draftId);
      this.lastDraft = '';
      return;
    }
    const content = JSON.stringify([form, this.lineItems]);
    if (content === this.lastDraft) return;
    this.lastDraft = content;
    this.draftReady = true;
    const customer = this.customers.find((row) => String(row.id) === String(form.customer_id));
    this.drafts.save({
      id: this.draftId,
      savedAt: Date.now(),
      customerName: form.customer_id ? customer?.display_name || typed : '',
      linesCount: this.lineItems.length,
      total: this.draftTotal,
      fromAi: this.draftId === 'ai',
      form,
      lines: JSON.parse(JSON.stringify(this.lineItems)),
    });
  }

  /** Retoma una orden sin terminar tal como quedó. */
  private applyDraft(): boolean {
    const id = this.data?.draftId;
    const draft: SalesOrderDraft | null = id ? this.drafts.get(id) : null;
    if (!draft) {
      if (id) this.toast.warning('Ese borrador ya no está: se terminó o se descartó en otra pestaña.');
      return false;
    }
    const saved = draft.form as Record<string, any>;
    this.hydrating = true;
    this.form.patchValue(saved, { emitEvent: false });
    this.lineItems = draft.lines as LineItem[];
    const customerId = saved['customer_id'];
    if (customerId) this.loadCustomerPriceLists(customerId, false);
    this.syncLogisticsValidators();
    if (this.lineItems.length) this.activeTab.set('products');
    const fiscalId = String(saved['fiscal_configuration_id'] || '');
    if (!fiscalId) {
      this.hydrating = false;
      return false;
    }
    this.form.get('billing_branch_id')?.enable({ emitEvent: false });
    this.loadBranches(
      fiscalId,
      () => {
        this.form.patchValue({ billing_branch_id: saved['billing_branch_id'] || '' }, { emitEvent: false });
        this.hydrating = false;
        if (saved['billing_branch_id']) this.loadProducts();
      },
      () => {
        // Sin conexión con sucursales la captura se conserva igual.
        this.hydrating = false;
      },
    );
    return true;
  }

  // ---------- Modificar una orden ----------

  private editingOrder: any = null;
  private readonly originalLines = new Map<string, EditableLineValues>();
  private originalHeader = { date: '', time: '', notes: '', document: '', payment: '' };

  private hydrateOrder(): Promise<void> {
    this.loading = true;
    this.hydrating = true;
    return new Promise((resolve) => {
      this.salesOrderService.getOrderDetailById(this.editOrderId!).subscribe({
        next: (payload) => {
          this.editingOrder = payload.header;
          this.applySourceDocument(payload.header, payload.line_items || [], 'edit', () => {
            for (const item of this.lineItems) {
              if (item.line_id) this.originalLines.set(item.line_id, this.editableValues(item));
            }
            const fv = this.form.getRawValue();
            this.originalHeader = {
              date: fv.expected_delivery_date || '',
              time: fv.expected_delivery_time || '',
              notes: (fv.notes || '').trim(),
              document: fv.delivery_document || '',
              payment: fv.delivery_payment || '',
            };
            this.setTab('products');
            resolve();
          });
        },
        error: () => {
          this.hydrating = false;
          this.loading = false;
          this.toast.error('No se pudo cargar la orden');
          this.dialogRef.close();
          resolve();
        },
      });
    });
  }

  private editableValues(item: LineItem): EditableLineValues {
    return {
      quantity: Number(item.quantity) || 0,
      unit_price: Number(item.unit_price) || 0,
      product_uom_id: item.product_uom_id,
      discount_percentage: Number(item.discount_percentage) || 0,
      iva_percentage: this.showIva ? Number(item.iva_percentage) || 0 : 0,
      ieps_percentage: this.showIeps ? Number(item.ieps_percentage) || 0 : 0,
      notes: item.notes?.trim() || '',
    };
  }

  /** Solo lo que cambió, con su resumen en frases cortas. null = nada. */
  private orderChanges(): { changes: SalesOrderChanges; summary: string[] } | null {
    const fv = this.form.getRawValue();
    const changes: SalesOrderChanges = {};
    const summary: string[] = [];
    const added = this.lineItems.filter((item) => !item.line_id);
    const updated: SalesOrderChangedLine[] = [];
    for (const item of this.lineItems) {
      const before = item.line_id ? this.originalLines.get(item.line_id) : null;
      if (!item.line_id || !before) continue;
      const now = this.editableValues(item);
      const patch: Record<string, unknown> = {};
      for (const key of Object.keys(now) as (keyof EditableLineValues)[]) {
        if (now[key] !== before[key]) patch[key] = now[key];
      }
      if (!Object.keys(patch).length) continue;
      updated.push({ id: item.line_id, ...patch } as SalesOrderChangedLine);
      const what: string[] = [];
      if ('quantity' in patch || 'product_uom_id' in patch) what.push(`${this.qtyText(before.quantity)} → ${this.qtyText(now.quantity, item.uom_name)}`);
      if ('unit_price' in patch) what.push(`precio $${this.formatMoney(now.unit_price)}`);
      if ('notes' in patch) what.push(now.notes ? `nota «${now.notes}»` : 'sin nota');
      if (!what.length) what.push('descuento o impuestos');
      summary.push(`${item.product_name}: ${what.join(', ')}`);
    }
    const kept = new Set(this.lineItems.map((item) => item.line_id).filter(Boolean));
    const removed = [...this.originalLines.keys()].filter((id) => !kept.has(id));
    if (added.length) {
      changes.added = added.map((item) => this.linePayload(item));
      summary.push(...added.map((item) => `Se agrega ${item.product_name}: ${this.qtyText(Number(item.quantity), item.uom_name)}`));
    }
    if (updated.length) changes.updated = updated;
    if (removed.length) {
      changes.removed = removed;
      summary.push(...removed.map((id) => `Se quita ${this.removedNames.get(id) || 'un producto'}`));
    }
    const date = fv.expected_delivery_date || '';
    const time = fv.expected_delivery_time || '';
    const notes = (fv.notes || '').trim();
    if (date && date !== this.originalHeader.date) {
      changes.expected_delivery_date = date;
      summary.push(`Fecha de entrega: ${this.shortDate(date)}`);
    }
    if (time !== this.originalHeader.time) {
      changes.expected_delivery_time = time || null;
      summary.push(time ? `Hora de entrega: ${formatTime12(time)}` : 'Sin hora de entrega');
    }
    if (notes !== this.originalHeader.notes) {
      changes.notes = notes || null;
      summary.push('Notas de la orden');
    }
    if (this.showDeliveryBilling) {
      const document = fv.delivery_document || '';
      const payment = fv.delivery_payment || '';
      if (document !== this.originalHeader.document) {
        changes.delivery_document = document || null;
        summary.push(`Sale con: ${document === 'invoice' ? 'factura' : document === 'remission' ? 'remisión' : 'lo que use el cliente'}`);
      }
      if (payment !== this.originalHeader.payment) {
        changes.delivery_payment = payment || null;
        const labels: Record<string, string> = { cash: 'efectivo al chofer', transfer: 'transferencia', credit: 'crédito' };
        summary.push(`Cobro: ${labels[payment] ?? 'según el cliente'}`);
      }
    }
    return summary.length ? { changes, summary } : null;
  }

  private readonly removedNames = new Map<string, string>();

  private qtyText(value: number, uom?: string | null): string {
    return Number(value) > 0 ? `${this.formatQty(Number(value))} ${uom || ''}`.trim() : 'por pesar';
  }

  private shortDate(value: string): string {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ` ${String(y).slice(2)}`;
  }

  /** Modificando, un clic afuera o Esc no debe tirar los cambios sin preguntar. */
  private guardUnsavedEdit(): void {
    if (!this.isEditingOrder) return;
    this.dialogRef.disableClose = true;
    this.dialogRef.backdropClick().pipe(takeUntil(this.destroy$)).subscribe(() => this.cancel());
    this.dialogRef
      .keydownEvents()
      .pipe(filter((event) => event.key === 'Escape' && !event.defaultPrevented), takeUntil(this.destroy$))
      .subscribe(() => this.cancel());
  }

  private saveOrderChanges(): void {
    const result = this.orderChanges();
    if (!result) {
      this.toast.info('No hay cambios que guardar');
      return;
    }
    if (!this.rules.notify_group_on_change || !this.editingOrder?.control_desk) {
      this.sendOrderChanges(result.changes);
      return;
    }
    this.dialog
      .open(OrderChangeNoticeDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        data: { folio: this.editingOrder?.folio || '', changes: result.summary, group: this.rules.notify_group },
      })
      .afterClosed()
      .subscribe((answer: OrderChangeNoticeDialogResult | undefined) => {
        if (!answer) return;
        this.sendOrderChanges({ ...result.changes, ...(answer.group ? { notify_group: answer.group } : {}) });
      });
  }

  private sendOrderChanges(changes: SalesOrderChanges): void {
    this.saving = true;
    this.cdr.detectChanges();
    this.salesOrderService.applyChanges(this.editOrderId!, changes).subscribe({
      next: (result) => {
        this.saving = false;
        const folio = this.editingOrder?.folio || '';
        if (result.moved_to_waiting) {
          this.toast.warning(`Orden ${folio} guardada. Ya no alcanza el inventario: quedó en espera hasta que llegue.`, { duration: 9000 });
        } else {
          this.toast.success(
            `Orden ${folio} actualizada${result.in_control_desk ? '. Mesa de Control ya ve el cambio' : ''}${result.notice?.sent ? ' y se avisó al grupo' : ''}.`,
          );
        }
        if (result.notice && !result.notice.sent) {
          this.toast.warning(result.notice.message || 'Los cambios se guardaron, pero no se pudo avisar al grupo.', { duration: 9000 });
        }
        this.dialogRef.close({ edited: true, id: this.editOrderId });
      },
      error: (error) => {
        this.saving = false;
        this.cdr.detectChanges();
        this.toast.error(error?.error?.message || error?.message || 'No se pudieron guardar los cambios');
      },
    });
  }

  // ---------- Historial del producto ----------

  openProductHistory(product: { product_id: string; product_name?: string }): void {
    const customer = this.form.getRawValue();
    this.dialog.open(ProductMovementsDialogComponent, {
      width: '640px',
      maxWidth: '95vw',
      autoFocus: false,
      data: {
        productId: product.product_id,
        productName: product.product_name || 'Producto',
        customerId: customer.customer_id || null,
        excludeOrderId: this.editOrderId,
      },
    });
  }

  /** Ctrl+H: el producto marcado en la búsqueda, el renglón con el cursor o el último agregado. */
  private openFocusedProductHistory(): void {
    const picked = this.productSearchTrigger?.panelOpen ? this.productSearchTrigger.activeOption?.value : null;
    const row = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-row]')?.dataset['row'];
    const target = picked?.product_id ? picked : this.lineItems[row != null ? Number(row) : this.lineItems.length - 1];
    if (!target) {
      this.toast.info('Busca o agrega un producto para ver su historial');
      return;
    }
    this.openProductHistory(target);
  }

  /** COM-01: carga el documento origen y prellena todo (editable); no guarda nada. */
  private hydrateClone(): Promise<void> {
    const source = this.cloneSource;
    if (!source) return Promise.resolve();
    this.loading = true;
    this.hydrating = true;
    const request: Observable<{ header: any; line_items?: any[] }> =
      source.kind === 'quotation'
        ? this.quotationService.getDetail(source.id)
        : this.salesOrderService.getOrderDetailById(source.id);
    return new Promise((resolve) => {
      request.subscribe({
        next: (payload) => {
          this.applySourceDocument(payload.header, payload.line_items || [], 'clone', () => {
            this.cloneTracker.setOriginal(this.cloneSnapshot());
            resolve();
          });
        },
        error: () => {
          this.hydrating = false;
          this.loading = false;
          this.toast.error('No se pudo cargar el documento a clonar');
          this.cdr.detectChanges();
          resolve();
        },
      });
    });
  }

  private hydrateQuotation(): Promise<void> {
    const id = this.quotationId;
    if (!id) {
      return Promise.resolve();
    }

    this.loading = true;
    this.hydrating = true;

    return new Promise((resolve) => {
      this.quotationService.getDetail(id).subscribe({
        next: (payload) => {
          this.applySourceDocument(payload.header, payload.line_items || [], 'edit', resolve);
        },
        error: () => {
          this.hydrating = false;
          this.loading = false;
          this.toast.error('No se pudo cargar la cotización');
          this.cdr.detectChanges();
          resolve();
        },
      });
    });
  }

  /**
   * Prellena el formulario desde una cotización u OV existente.
   * - `edit`: editar cotización (bloquea tipo de venta; POS bloquea ubicación).
   * - `clone`: COM-01, todo queda editable y la fecha arranca en hoy.
   */
  private applySourceDocument(header: any, lines: any[], mode: 'edit' | 'clone', done: () => void): void {
    if (mode === 'edit') {
      this.editingFolio = header.folio || null;
      this.editingQuotationType = header.quotation_type === 'POS' ? 'POS' : 'MANUAL';
      this.editingWarehouseId = header.warehouse_id ?? null;
      this.editingSellerUserId = header.seller_user_id ?? header.seller_user?.id ?? null;
      this.editingGlobalDiscountId = header.global_discount_id ?? null;
    } else {
      this.cloneFolio = header.folio || this.cloneFolio;
    }

    const fiscalId = header.fiscal_configuration_id || header.fiscal_configuration?.id || '';
    const branchId = header.billing_branch_id || header.billing_branch?.id || '';
    const customerId = header.customer_id ?? header.customer?.id ?? '';
    const customerLabel =
      header.customer_display_name ||
      this.formatCustomerLabel(header.customer) ||
      this.formatCustomerLabel(header.customer_summary);

    const patch: Record<string, unknown> = {
      fiscal_configuration_id: fiscalId,
      expected_delivery_date:
        mode === 'clone' ? this.deliveryDefault(null) : this.toDateInput(header.expected_delivery_date),
      expected_delivery_time: String(header.expected_delivery_time || '').slice(0, 5),
      notes: header.notes || '',
      customer_id: customerId,
      customer_search: customerLabel,
    };
    if ((mode === 'clone' || this.isEditingOrder) && !this.asQuotation) {
      const scope = header.sale_scope;
      if (scope === 'inventory' || scope === 'services' || scope === 'combined') patch['sale_scope'] = scope;
      patch['currency'] = header.currency === 'USD' ? 'USD' : 'MXN';
      const shipping = header.for_shipping === true || header.for_shipping === 1 || header.for_shipping === '1';
      patch['for_shipping'] = shipping;
      patch['requires_selection_assembly'] = scope === 'services' ? false : !!header.requires_selection_assembly;
      patch['route_id'] = header.route_id || '';
      patch['delivery_document'] = header.delivery_document || '';
      patch['delivery_payment'] = header.delivery_payment || '';
    }
    this.form.patchValue(patch, { emitEvent: false });
    if (mode === 'clone' && !this.asQuotation) this.syncLogisticsValidators();
    if (this.isEditingOrder) {
      // Aquí se cambian productos, entrega y notas; lo demás define la orden y no se mueve.
      for (const name of ['customer_search', 'fiscal_configuration_id', 'currency', 'requires_selection_assembly', 'for_shipping', 'route_id']) {
        this.form.get(name)?.disable({ emitEvent: false });
      }
    }
    if (customerId) {
      this.loadCustomerPriceLists(customerId, false);
    }
    if (mode === 'edit') {
      this.form.get('sale_scope')?.disable({ emitEvent: false });
    }

    // Al clonar no se copia el concepto interno de anticipo.
    const sourceLines =
      mode === 'clone' ? lines.filter((item: any) => !isAdvanceConceptSku(item.product?.sku)) : lines;
    this.lineItems = sourceLines.map((item: any) => ({
      ...(this.isEditingOrder ? { line_id: String(item.id) } : {}),
      product_id: item.product_id,
      product_uom_id: item.product_uom_id,
      product_name: item.product?.name || item.product_name || 'Producto',
      is_special_order: !!item.product?.is_special_order,
      product_sku: item.product?.sku || item.product_sku || '',
      item_kind: (item.product?.item_kind || item.item_kind) === 'service' ? 'service' : 'goods',
      uom_name: item.product_uom?.uom?.name || item.uom_name || '',
      product_discount_id: item.product_discount_id || item.applied_product_discount?.id || undefined,
      quantity: Number(item.quantity || 0),
      unit_price: Number(item.unit_price || 0),
      discount_percentage: Number(item.discount_percentage || 0),
      iva_percentage: Number(item.iva_percentage || 0),
      ieps_percentage: Number(item.ieps_percentage || 0),
      notes: item.notes?.trim() || '',
      ...(mode === 'clone' && !this.asQuotation && item.custom_description?.trim()
        ? { custom_description: item.custom_description.trim() }
        : {}),
    }));

    const finish = () => {
      this.hydrating = false;
      this.loading = false;
      this.cdr.detectChanges();
      done();
    };

    if (fiscalId) {
      this.form.get('billing_branch_id')?.enable({ emitEvent: false });
      this.loadBranches(fiscalId, () => {
        this.form.patchValue({ billing_branch_id: branchId }, { emitEvent: false });
        if (this.lockLocation || this.isEditingOrder) {
          this.form.get('fiscal_configuration_id')?.disable({ emitEvent: false });
          this.form.get('billing_branch_id')?.disable({ emitEvent: false });
        }
        this.loadProducts();
        finish();
      });
      return;
    }
    finish();
  }

  private toDateInput(value?: string | null): string {
    if (!value) return '';
    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
      return raw.slice(0, 10);
    }
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return '';
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private setupLocationCascade(): void {
    this.form.get('fiscal_configuration_id')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((fiscalId) => {
        if (this.hydrating) {
          return;
        }
        this.form.patchValue({ billing_branch_id: '' }, { emitEvent: false });
        this.branches = [];
        this.form.get('billing_branch_id')?.disable({ emitEvent: false });
        this.resetProductsState(this.isCloning);
        // Las listas del cliente que cuentan cambian con la razón social.
        this.applyCustomerListsForFiscal();

        if (fiscalId) {
          this.loadBranches(fiscalId);
          this.form.get('billing_branch_id')?.enable({ emitEvent: false });
          this.applyFiscalOrderDefaults(String(fiscalId));
        }
        this.clampLineTaxes();
        this.cdr.detectChanges();
      });

    this.form.get('billing_branch_id')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((branchId) => {
        if (this.hydrating) {
          return;
        }
        this.resetProductsState(this.isCloning);
        if (branchId) {
          this.loadProducts();
        }
        this.cdr.detectChanges();
      });
  }

  private loadBranches(fiscalConfigurationId: string, then?: () => void, failed?: () => void): void {
    this.branchService.getBranches(fiscalConfigurationId).subscribe({
      next: (branches) => {
        this.branches = Array.isArray(branches) ? branches : [];
        const current = this.form.get('billing_branch_id')?.value;
        if (!current && !this.hydrating) {
          const preferred =
            this.auth.getDefaultListBillingBranchId() || this.auth.getBillingBranchId();
          const match = this.branches.find((branch) => branch.id === preferred);
          const hidden = !this.asQuotation && !this.creationSettings.fields.billing_branch_id.visible;
          const pick =
            match ||
            (this.branches.length === 1 ? this.branches[0] : null) ||
            (hidden ? this.branches[0] : null);
          if (pick) {
            this.form.get('billing_branch_id')?.enable({ emitEvent: false });
            this.form.patchValue({ billing_branch_id: pick.id });
          }
        }
        then?.();
        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Error loading branches:', error);
        this.toast.error('Error al cargar sucursales');
        this.branches = [];
        failed?.();
        this.cdr.detectChanges();
      }
    });
  }

  /** `keepLines`: al clonar se conservan los renglones aunque cambie la ubicación (el API valida stock). */
  private resetProductsState(keepLines = false): void {
    this.productsSub?.unsubscribe();
    this.products = [];
    if (!keepLines) this.lineItems = [];
    this.loadingProducts = false;
    this.resetAddProductForm();
  }

  onCustomerSelected(customer: any): void {
    if (!customer) return;
    this.form.patchValue({
      customer_id: customer.id,
      customer_search: customer.display_name,
      ...(customer.default_route_id ? { route_id: customer.default_route_id } : {}),
    }, { emitEvent: false });
    this.loadCustomerPriceLists(customer.id, true);
  }

  openCreateCustomerModal(): void {
    const dialogRef = this.dialog.open(CustomerEditModalComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'customer-edit-dialog',
      autoFocus: 'first-tabbable',
      data: { customer: null }
    });

    dialogRef.afterClosed().subscribe((created) => {
      if (created) {
        this.reloadCustomers(true);
      }
    });
  }

  /** selectNew: deja seleccionado el cliente recién creado (el que no estaba en la lista). */
  private reloadCustomers(selectNew = false): void {
    const before = new Set(this.customers.map((customer) => String(customer.id)));
    this.customerService.getCustomers({ limit: 100 }).subscribe({
      next: (customers) => {
        const customerRows = (customers as any)?.data || [];
        this.customers = customerRows.map((customer: any) => ({
          ...customer,
          display_name: this.formatCustomerLabel(customer)
        }));
        const fresh = selectNew ? this.customers.find((customer) => !before.has(String(customer.id))) : null;
        if (fresh) {
          this.onCustomerSelected(fresh);
          this.filterCustomers('');
        } else {
          const search = this.form.get('customer_search')?.value ?? '';
          this.filterCustomers(search);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.toast.error('No se pudieron actualizar los clientes');
      }
    });
  }

  displayCustomer(customer: any): string {
    if (!customer) return '';
    if (typeof customer === 'string') return customer;
    return customer?.display_name || this.formatCustomerLabel(customer) || '';
  }

  private filterCustomers(search: string): void {
    const raw =
      typeof search === 'string'
        ? search
        : (search as any)?.display_name || this.formatCustomerLabel(search);
    const term = String(raw || '').toLowerCase().trim();
    if (!term) {
      this.filteredCustomers = [...this.customers];
      return;
    }
    // Coincide por palabras: "salvador cor" encuentra "J. SALVADOR CORTES ORTIZ".
    const words = this.normalizeSearch(term).split(/\s+/).filter(Boolean);
    this.filteredCustomers = this.customers.filter((customer) => {
      const label = this.normalizeSearch(String(customer.display_name || ''));
      return words.every((word) => label.includes(word));
    });
  }

  private normalizeSearch(value: string): string {
    return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  }

  /**
   * Valores iniciales por razón social (Configuración · órdenes de venta):
   * Mesa de control y Requiere envío. Sin valor propio se queda el general.
   */
  private applyFiscalOrderDefaults(fiscalId: string): void {
    if (this.asQuotation || this.isEditingQuotation || this.isCloning || this.isEditingOrder) return;
    const row = (this.creationSettings.manual_caja ?? []).find((item) => item.id === fiscalId);
    const fields = this.creationSettings.fields;
    const assembly = row?.default_selection_assembly ?? fields.requires_selection_assembly.default_value === true;
    const shipping = row?.default_for_shipping ?? fields.for_shipping.default_value === true;
    this.form.patchValue(
      {
        requires_selection_assembly: this.form.get('sale_scope')?.value === 'services' ? false : assembly,
        for_shipping: shipping,
      },
      { emitEvent: false },
    );
    this.syncLogisticsValidators();
  }

  private applyCreationSettings(): void {
    if (this.asQuotation) return;
    const fields = this.creationSettings.fields;
    const patch: Record<string, unknown> = {};
    if (!this.form.get('expected_delivery_date')?.value) {
      patch['expected_delivery_date'] = this.deliveryDefault(fields.expected_delivery_date.default_value);
    }
    if (
      fields.sale_scope.default_value === 'inventory' ||
      fields.sale_scope.default_value === 'services' ||
      fields.sale_scope.default_value === 'combined'
    ) {
      patch['sale_scope'] = fields.sale_scope.default_value;
    }
    if (fields.currency.default_value === 'MXN' || fields.currency.default_value === 'USD') {
      patch['currency'] = fields.currency.default_value;
    }
    patch['requires_selection_assembly'] = fields.requires_selection_assembly.default_value === true;
    patch['for_shipping'] = fields.for_shipping.default_value === true;
    if (!this.form.get('notes')?.value && typeof fields.notes.default_value === 'string') {
      patch['notes'] = fields.notes.default_value;
    }
    this.form.patchValue(patch, { emitEvent: false });
    if (patch['sale_scope'] === 'services') {
      this.form.patchValue({ requires_selection_assembly: false }, { emitEvent: false });
    }
    this.setFieldRequired(
      'expected_delivery_date',
      !!fields.expected_delivery_date.visible && !!fields.expected_delivery_date.required,
    );
    this.setFieldRequired('sale_scope', !!fields.sale_scope.visible && !!fields.sale_scope.required);
    this.setFieldRequired('currency', !!fields.currency.visible && !!fields.currency.required);
    this.setFieldRequired('notes', !!fields.notes.visible && !!fields.notes.required);
    this.syncLogisticsValidators();
  }

  private syncLogisticsValidators(): void {
    if (this.asQuotation) return;
    const shipping = !!this.form.get('for_shipping')?.value;
    this.setFieldRequired(
      'expected_delivery_date',
      estimatedDateRequired(this.creationSettings.fields, shipping),
    );
    this.setFieldRequired('route_id', orderRouteRequired(this.creationSettings.fields, this.creationSettings.routes_enabled, shipping));
    if (!shipping && this.creationSettings.fields.route_id?.only_when_shipping !== false) {
      this.form.patchValue({ route_id: '' }, { emitEvent: false });
    }
  }

  private deliveryDefault(value: string | boolean | null): string {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      return value.slice(0, 10);
    }
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Tijuana',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  private setFieldRequired(name: string, required: boolean): void {
    const control = this.form.get(name);
    if (!control) return;
    control.setValidators(required ? [Validators.required] : []);
    control.updateValueAndValidity({ emitEvent: false });
  }

  private prefillFiscalAndBranch(): void {
    if (this.form.get('fiscal_configuration_id')?.value) {
      return;
    }
    const activeFiscal =
      this.auth.getDefaultListFiscalConfigurationId() || this.auth.getFiscalConfigurationId();
    const match = this.fiscalConfigurations.find((row) => row.id === activeFiscal);
    // Siempre arranca con una: la del usuario, si no la marcada como predeterminada, si no la primera.
    const companyDefault = this.fiscalConfigurations.find((row: any) => row.is_default === true || row.is_default === 1);
    const pick = match || companyDefault || this.fiscalConfigurations[0] || null;
    if (pick?.id) {
      this.form.patchValue({ fiscal_configuration_id: pick.id });
    }
  }

  private prefillCustomerIfProvided(): void {
    const customerId = this.data?.customerId;
    if (customerId == null || customerId === '') return;

    const customer = this.customers.find(
      (c) => String(c.id) === String(customerId)
    );
    if (customer) {
      this.onCustomerSelected(customer);
      return;
    }
    // Viene del chat de IA u otra pantalla y no está entre los primeros 100: se trae solo.
    this.customerService.getCustomer(String(customerId)).pipe(catchError(() => of(null))).subscribe((row: any) => {
      const found = row?.data ?? row;
      if (!found?.id) return;
      const option = { ...found, display_name: this.formatCustomerLabel(found) };
      this.customers = [option, ...this.customers];
      this.filteredCustomers = [...this.customers];
      this.onCustomerSelected(option);
      this.cdr.detectChanges();
    });
  }

  /**
   * Datos de la orden capturados en "Crear orden con IA" (fecha, hora, razón social, sucursal, tipo,
   * moneda, mesa de control, envío, ruta y notas). Devuelve false si no vienen.
   */
  private applyAiOrderPrefill(): boolean {
    const order = this.data?.aiOrder;
    if (!order || this.asQuotation || !order.fiscal_configuration_id) return false;
    this.hydrating = true;
    const patch: Record<string, unknown> = {
      fiscal_configuration_id: order.fiscal_configuration_id,
      expected_delivery_date: order.expected_delivery_date || '',
      expected_delivery_time: order.expected_delivery_time || '',
      sale_scope: order.sale_scope || this.form.get('sale_scope')?.value || 'inventory',
      currency: order.currency === 'USD' ? 'USD' : 'MXN',
      requires_selection_assembly: !!order.requires_selection_assembly,
      for_shipping: !!order.for_shipping,
      notes: order.notes ?? this.form.get('notes')?.value ?? '',
    };
    if (order.route_id) patch['route_id'] = order.route_id;
    this.form.patchValue(patch, { emitEvent: false });
    this.syncLogisticsValidators();
    this.form.get('billing_branch_id')?.enable({ emitEvent: false });
    this.loadBranches(String(order.fiscal_configuration_id), () => {
      const hidden = !this.creationSettings.fields.billing_branch_id.visible;
      const branchId =
        order.billing_branch_id ||
        (this.branches.length === 1 || hidden ? this.branches[0]?.id : '') ||
        '';
      this.form.patchValue({ billing_branch_id: branchId }, { emitEvent: false });
      this.hydrating = false;
      this.activeTab.set('products');
      if (branchId) this.loadProducts();
      this.cdr.detectChanges();
    });
    return true;
  }

  /** Renglones que llegaron del chat "Crear orden con IA" (se aplican una vez, con la sucursal lista). */
  private aiLinesApplied = false;
  /** Ya terminaron de agregarse (o no venían). */
  private aiLinesLoaded = false;

  private applyAiLinesIfAny(): void {
    const aiLines: { product_id: string; sku?: string | null; name?: string; quantity: number; note?: string | null }[] =
      Array.isArray(this.data?.aiLines) ? this.data.aiLines : [];
    if (this.aiLinesApplied || !aiLines.length) return;
    const fiscalId = this.form.get('fiscal_configuration_id')?.value;
    const branchId = this.form.get('billing_branch_id')?.value;
    if (!fiscalId || !branchId) return;
    this.aiLinesApplied = true;

    const service: any = this.asQuotation ? this.quotationService : this.salesOrderService;
    const lookups = aiLines.map((line) =>
      service
        .getProductsSummary({
          fiscal_configuration_id: fiscalId,
          billing_branch_id: branchId,
          search: (line.sku || line.name || '').trim() || undefined,
          limit: 40,
          sale_scope: this.saleScope,
        })
        .pipe(
          map((res: any) => this.normalizeWarehouseProducts(res).find((row: any) => (row.product_id || row.id) === line.product_id) ?? null),
          catchError(() => of(null)),
        ),
    );
    forkJoin(lookups).subscribe((products: any) => {
      const skipped: string[] = [];
      (products as any[]).forEach((product, index) => {
        const line = aiLines[index];
        const before = this.lineItems.length;
        if (product) this.addLineFromProduct(product);
        if (this.lineItems.length > before) {
          const item = this.lineItems[this.lineItems.length - 1];
          item.quantity = Number(line.quantity) > 0 ? Number(line.quantity) : this.zeroQtyAllowed ? 0 : 1;
          if (line.note?.trim()) item.notes = line.note.trim();
        } else {
          skipped.push(line.name || line.sku || 'producto');
        }
      });
      this.selectedProduct = null;
      this.aiLinesLoaded = true;
      if (skipped.length) {
        this.toast.warning(
          `No se agregaron ${skipped.length} producto(s) (sin stock o sin unidad en esta sucursal): ${skipped.slice(0, 4).join(', ')}${skipped.length > 4 ? '…' : ''}`,
          { duration: 9000 },
        );
      }
      this.cdr.detectChanges();
    });
  }

  private formatCustomerLabel(customer: any): string {
    if (!customer) return '';
    const fullName = `${customer.name || ''} ${customer.lastname || ''}`.trim();
    const company = (customer.company_name || '').trim();
    if (fullName && company) return `${fullName} - ${company}`;
    if (fullName) return fullName;
    if (company) return company;
    return customer.email || `Cliente ${customer.id}`;
  }

  loadProducts(search = ''): void {
    this.loadCustomerProducts();
    const fiscalId = this.form.get('fiscal_configuration_id')?.value;
    const branchId = this.form.get('billing_branch_id')?.value;
    if (!fiscalId || !branchId) {
      this.products = [];
      return;
    }

    this.productsSub?.unsubscribe();
    this.loadingProducts = true;
    const request = this.asQuotation
      ? this.quotationService.getProductsSummary({
          fiscal_configuration_id: fiscalId,
          billing_branch_id: branchId,
          search: search.trim() || undefined,
          limit: 100,
          sale_scope: this.saleScope,
        })
      : this.salesOrderService.getProductsSummary({
          fiscal_configuration_id: fiscalId,
          billing_branch_id: branchId,
          search: search.trim() || undefined,
          limit: 100,
          sale_scope: this.saleScope,
        });
    this.productsSub = request.subscribe({
      next: (res: any) => {
        this.products = this.normalizeWarehouseProducts(res);
        if (!search.trim() && (this.isCloning || this.isEditingOrder || this.data?.draftId)) {
          this.syncLinesWithCatalog();
          this.completeLinesFromCatalog();
        }
        if (!search.trim()) this.applyAiLinesIfAny();
        this.loadingProducts = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.products = [];
        this.loadingProducts = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** COM-01: completa stock, almacenes y unidades de los renglones clonados con el catálogo de la sucursal. */
  private syncLinesWithCatalog(rows: any[] = this.products): void {
    for (const item of this.lineItems) {
      const product = rows.find((row) => row.product_id === item.product_id);
      if (!product) continue;
      if (item.item_kind !== 'service') item.available_quantity = this.getAvailableQty(product);
      item.warehouse_names = Array.isArray(product.warehouse_names) ? product.warehouse_names : [];
      if (Array.isArray(product.uoms) && product.uoms.length) {
        // La unidad con la que ya se vendió se conserva aunque el catálogo ya no la traiga.
        const known = product.uoms.some((row: any) => (row.id || row.product_uom_id || row.uom_id) === item.product_uom_id);
        item.uoms = known || !item.product_uom_id
          ? product.uoms
          : [{ id: item.product_uom_id, name: item.uom_name || 'UOM', cost: item.unit_price, pricing_options: [] }, ...product.uoms];
        const uom = product.uoms.find(
          (row: any) => (row.id || row.product_uom_id || row.uom_id) === item.product_uom_id,
        );
        if (uom) {
          item.uom_name = uom.uom_name || uom.name || item.uom_name;
          item.pricing_options = Array.isArray(uom.pricing_options) ? uom.pricing_options : [];
        }
      }
    }
  }

  private linesCompleted = false;

  /** El catálogo llega de 100 en 100: los renglones que no venían se buscan uno por uno (una vez). */
  private completeLinesFromCatalog(): void {
    if (this.linesCompleted || this.asQuotation) return;
    this.linesCompleted = true;
    const known = new Set(this.products.map((row) => row.product_id));
    const missing = this.lineItems.filter((item) => item.product_sku && !known.has(item.product_id)).slice(0, 60);
    if (!missing.length) return;
    from(missing)
      .pipe(
        mergeMap(
          (item) =>
            this.salesOrderService
              .getProductsSummary({
                fiscal_configuration_id: this.form.get('fiscal_configuration_id')?.value,
                billing_branch_id: this.form.get('billing_branch_id')?.value,
                search: item.product_sku,
                limit: 20,
                sale_scope: this.saleScope,
              })
              .pipe(catchError(() => of([]))),
          4,
        ),
        takeUntil(this.destroy$),
      )
      .subscribe((res: any) => {
        this.syncLinesWithCatalog(this.normalizeWarehouseProducts(res));
        this.cdr.detectChanges();
      });
  }

  private normalizeWarehouseProducts(res: any): any[] {
    const rows = Array.isArray(res)
      ? res
      : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.items)
          ? res.items
          : [];

    return rows.map((row: any) => {
      const productId = row.product_id || row.id;
      const name = row.product_name || row.name || 'Producto';
      const sku = row.product_sku || row.sku || '';
      const available = this.getAvailableQty(row);
      const warehouseNames = Array.isArray(row.warehouse_names) ? row.warehouse_names : [];
      const uoms = this.normalizeUoms(row);

      return {
        ...row,
        product_id: productId,
        id: productId,
        product_name: name,
        name,
        product_sku: sku,
        sku,
        description: row.product_description || row.description || '',
        available_quantity: available,
        warehouse_names: warehouseNames,
        item_kind: row.item_kind === 'service' ? 'service' : 'goods',
        uoms
      };
    });
  }

  private normalizeUoms(product: any): any[] {
    const rows = Array.isArray(product?.uoms) ? product.uoms : [];
    if (rows.length > 0) {
      return rows.map((u: any) => ({
        ...u,
        id: u.id || u.product_uom_id || u.uom_id,
        product_uom_id: u.product_uom_id || u.id || u.uom_id,
        uom_id: u.uom_id || u.id,
        name: u.name || u.uom_name || 'UOM',
        uom_name: u.uom_name || u.name || 'UOM',
        cost: Number(u.suggested_unit_price ?? u.cost ?? u.unit_price ?? 0),
        iva_percentage: Number(u.suggested_iva_percentage ?? u.iva_percentage ?? 16),
        ieps_percentage: Number(u.suggested_ieps_percentage ?? u.ieps_percentage ?? 0),
        pricing_options: Array.isArray(u.pricing_options) ? u.pricing_options : []
      }));
    }

    const fallbackId = product.product_uom_id || product.uom_id || '';
    if (!fallbackId) return [];
    return [{
      id: fallbackId,
      product_uom_id: fallbackId,
      uom_id: product.uom_id || fallbackId,
      name: product.uom_name || 'UOM',
      uom_name: product.uom_name || 'UOM',
      cost: Number(product.suggested_unit_price ?? product.cost ?? product.unit_price ?? 0),
      iva_percentage: Number(product.suggested_iva_percentage ?? product.iva_percentage ?? 16),
      ieps_percentage: Number(product.suggested_ieps_percentage ?? product.ieps_percentage ?? 0),
      pricing_options: Array.isArray(product.pricing_options) ? product.pricing_options : []
    }];
  }

  onProductSearchChange(value: unknown): void {
    if (typeof value !== 'string') {
      this.productSearchTerm = '';
      return;
    }
    this.productSearchTerm = value;
    this.productSearch$.next(value);
  }

  onProductPicked(event: MatAutocompleteSelectedEvent): void {
    const before = this.lineItems.length;
    this.addLineFromProduct(event.option?.value);
    this.clearProductSearch();
    if (this.compact()) return;
    // Se agregó: el foco baja a la cantidad del renglón nuevo; si no, se queda buscando.
    if (this.lineItems.length > before) this.focusLineCell(this.lineItems.length - 1, 'qty');
    else this.focusProductSearch();
  }

  get showIva(): boolean {
    const fiscalId = this.form?.get('fiscal_configuration_id')?.value;
    const fiscal = this.fiscalConfigurations.find((row) => row.id === fiscalId);
    return isFiscalFlagOn(fiscal?.iva_enabled, true);
  }

  get showIeps(): boolean {
    const fiscalId = this.form?.get('fiscal_configuration_id')?.value;
    const fiscal = this.fiscalConfigurations.find((row) => row.id === fiscalId);
    return isFiscalFlagOn(fiscal?.ieps_enabled, true);
  }

  private clampLineTaxes(): void {
    if (this.showIva && this.showIeps) return;
    for (const item of this.lineItems) {
      if (!this.showIva) item.iva_percentage = 0;
      if (!this.showIeps) item.ieps_percentage = 0;
    }
  }

  /** La lista sale hasta que se empieza a escribir (al solo dar clic confundía). */
  get filteredProductsForModal(): any[] {
    const text = this.productSearchText.toLowerCase();
    if (!this.customerProducts.length) return text ? this.products : [];
    // Lo que suele pedir el cliente sale primero, y sin escribir nada.
    const words = text.split(/\s+/).filter(Boolean);
    const own = this.customerProducts.filter((row) => {
      const label = `${row.product_name ?? row.name ?? ''} ${row.product_sku ?? row.sku ?? ''}`.toLowerCase();
      return words.every((word) => label.includes(word));
    });
    if (!text || this.onlyCustomerProducts) return own;
    const ids = new Set(own.map((row) => row.product_id));
    return [...own, ...this.products.filter((row) => !ids.has(row.product_id))];
  }

  isCustomerProduct(product: any): boolean {
    return this.customerProducts.some((row) => row.product_id === product.product_id);
  }

  toggleOnlyCustomerProducts(): void {
    this.onlyCustomerProducts = !this.onlyCustomerProducts;
    this.focusProductSearch();
  }

  /** Productos de interés del cliente, con existencia y precio de la sucursal elegida. */
  private loadCustomerProducts(): void {
    const customerId = Number(this.form.get('customer_id')?.value);
    const fiscalId = this.form.get('fiscal_configuration_id')?.value;
    const branchId = this.form.get('billing_branch_id')?.value;
    const key = [customerId, fiscalId, branchId, this.saleScope].join('|');
    if (key === this.customerProductsKey) return;
    this.customerProductsKey = key;
    this.customerProducts = [];
    this.customerProductsSub?.unsubscribe();
    if (this.asQuotation || !this.rules.customer_products || !customerId || !fiscalId || !branchId) {
      this.onlyCustomerProducts = false;
      return;
    }
    this.customerProductsSub = this.salesOrderService
      .getProductsSummary({
        fiscal_configuration_id: fiscalId,
        billing_branch_id: branchId,
        limit: 100,
        sale_scope: this.saleScope,
        only_customer_id: customerId,
      })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.customerProducts = this.normalizeWarehouseProducts(res);
          if (!this.customerProducts.length) this.onlyCustomerProducts = false;
          this.cdr.detectChanges();
        },
        error: () => (this.customerProductsKey = ''),
      });
  }

  get selectedProductUoms(): any[] {
    if (!this.selectedProduct) return [];
    return this.selectedProduct?.uoms || [];
  }

  get missingProductUom(): boolean {
    return !!this.selectedProduct && this.selectedProductUoms.length === 0;
  }

  openProductUomEditor(): void {
    const productId = this.selectedProduct?.product_id || this.selectedProduct?.id;
    if (!productId) return;

    const dialogRef = this.dialog.open(ProductDetailModalComponent, {
      ...PRODUCT_DETAIL_DIALOG_CONFIG,
      data: {
        product: {
          id: productId,
          name: this.selectedProduct?.product_name || this.selectedProduct?.name,
          sku: this.selectedProduct?.product_sku || this.selectedProduct?.sku,
        },
        isNew: false,
        initialTab: 'uoms',
        iepsEnabled: this.showIeps,
      },
    });

    dialogRef.afterClosed().subscribe(() => this.reloadSelectedProductUoms(productId));
  }

  private reloadSelectedProductUoms(productId: string): void {
    const currentId = this.selectedProduct?.product_id || this.selectedProduct?.id;
    if (currentId !== productId) return;

    this.refreshingProductUoms = true;
    this.productService.getAssignedUoMs(productId).subscribe({
      next: (rows) => {
        if ((this.selectedProduct?.product_id || this.selectedProduct?.id) !== productId) {
          this.refreshingProductUoms = false;
          return;
        }
        const uoms = this.mapAssignedUoms(rows);
        const product = { ...(this.selectedProduct || {}), uoms };
        this.products = this.products.map((row) =>
          (row.product_id || row.id) === productId ? { ...row, uoms } : row
        );
        this.refreshingProductUoms = false;
        if (uoms.length) {
          this.selectedProduct = null;
          this.addLineFromProduct(product);
          this.clearProductSearch();
        } else {
          this.selectedProduct = product;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.refreshingProductUoms = false;
        this.toast.error('No se pudieron cargar las unidades del producto');
        this.cdr.detectChanges();
      },
    });
  }

  private mapAssignedUoms(rows: any[]): any[] {
    return (Array.isArray(rows) ? rows : [])
      .map((uom) => ({
        id: uom.id,
        product_uom_id: uom.id,
        uom_id: uom.uom_catalog_id || uom.uom?.id || '',
        name: uom.uom?.name || uom.name || 'Unidad',
        uom_name: uom.uom?.name || uom.uom_name || uom.name || 'Unidad',
        cost: Number(uom.cost ?? uom.suggested_unit_price ?? 0),
        iva_percentage: Number(uom.iva_percentage ?? uom.suggested_iva_percentage ?? (this.showIva ? 16 : 0)),
        ieps_percentage: Number(uom.ieps_percentage ?? uom.suggested_ieps_percentage ?? 0),
      }))
      .filter((uom) => !!uom.id);
  }

  private addLineFromProduct(product: any): void {
    if (!product || typeof product !== 'object') return;
    const uoms = Array.isArray(product.uoms) ? product.uoms : [];
    if (!uoms.length) {
      this.selectedProduct = product;
      return;
    }

    const available = this.getAvailableQty(product);
    const isService = this.isServiceProduct(product);
    // Los Sobre pedido se venden sin existencia: Compras los consigue.
    const specialOrder = this.canSeeSpecialOrder && !!(product?.is_special_order);
    // Con «Órdenes sin stock» la orden se crea igual y queda en espera de inventario.
    if (!isService && !this.asQuotation && available <= 0 && !specialOrder && !this.allowsOutOfStock) {
      this.selectedProduct = null;
      this.toast.warning('Este producto no tiene stock disponible en la sucursal');
      return;
    }

    const uom = uoms[0];
    const item: LineItem = {
      product_id: product.product_id || product.id,
      product_uom_id: uom.id || uom.product_uom_id || uom.uom_id || '',
      product_name: product.product_name || product.name || '',
      is_special_order: !!product.is_special_order,
      product_sku: product.product_sku || product.sku || '',
      description: product.description || product.product_description || '',
      item_kind: isService ? 'service' : 'goods',
      available_quantity: isService ? undefined : available,
      warehouse_names: Array.isArray(product.warehouse_names) ? product.warehouse_names : [],
      uom_name: uom.uom_name || uom.name || '',
      uoms,
      pricing_options: Array.isArray(uom.pricing_options) ? uom.pricing_options : [],
      selected_pricing_option_id: '',
      quantity: 1,
      unit_price: Number(uom.cost || 0),
      discount_percentage: 0,
      iva_percentage: this.showIva ? Number(uom.iva_percentage || 0) : 0,
      ieps_percentage: this.showIeps ? Number(uom.ieps_percentage || 0) : 0,
      notes: '',
    };
    this.lineItems.push(item);
    this.selectedProduct = null;
    this.applyDefaultPriceListToLine(this.lineItems.length - 1);
    this.scrollLinesToEnd();
  }

  visiblePricingOptions(options: any[] | null | undefined): any[] {
    const rows = Array.isArray(options) ? options : [];
    if (!this.customerPriceListIds.length) return rows;
    return rows.filter((row) =>
      this.customerPriceListIds.includes(String(row?.price_list_id || row?.id || '')),
    );
  }

  /** Opciones del renglón: las del cliente más la lista de respaldo si el precio salió de otra. */
  lineVisiblePricingOptions(item: LineItem): any[] {
    const rows = this.visiblePricingOptions(item.pricing_options);
    const fallbackId = item.price_fallback_list_id;
    if (!fallbackId || rows.some((row) => priceListOptionId(row) === fallbackId)) return rows;
    const fallback = (item.pricing_options || []).find((row) => priceListOptionId(row) === fallbackId);
    return fallback ? [...rows, fallback] : rows;
  }

  private loadCustomerPriceLists(customerId: string | number, applyToLines: boolean): void {
    this.loadCustomerProducts();
    const requestId = ++this.customerPriceListRequest;
    this.customerPriceListSub?.unsubscribe();
    this.customerPriceListSub = this.customerService.getCustomerPriceLists(String(customerId)).subscribe({
      next: (rows) => {
        if (requestId !== this.customerPriceListRequest) return;
        this.customerPriceListRows = rows;
        this.applyCustomerListsForFiscal();
        if (applyToLines) {
          this.lineItems.forEach((_, index) => this.reconcileLinePriceList(index));
        }
        this.cdr.detectChanges();
      },
      error: () => {
        if (requestId !== this.customerPriceListRequest) return;
        this.customerPriceListRows = [];
        this.customerPriceListIds = [];
        this.customerDefaultPriceListId = '';
        this.customerDefaultPriceListNumber = null;
        this.cdr.detectChanges();
      },
    });
  }

  /**
   * Listas del cliente que cuentan para la razón social de la orden: las de esa razón y las de
   * todas (sin razón). Si el cliente no tiene ninguna de esa razón, no se filtra (salen todas las
   * de la razón, que es lo que manda el backend) y la predeterminada queda vacía.
   */
  private applyCustomerListsForFiscal(): void {
    const fiscalId = String(this.form?.get('fiscal_configuration_id')?.value || '');
    const rows = this.customerPriceListRows.filter(
      (row) => !fiscalId || !row.fiscal_configuration_id || row.fiscal_configuration_id === fiscalId,
    );
    this.customerPriceListIds = rows.map((row) => row.price_list_id);
    this.customerDefaultPriceListId =
      rows.find((row) => row.is_default)?.price_list_id || this.customerPriceListIds[0] || '';
    this.customerDefaultPriceListNumber =
      rows.find((row) => row.price_list_id === this.customerDefaultPriceListId)?.list_number ?? null;
  }

  private clearCustomerPriceLists(): void {
    this.loadCustomerProducts();
    this.customerPriceListRequest += 1;
    this.customerPriceListSub?.unsubscribe();
    this.customerPriceListRows = [];
    this.customerPriceListIds = [];
    this.customerDefaultPriceListId = '';
    this.customerDefaultPriceListNumber = null;
  }

  private reconcileLinePriceList(index: number): void {
    const item = this.lineItems[index];
    if (!item) return;
    const current = String(item.selected_pricing_option_id || '');
    const isFallback = !!item.price_fallback_list_id && item.price_fallback_list_id === current;
    const currentAllowed =
      !this.customerPriceListIds.length || !current || this.customerPriceListIds.includes(current);
    // Un precio de respaldo se recalcula siempre: depende de la lista del cliente.
    if (current && currentAllowed && !isFallback) return;

    if (!this.selectCustomerPriceOption(item)) {
      if (current) {
        item.selected_pricing_option_id = '';
        this.onLinePricingOptionChange(index);
      }
      return;
    }
    this.onLinePricingOptionChange(index);
  }

  private applyDefaultPriceListToLine(index: number): void {
    const item = this.lineItems[index];
    if (!item) return;
    this.clearPriceFallback(item);
    if (!this.customerDefaultPriceListId) return;
    if (!this.selectCustomerPriceOption(item)) return;
    this.onLinePricingOptionChange(index);
  }

  /**
   * Elige la lista predeterminada del cliente o, si no tiene precio para esta unidad, la
   * siguiente lista con precio (ver `resolvePriceListOption`). Devuelve false si no hay ninguna.
   */
  private selectCustomerPriceOption(item: LineItem): boolean {
    this.clearPriceFallback(item);
    const resolved = resolvePriceListOption(
      item.pricing_options,
      this.customerDefaultPriceListId,
      this.customerDefaultPriceListNumber,
    );
    if (!resolved) return false;
    const optionId = priceListOptionId(resolved.option);
    item.selected_pricing_option_id = optionId;
    if (resolved.isFallback) {
      item.price_fallback_list_id = optionId;
      item.price_fallback_label = priceListFallbackLabel(
        resolved.listNumber,
        resolved.option.price_list_name,
      );
    }
    return true;
  }

  private clearPriceFallback(item: LineItem): void {
    item.price_fallback_list_id = undefined;
    item.price_fallback_label = undefined;
  }

  private resetAddProductForm(): void {
    this.clearProductSearch();
    this.selectedProduct = null;
  }

  private clearProductSearch(): void {
    this.productSearchTerm = '';
    setTimeout(() => {
      const input = this.productSearchInput?.nativeElement;
      if (input) input.value = '';
      this.productSearchTrigger?.closePanel();
    });
  }

  isServiceProduct(product: any): boolean {
    return product?.item_kind === 'service' || this.saleScope === 'services';
  }

  displayProduct = (value: unknown): string => (typeof value === 'string' ? value : '');

  stockLabel(product: any): string {
    if (this.isServiceProduct(product)) return 'Servicio';
    const available = this.getAvailableQty(product);
    return available > 0 ? `${this.formatQty(available)} disp.` : 'Sin stock';
  }

  /** La organización permite órdenes sin stock (Configuración › Órdenes de venta). */
  get allowsOutOfStock(): boolean {
    return !this.asQuotation && !!this.creationSettings.allow_out_of_stock;
  }

  lineStockLabel(item: LineItem): string {
    if (item.item_kind === 'service') return 'Servicio';
    const available = Number(item.available_quantity ?? 0);
    if (available <= 0) return this.allowsOutOfStock ? 'Sin stock · en espera' : 'Sin stock';
    if (this.allowsOutOfStock && Number(item.quantity || 0) > available) {
      return `${this.formatQty(available)} disp. · resto en espera`;
    }
    return `${this.formatQty(available)} disp.`;
  }

  ivaChoices(current: number): number[] {
    const value = Number(current);
    if (!Number.isFinite(value) || this.ivaPresets.includes(value)) {
      return this.ivaPresets;
    }
    return [...this.ivaPresets, value].sort((left, right) => left - right);
  }

  setLineIva(index: number, value: number | string): void {
    const item = this.lineItems[index];
    if (!item) return;
    const rate = Number(value);
    item.iva_percentage = Number.isFinite(rate) ? rate : 0;
  }

  lineNet(item: LineItem): number {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = Number(item.unit_price) || 0;
    const discount = this.clampPercent(item.discount_percentage);
    return quantity * unitPrice * (1 - discount / 100);
  }

  lineTotal(item: LineItem): number {
    const net = this.lineNet(item);
    const iva = this.showIva ? (net * (Number(item.iva_percentage) || 0)) / 100 : 0;
    const ieps = this.showIeps ? (net * (Number(item.ieps_percentage) || 0)) / 100 : 0;
    return net + iva + ieps;
  }

  get draftSubtotal(): number {
    return this.lineItems.reduce((sum, item) => sum + this.lineNet(item), 0);
  }

  get draftIva(): number {
    if (!this.showIva) return 0;
    return this.lineItems.reduce((sum, item) => {
      const net = this.lineNet(item);
      return sum + (net * (Number(item.iva_percentage) || 0)) / 100;
    }, 0);
  }

  get draftIeps(): number {
    if (!this.showIeps) return 0;
    return this.lineItems.reduce((sum, item) => {
      const net = this.lineNet(item);
      return sum + (net * (Number(item.ieps_percentage) || 0)) / 100;
    }, 0);
  }

  get draftTotal(): number {
    return this.draftSubtotal + this.draftIva + this.draftIeps;
  }

  formatMoney(value: number): string {
    const amount = Number.isFinite(value) ? value : 0;
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }

  private clampPercent(value: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(100, parsed);
  }

  private formatQty(value: number): string {
    if (!Number.isFinite(value)) return '0';
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000);
  }

  private focusProductSearch(): void {
    setTimeout(() => {
      const input = this.productSearchInput?.nativeElement;
      if (!input || input.disabled) return;
      input.focus();
      input.select();
    });
  }

  private scrollLinesToEnd(): void {
    setTimeout(() => this.linesEnd?.nativeElement.scrollIntoView({ block: 'nearest' }));
  }

  getAvailableQty(product: any): number {
    const raw = product?.total_available_quantity ?? product?.available_quantity ?? product?.available_qty ?? product?.stock ?? product?.on_hand ?? product?.inventory_qty ?? 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  removeLineItem(index: number): void {
    const item = this.lineItems[index];
    if (item?.line_id) this.removedNames.set(item.line_id, item.product_name || 'un producto');
    this.lineItems.splice(index, 1);
  }

  getProductUoms(index: number): any[] {
    const item = this.lineItems[index];
    if (!item?.product_id) return [];
    if (item.uoms?.length) return item.uoms;
    const product = this.products.find(p => p.product_id === item.product_id || p.id === item.product_id);
    return product?.uoms || [];
  }

  onProductChange(index: number): void {
    const item = this.lineItems[index];
    const product = this.products.find(p => p.product_id === item.product_id || p.id === item.product_id);
    if (product?.uoms?.length > 0) {
      const uom = product.uoms[0];
      item.product_uom_id = uom.id || uom.product_uom_id || uom.uom_id;
      item.product_name = product.product_name || product.name || '';
      item.is_special_order = !!product.is_special_order;
      item.product_sku = product.product_sku || product.sku || '';
      item.available_quantity = this.getAvailableQty(product);
      item.warehouse_names = Array.isArray(product.warehouse_names) ? product.warehouse_names : [];
      item.uom_name = uom.uom_name || uom.name || '';
      item.uoms = product.uoms;
      item.unit_price = Number(uom.cost || item.unit_price || 0);
      item.discount_percentage = Number(item.discount_percentage || 0);
      item.iva_percentage = Number(uom.iva_percentage || item.iva_percentage || 0);
      item.ieps_percentage = this.showIeps ? Number(uom.ieps_percentage || item.ieps_percentage || 0) : 0;
      item.pricing_options = Array.isArray(uom.pricing_options) ? uom.pricing_options : [];
      item.selected_pricing_option_id = '';
      this.applyDefaultPriceListToLine(index);
    }
  }

  onLineUomChange(index: number): void {
    const item = this.lineItems[index];
    const uom = this.getProductUoms(index).find((row) => (row.id || row.product_uom_id || row.uom_id) === item.product_uom_id);
    if (!uom) return;
    item.uom_name = uom.uom_name || uom.name || '';
    item.unit_price = Number(uom.cost || item.unit_price || 0);
    item.discount_percentage = Number(item.discount_percentage || 0);
    item.iva_percentage = Number(uom.iva_percentage || item.iva_percentage || 0);
    item.ieps_percentage = this.showIeps ? Number(uom.ieps_percentage || item.ieps_percentage || 0) : 0;
    item.pricing_options = Array.isArray(uom.pricing_options) ? uom.pricing_options : [];
    item.selected_pricing_option_id = '';
    this.applyDefaultPriceListToLine(index);
  }

  onLinePricingOptionChange(index: number): void {
    const item = this.lineItems[index];
    // Si el usuario elige otra lista a mano, ya no es precio de respaldo.
    if (item.price_fallback_list_id && item.price_fallback_list_id !== item.selected_pricing_option_id) {
      this.clearPriceFallback(item);
    }
    if (!item.selected_pricing_option_id) {
      const uom = this.getProductUoms(index).find((row) => (row.id || row.product_uom_id || row.uom_id) === item.product_uom_id);
      if (!uom) return;
      item.unit_price = Number(uom.cost || item.unit_price || 0);
      item.iva_percentage = this.showIva ? Number(uom.iva_percentage || item.iva_percentage || 0) : 0;
      item.ieps_percentage = this.showIeps ? Number(uom.ieps_percentage || item.ieps_percentage || 0) : 0;
      return;
    }
    const option = (item.pricing_options || []).find((row) => (row.price_list_id || row.id) === item.selected_pricing_option_id);
    if (!option) return;
    item.unit_price = Number(option.price ?? item.unit_price ?? 0);
    item.iva_percentage = this.showIva ? Number(option.iva_percentage ?? item.iva_percentage ?? 0) : 0;
    item.ieps_percentage = this.showIeps ? Number(option.ieps_percentage ?? item.ieps_percentage ?? 0) : 0;
  }

  save(): void {
    if (!this.form.valid || this.lineItems.length === 0) {
      // Lleva a la pestaña donde falta algo.
      this.activeTab.set(!this.form.valid ? 'data' : 'products');
      this.form.markAllAsTouched();
      this.toast.warning('Por favor completa todos los campos y agrega al menos un renglón');
      return;
    }

    const bad = this.asQuotation
      ? -1
      : this.lineItems.findIndex((item) => !(Number(item.quantity) > 0) && !this.isToWeigh(item));
    if (bad >= 0) {
      this.activeTab.set('products');
      this.toast.warning(`Pon la cantidad de ${this.lineItems[bad].product_name || 'todos los productos'}`);
      this.focusLineCell(bad, 'qty');
      return;
    }
    const free = this.rules.confirm_zero_price && !this.asQuotation
      ? this.lineItems.filter((item) => !(Number(item.unit_price) > 0))
      : [];
    if (!free.length) {
      this.submit();
      return;
    }
    const names = free.slice(0, 5).map((item) => item.product_name).join(', ');
    this.dialog
      .open(ConfirmDialogComponent, {
        width: '420px',
        maxWidth: '92vw',
        data: {
          title: free.length === 1 ? 'Un producto va en $0' : `${free.length} productos van en $0`,
          message: `${names}${free.length > 5 ? '…' : ''}. ¿Guardar así?`,
          confirmText: 'Sí, guardar',
          cancelText: 'Revisar',
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) this.submit();
        else this.focusLineCell(this.lineItems.indexOf(free[0]), 'price');
      });
  }

  private linePayload(li: LineItem) {
    return {
      product_id: li.product_id,
      product_uom_id: li.product_uom_id,
      quantity: Number(li.quantity) || 0,
      unit_price: Number(li.unit_price),
      discount_percentage: Number(li.discount_percentage || 0),
      iva_percentage: this.showIva ? Number(li.iva_percentage || 0) : 0,
      ieps_percentage: this.showIeps ? Number(li.ieps_percentage || 0) : 0,
      ...(li.product_discount_id ? { product_discount_id: li.product_discount_id } : {}),
      ...(li.notes?.trim() ? { notes: li.notes.trim() } : {}),
      ...(!this.asQuotation && li.custom_description?.trim()
        ? { custom_description: li.custom_description.trim() }
        : {}),
    };
  }

  private submit(): void {
    if (this.isEditingOrder) {
      this.saveOrderChanges();
      return;
    }
    this.saving = true;
    const fv = this.form.getRawValue();
    const lineItems = this.lineItems.map((li) => this.linePayload(li));

    if (this.asQuotation) {
      const payload = {
        fiscal_configuration_id: fv.fiscal_configuration_id,
        billing_branch_id: fv.billing_branch_id,
        customer_id: fv.customer_id,
        expected_delivery_date: fv.expected_delivery_date,
        notes: (fv.notes || '').trim(),
        line_items: lineItems,
        ...(this.editingGlobalDiscountId
          ? { global_discount_id: this.editingGlobalDiscountId }
          : {}),
        ...(this.editingQuotationType === 'POS'
          ? {
              quotation_type: 'POS' as const,
              warehouse_id: this.editingWarehouseId || undefined,
              seller_user_id: this.editingSellerUserId || undefined,
            }
          : {}),
      };

      const request = this.isEditingQuotation && this.quotationId
        ? this.quotationService.update(this.quotationId, payload)
        : this.quotationService.create(payload);

      request.subscribe({
        next: (quotation) => {
          this.saving = false;
          this.toast.success(
            this.isEditingQuotation
              ? 'Cotización actualizada. El PDF se regeneró.'
              : this.isCloning
                ? `Cotización ${quotation?.folio ?? ''} creada desde ${this.cloneFolio ?? 'el original'}`.replace(/\s+/g, ' ')
                : 'Cotización creada. No se retuvo inventario.',
          );
          this.dialogRef.close(quotation);
        },
        error: (error) => {
          this.saving = false;
          this.cdr.detectChanges();
          const msg =
            error.error?.message ||
            error.message ||
            (this.isEditingQuotation
              ? 'Error al actualizar la cotización'
              : 'Error al crear la cotización');
          this.toast.error(msg);
        }
      });
      return;
    }

    const payload = {
      fiscal_configuration_id: fv.fiscal_configuration_id,
      billing_branch_id: fv.billing_branch_id,
      customer_id: fv.customer_id,
      expected_delivery_date: fv.expected_delivery_date,
      expected_delivery_time: fv.expected_delivery_time || null,
      created_with_ai: !!this.data?.aiOrder || this.draftId === 'ai',
      sale_scope: fv.sale_scope || 'inventory',
      requires_selection_assembly: fv.sale_scope === 'services' ? false : !!fv.requires_selection_assembly,
      for_shipping: !!fv.for_shipping,
      requires_shipping: !!fv.for_shipping,
      estimated_delivery_date: fv.for_shipping ? fv.expected_delivery_date || null : null,
      route_id: this.showRouteField() ? fv.route_id || null : null,
      ...(this.showDeliveryBilling
        ? { delivery_document: fv.delivery_document || null, delivery_payment: fv.delivery_payment || null }
        : {}),
      notes: (fv.notes || '').trim() || undefined,
      currency: (fv.currency === 'USD' ? 'USD' : 'MXN') as 'MXN' | 'USD',
      line_items: lineItems,
    };

    this.salesOrderService.createOrder(payload).subscribe({
      next: (order) => {
        this.saving = false;
        this.finishDraft();
        const special = (order as { special_order?: { folio?: string } | null })?.special_order;
        if (special?.folio) {
          this.toast.success(
            `Se crearon 2 órdenes: ${order?.folio ?? ''} y ${special.folio} Sobre pedido. Compras ya recibió el aviso.`,
          );
          this.closeCreated(order);
          return;
        }
        if ((order as { is_special_order?: boolean })?.is_special_order) {
          this.toast.success(`Orden ${order?.folio ?? ''} creada Sobre pedido. Compras ya recibió el aviso.`);
          this.closeCreated(order);
          return;
        }
        // Sin stock completo: queda Creada y el proceso la surte al llegar inventario.
        const waiting =
          this.allowsOutOfStock &&
          (order as { general_status?: string })?.general_status === 'Creada' &&
          this.lineItems.some(
            (line) => line.item_kind !== 'service' && Number(line.available_quantity ?? 0) < Number(line.quantity || 0),
          );
        this.toast.success(
          waiting
            ? `Orden ${order?.folio ?? ''} creada en espera de inventario: se surte sola cuando llegue.`
            : this.isCloning
              ? `Orden ${order?.folio ?? ''} creada desde ${this.cloneFolio ?? 'el original'}`.replace(/\s+/g, ' ')
              : 'Orden de venta creada exitosamente',
        );
        this.closeCreated(order);
      },
      error: (error) => {
        this.saving = false;
        this.cdr.detectChanges();
        const msg = error.error?.message || error.message || 'Error al crear la orden de venta';
        this.toast.error(msg);
      }
    });
  }

  /** Cierra y, si la organización lo usa, ofrece mandar la confirmación al cliente. */
  private closeCreated(order: any): void {
    this.dialogRef.close(order);
    if (this.rules.confirm_to_customer && order?.id) {
      openOrderConfirmation(this.dialog, { orderId: order.id, folio: order.folio, justCreated: true });
    }
  }

  openCreateServiceModal(): void {
    this.createServiceModalOpen = true;
    this.newService = {
      name: '',
      description: '',
      sku: '',
      sat_clave: '',
      base_uom_catalog_id: '',
      unit_price: 0,
      iva_percentage: 16,
    };
    if (this.uomCatalog.length === 0) {
      this.productService.getUOMCatalog({ limit: 100 }).subscribe({
        next: (rows) => {
          this.uomCatalog = rows ?? [];
          this.cdr.detectChanges();
        },
        error: () => {
          this.toast.error('No se pudieron cargar las unidades');
        },
      });
    }
  }

  closeCreateServiceModal(): void {
    this.createServiceModalOpen = false;
    this.savingService = false;
  }

  get canConfirmCreateService(): boolean {
    return !!(
      this.newService.name.trim() &&
      this.newService.base_uom_catalog_id &&
      Number(this.newService.unit_price) >= 0
    );
  }

  confirmCreateService(): void {
    if (!this.canConfirmCreateService || this.savingService) {
      return;
    }
    this.savingService = true;
    this.productService.createProduct({
      name: this.newService.name.trim(),
      description: this.newService.description.trim() || undefined,
      sku: this.newService.sku.trim() || undefined,
      sat_clave: this.newService.sat_clave.trim() || undefined,
      sat_code: this.newService.sat_clave.trim() || undefined,
      item_kind: 'service',
      base_uom_catalog_id: this.newService.base_uom_catalog_id,
    }).subscribe({
      next: (created) => {
        const productUomId = created.product_uom_id || created.base_product_uom_id || '';
        const uom = this.uomCatalog.find((row) => row.id === this.newService.base_uom_catalog_id);
        this.lineItems.push({
          product_id: created.id,
          product_uom_id: productUomId,
          product_name: created.name,
          product_sku: created.sku,
          description: this.newService.description.trim() || created.description || '',
          item_kind: 'service',
          uom_name: uom?.name || uom?.abbreviation || '',
          uoms: productUomId
            ? [{
                id: productUomId,
                product_uom_id: productUomId,
                name: uom?.name || uom?.abbreviation || 'UOM',
                uom_name: uom?.name || uom?.abbreviation || 'UOM',
                cost: Number(this.newService.unit_price || 0),
                iva_percentage: Number(this.newService.iva_percentage || 0),
                ieps_percentage: 0,
                pricing_options: [],
              }]
            : [],
          quantity: 1,
          unit_price: Number(this.newService.unit_price || 0),
          discount_percentage: 0,
          iva_percentage: Number(this.newService.iva_percentage || 0),
          ieps_percentage: 0,
          notes: '',
        });
        this.savingService = false;
        this.closeCreateServiceModal();
        this.resetAddProductForm();
        this.focusProductSearch();
        this.scrollLinesToEnd();
        this.toast.success('Servicio creado y agregado a la orden');
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.savingService = false;
        this.cdr.detectChanges();
        this.toast.error(error.error?.message || error.message || 'No se pudo crear el servicio');
      },
    });
  }

  cancel(): void {
    if (this.isEditingOrder && !this.loading && this.orderChanges()) {
      this.dialog
        .open(ConfirmDialogComponent, {
          width: '400px',
          maxWidth: '92vw',
          data: {
            title: 'Cambios sin guardar',
            message: 'Si sales ahora, la orden se queda como estaba.',
            confirmText: 'Salir sin guardar',
            cancelText: 'Seguir editando',
            isDangerous: true,
          },
        })
        .afterClosed()
        .subscribe((ok) => {
          if (ok) this.dialogRef.close();
        });
      return;
    }
    this.dialogRef.close();
  }
}
