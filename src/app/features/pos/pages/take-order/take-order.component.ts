import { SUBMODULES } from '../../../../core/config/submodules';
import {
  AfterViewInit,
  Component,
  HostListener,
  NgZone,
  OnDestroy,
  OnInit,
  effect,
  inject,
  untracked,
  signal,
  computed,
  ViewChild,
  ElementRef,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, NavigationStart, Router } from '@angular/router';
import { Observable, Subject, Subscription, catchError, debounceTime, distinctUntilChanged, forkJoin, map, of, switchMap, takeUntil, tap } from 'rxjs';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { formatBusinessDateTime } from '../../../../core/utils/api-datetime.util';
import { SidebarService } from '../../../../core/services/sidebar.service';
import { PosCartDrawerService } from '../../../../core/services/pos-cart-drawer.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AssignedBranch, AuthService } from '../../../../core/services/auth.service';
import { MatDialog } from '@angular/material/dialog';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import {
  LucideAngularModule,
  Search,
  Plus,
  Scale,
  ShoppingCart,
  Trash2,
  Minus,
  Maximize2,
  Minimize2,
  Package,
  User,
  Percent,
  Check,
  Info,
  ChevronDown,
  ChevronRight,
  X,
  RefreshCw,
  LayoutGrid,
  List,
  ListFilter,
  Store,
  Warehouse,
  Hash,
  Receipt,
  Pencil,
  ChevronLeft,
  Truck,
} from 'lucide-angular';
import { PosOverlayHostDirective } from '../../directives/pos-overlay-host.directive';
import {
  PosConfirmDialogComponent,
  PosConfirmDialogData,
} from '../../components/pos-confirm-dialog/pos-confirm-dialog.component';
import { PosSellerCodePanelComponent } from '../../components/seller-code-panel/seller-code-panel.component';
import { PosCortesDialogComponent } from '../../components/pos-cortes-dialog/pos-cortes-dialog.component';
import {
  PosCustomerPickerDialogComponent,
  PosCustomerPickerDialogResult,
} from '../../components/pos-customer-picker-dialog/pos-customer-picker-dialog.component';
import { PosBranchSessionService } from '../../services/pos-branch-session.service';
import { UnclosedDailyShiftDialogComponent } from '../../components/unclosed-daily-shift-dialog/unclosed-daily-shift-dialog.component';
import {
  PosCheckoutConfirmDialogComponent,
  PosCheckoutConfirmDialogData,
  PosCheckoutConfirmResult,
  isPosCheckoutQuoteResult,
} from '../../components/pos-checkout-confirm-dialog/pos-checkout-confirm-dialog.component';
import { ProductDetailModalComponent } from '../../../settings/components/product-detail-modal/product-detail-modal.component';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { POSService } from '../../services/pos.service';
import { PosScaleService, isWeightUom } from '../../services/pos-scale.service';
import { PosSettingsService } from '../../services/pos-settings.service';
import { POS_WEIGH_DIALOG_CONFIG, PosWeighDialogComponent, PosWeighDialogData } from '../../components/pos-weigh-dialog/pos-weigh-dialog.component';
import {
  acceptSlotReprice,
  PosCartSlotId,
  PosCartSlotLine,
  PosCartSlotState,
  PosCartSlotsService,
} from '../../services/pos-cart-slots.service';
import {
  PosFolioCartPick,
  PosFoliosDialogComponent,
} from '../../components/pos-folios-dialog/pos-folios-dialog.component';
import { PosSellerUser, PosStateService } from '../../services/pos-state.service';
import { POSCart, POSCartItem, PosCajaQueueTicket, PosSaleInProgress } from '../../models/pos.model';
import {
  enrichPosInventorySummary,
  normalizePosInventorySummary,
  persistPosWarehouseId,
  PosInventorySummaryResponse,
  PosApplicableDiscount,
  normalizePosPricingOptions,
  collectPosPricingOptions,
  unwrapProductPriceList,
  filterProductPricesForUom,
  PosPricingOption,
  resetPosWarehouseForBranch,
  firstPosSummaryWarehouseId,
} from '../../models/pos-inventory-summary.model';
import { ProductService } from '../../../settings/services/product.service';
import {
  buildVentasPosOrderPayload,
  isPosOrderQueued,
  mapCartLineToOrderLine,
  mapInProgressLineToCartItem,
  posSaleObservation,
  resolveFiscalConfigurationIdFromBranch,
  todayIsoDate,
} from '../../utils/pos-order.util';
import {
  isAdvanceConceptSku,
  AdvanceWizardDialogComponent,
  AdvanceWizardOpenResult,
} from '../../../quotations/components/advance-wizard-dialog/advance-wizard-dialog.component';
import { QuotationService } from '../../../quotations/services/quotation.service';
import { SalesOrderService } from '../../../sales-orders/services/sales-order.service';
import { defaultStampEnvironment } from '../../../sales-orders/models/sales-order-electronic-invoice.model';
import { isValidWalkInRfc, normalizeWalkInRfc } from '../../utils/walk-in-ticket.util';
import { prettyPosBranchLabel } from '../../utils/pos-branch-label.util';
import { PosBranchStockResponse } from '../../models/pos-branch-stock.model';
import { resolvePosCollectCustomerId } from '../../utils/pos-collect.util';
import { posRegisteredCustomerLabel } from '../../models/pos-collected-sales.model';
import { isDiscountApiError, formatGlobalDiscountLabel, formatApplicableDiscountLabel } from '../../utils/pos-discount.util';
import { GlobalDiscountService } from '../../../global-discounts/services/global-discount.service';
import { GlobalDiscount } from '../../../global-discounts/models/global-discount.model';
import { GLOBAL_DISCOUNT_PERMISSIONS } from '../../../global-discounts/config/permissions.config';
import { GlobalDiscountFormDialogComponent } from '../../../global-discounts/components/global-discount-form-dialog/global-discount-form-dialog.component';
import { QUOTATION_PERMISSIONS } from '../../../quotations/config/permissions.config';
import { POS_PERMISSIONS } from '../../config/permissions.config';
import { normalizePriceDiscountPercent } from '../../utils/pos-discount.util';
import { mapPosApiErrorMessage, posProductLabelsById } from '../../constants/pos-api-errors';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { freightPieces, freightPriceFor, hasUnpricedFreight } from '../../utils/pos-freight.util';
import { formatMeasureTotalsLine, hasMeasureTotals } from '../../../../core/utils/inventory-measure.util';
import { formatUnitCurrency } from '../../../../core/utils/unit-money.util';
import { formatInventoryNumber } from '../../../inventory/utils/inventory-list.util';
import { CustomerService } from '../../../../core/services/customer.service';
import { unwrapCustomerPayload } from '../../../customers/utils/customer-credit.util';
import {
  buildCustomerFiscalSnapshot,
  PosCheckoutCustomerFiscal,
  PosCheckoutCustomerSnapshot,
} from '../../components/pos-checkout-confirm-dialog/pos-checkout-confirm-dialog.component';
import { CustomerEditModalComponent } from '../../../customers/components/customer-edit-modal/customer-edit-modal.component';
import { CUSTOMER_FORM_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { isTabletDevice } from '../../../../core/utils/tablet-device.util';
import { PosReceiptPrintService } from '../../services/pos-receipt-print.service';
import { PosSwipeDeleteDirective } from '../../directives/pos-swipe-delete.directive';
import { printTicketWithPrinterFallback } from '../../utils/ensure-ticket-printer.util';


/** Folio abierto en el carrito, guardado aparte de C1/C2/C3 (que guardan lo estacionado). */
const EDITING_TICKET_STORAGE = 'pos.editingTicket.v1';

interface PosEditingTicketSnapshot {
  slot: PosCartSlotId;
  saleId: string;
  folio: string | null;
  kind: 'sale' | 'advance';
  advanceAmount: number | null;
  advanceUsoCfdi: string | null;
  advanceMetodoPago: 'PUE' | 'PPD' | null;
  advanceCollected: boolean;
  advanceEnvironment: 'demo' | 'production' | null;
  quotationId: string | null;
  quotationFolio: string | null;
  advanceInvoiceId: string | null;
  forShipping: boolean;
  notes: string;
  customerId: string;
  orderCustomerId: number | string | null;
  customerName: string;
  walkInName: string;
  walkInRfc: string;
  globalDiscount: GlobalDiscount | null;
  items: POSCartItem[];
  savedAt: number;
}

/** Venta directa (La Góndola): copias del ticket al registrar la venta. */
const DIRECT_SALE_TICKET_COPIES = 2;

@Component({
  selector: 'app-take-order',
  standalone: true,
  imports: [
    PosSwipeDeleteDirective,
    CommonModule,
    FormsModule,
    LucideAngularModule,
    SpinnerComponent,
    PosOverlayHostDirective,
    PosSellerCodePanelComponent,
  ],
  templateUrl: './take-order.component.html',
  styleUrls: ['./take-order.component.scss'],
})
export class TakeOrderComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('posRoot') posRootRef?: ElementRef<HTMLElement>;
  @ViewChild('catalogSearch') catalogSearchRef?: ElementRef<HTMLInputElement>;
  @ViewChild('catalogList') catalogListRef?: ElementRef<HTMLElement>;
  readonly Search = Search;
  readonly Plus = Plus;
  readonly Scale = Scale;
  /** Báscula de esta caja (Configurar impresora › Báscula). */
  readonly scale = inject(PosScaleService);
  private readonly posSettings = inject(PosSettingsService);
  readonly ShoppingCart = ShoppingCart;
  readonly Trash2 = Trash2;
  readonly Minus = Minus;
  readonly Maximize2 = Maximize2;
  readonly Minimize2 = Minimize2;
  readonly Package = Package;
  readonly User = User;
  readonly Percent = Percent;
  readonly Check = Check;
  readonly Info = Info;
  readonly ChevronDown = ChevronDown;
  readonly ChevronRight = ChevronRight;
  readonly X = X;
  readonly Pencil = Pencil;
  readonly ChevronLeft = ChevronLeft;
  readonly Truck = Truck;
  readonly RefreshCw = RefreshCw;
  readonly Store = Store;
  readonly LayoutGrid = LayoutGrid;
  readonly List = List;
  readonly ListFilter = ListFilter;
  readonly Warehouse = Warehouse;
  readonly Hash = Hash;
  readonly Receipt = Receipt;

  // Cada vez que se entra al POS el catálogo arranca en lista; el cambio a tarjetas dura solo mientras la pantalla está abierta.
  // Vista inicial: lista; cuadrícula si la organización tiene el submódulo pos_catalog_cards.
  // Al refrescar la pestaña se conserva la vista elegida (sessionStorage); si no hay, la del submódulo.
  catalogView = signal<'cards' | 'list' | 'branches'>(
    TakeOrderComponent.readSession('pos_catalog_view') === 'cards' ||
      TakeOrderComponent.readSession('pos_catalog_view') === 'list'
      ? (TakeOrderComponent.readSession('pos_catalog_view') as 'cards' | 'list')
      : inject(AuthService).hasFeature(SUBMODULES.posCatalogCards) ? 'cards' : 'list',
  );
  private static readonly CATALOG_VIEW_KEY = 'pos_catalog_view';
  private static readonly CATALOG_SEARCH_KEY = 'pos_catalog_search';

  private static readSession(key: string): string {
    try {
      return sessionStorage.getItem(key) ?? '';
    } catch {
      return '';
    }
  }

  private static writeSession(key: string, value: string): void {
    try {
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch {
      /* sin almacenamiento: no pasa nada */
    }
  }
  /** Existencia baja (sin mínimo por producto en el catálogo POS): se pinta en ámbar. */
  private static readonly LOW_STOCK_THRESHOLD = 5;
  branchStock = signal<PosBranchStockResponse | null>(null);
  branchTableLoading = signal(false);
  branchTableError = signal('');
  private branchTableRequest = 0;
  readonly branchRows = computed(() => this.buildBranchRows());
  catalogBranchId = signal('');
  browseBranches = signal<AssignedBranch[]>([]);
  shortcutsOpen = signal(false);
  cajaQueueOpen = signal(false);
  cajaQueue = signal<PosCajaQueueTicket[]>([]);
  cajaExpandedId = signal<string | null>(null);
  loadingCajaQueue = signal(false);
  recallingId = signal<string | null>(null);

  private static readonly CART_TOTALS_OPEN_KEY = 'pos_cart_totals_open';
  cartTotalsOpen = signal(TakeOrderComponent.readCartTotalsOpen());

  products = signal<any[]>([]);
  filteredProducts = signal<any[]>([]);

  /** Búsqueda del catálogo; sobrevive a refrescar la pestaña. */
  searchTerm = signal<string>(TakeOrderComponent.readSession('pos_catalog_search'));
  /** Índice marcado en los resultados de la búsqueda. -1 si no hay búsqueda activa. */
  catalogActiveIndex = signal(-1);
  readonly markedCatalogIndex = computed(() => {
    if (!this.searchTerm().trim() || this.filteredProducts().length === 0) {
      return -1;
    }
    const index = this.catalogActiveIndex();
    if (index < 0 || index >= this.filteredProducts().length) {
      return 0;
    }
    return index;
  });
  readonly formatStock = formatInventoryNumber;
  catalogWarehouseId = signal('');
  catalogFiltersOpen = signal(false);
  /** Permite agregar productos con existencia 0. Esos renglones solo se cotizan. No cambia lo que muestra la búsqueda. */
  allowWithoutInventory = signal(false);
  readonly catalogFiltersCount = computed(
    () => (this.catalogWarehouseId() ? 1 : 0) + (this.allowWithoutInventory() ? 1 : 0),
  );
  loading = signal<boolean>(false);
  saving = signal<boolean>(false);
  confirming = signal<boolean>(false);
  salesInProgress = signal<PosSaleInProgress[]>([]);
  loadingTickets = signal(false);
  editingSaleId = signal<string | null>(null);
  editingFolio = signal<string | null>(null);
  editingTicketKind = signal<'sale' | 'advance'>('sale');
  editingAdvanceAmount = signal<number | null>(null);
  editingAdvanceUsoCfdi = signal<string | null>(null);
  editingAdvanceMetodoPago = signal<'PUE' | 'PPD' | null>(null);
  editingAdvanceCollected = signal(false);
  editingAdvanceEnvironment = signal<'demo' | 'production' | null>(null);
  editingQuotationId = signal<string | null>(null);
  editingQuotationFolio = signal<string | null>(null);
  editingAdvanceInvoiceId = signal<string | null>(null);
  readonly pdfBusy = signal<'' | 'advance' | 'quote' | 'sale'>('');
  ticketSlotAsk = signal<PosSaleInProgress | null>(null);
  editingForShipping = signal(false);
  selectedCustomerRouteId = signal<string | null>(null);
  editingNotes = signal('');
  private pendingResumeTicketId: string | null = null;

  selectedCustomerId = signal('');
  private customerFiscalCache: { id: string; fiscal: PosCheckoutCustomerFiscal } | null = null;
  selectedCustomerName = signal('Público en General');
  selectedOrderCustomerId = signal<number | string | null>(null);
  walkInName = signal('');
  readonly saleIvaPercent = signal<0 | 8 | 16>(inject(AuthService).hasFeature(SUBMODULES.posZeroIva) ? 0 : 8);
  walkInTicketOpen = signal(false);
  walkInRfc = signal('');
  activeCartSlot = signal<PosCartSlotId>(1);
  readonly landedSlot = signal<PosCartSlotId | null>(null);
  slotsReady = signal(false);
  private repriceToken = 0;
  private repriceSub: Subscription | null = null;
  private landedTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingGlobalDiscountId: string | null = null;
  readonly hasSelectedCustomer = computed(() => Boolean(this.selectedCustomerId()));
  readonly walkInRfcInvalid = computed(() => !isValidWalkInRfc(this.walkInRfc()));

  priceListError = signal<boolean>(false);
  isFullscreen = signal<boolean>(false);
  /** Tableta (iPad, Samsung, Android): controles más grandes y sesión en un solo botón. No aplica en computadora. */
  readonly tabletMode = isTabletDevice();
  /** Tableta: menú de sesión (corte, terminal, sucursal, vendedor) abierto. */
  readonly sessionMenuOpen = signal(false);
  private readonly receiptPrint = inject(PosReceiptPrintService);
  /** Botones de categoría arriba del catálogo (submódulo pos_category_chips). */
  readonly categoryChipsOn = inject(AuthService).hasFeature(SUBMODULES.posCategoryChips);
  /** IVA 0% (submódulo pos_zero_iva): el cliente paga el precio de lista; no se suma IVA. */
  readonly zeroIva = inject(AuthService).hasFeature(SUBMODULES.posZeroIva);
  readonly posCategories = signal<{ id: string; name: string; products: number }[]>([]);
  /** Fila de categorías: flechas visibles solo si hay más botones hacia ese lado (computadora). */
  private readonly catChipsRef = viewChild<ElementRef<HTMLElement>>('catChips');
  readonly catCanLeft = signal(false);
  readonly catCanRight = signal(false);
  /** '' = Todos. Con texto en el buscador se busca en todas las categorías. */
  readonly selectedCategoryId = signal('');
  private categoriesRequested = false;
  /** El siguiente Esc sale de pantalla completa. El primero solo limpia la búsqueda. */
  private escExitArmed = false;
  /** El navegador suelta pantalla completa con Esc; hay que volver a entrar si ese Esc era para la búsqueda. */
  private restoreFullscreenAfterEsc = false;
  private escapeLocked = false;

  cartAppliedDiscounts = computed(() =>
    this.posService
      .cart()
      .items.filter((item) => item.line_discount_amount > 0 && item.selected_discount)
      .map((item) => ({
        productName: item.product_name,
        discountName: item.selected_discount!.name,
        amount: item.line_discount_amount,
      }))
  );

  cartHasDiscounts = computed(() => this.posService.cart().total_discount > 0);

  cartHasGlobalDiscount = computed(() => this.posService.cart().global_discount_amount > 0);
  globalDiscountPickerOpen = signal(false);

  cartHasItems = computed(() => this.posService.cart().items.length > 0);
  /** Hay un producto sin inventario que solo se cotiza (los que llevan flete sí se venden). */
  cartHasWithoutInventory = computed(() =>
    this.posService.cart().items.some((item) => item.without_inventory && !this.sellsUnstocked(item.product_id)),
  );

  readonly isEditingReturnedTicket = computed(() => Boolean(this.editingSaleId()));
  readonly isEditingReturnedAdvance = computed(
    () => this.isEditingReturnedTicket() && this.editingTicketKind() === 'advance',
  );

  canUseGlobalDiscounts = computed(() =>
    GLOBAL_DISCOUNT_PERMISSIONS.viewList.some((permission) =>
      this.authService.hasPermission(permission)
    )
  );

  canCreateGlobalDiscounts = computed(() =>
    GLOBAL_DISCOUNT_PERMISSIONS.create.some((permission) =>
      this.authService.hasPermission(permission)
    )
  );

  readonly canApplyPriceDiscount = computed(() =>
    this.authService.hasPermission(POS_PERMISSIONS.applyPriceDiscount),
  );

  priceDiscountOpenIndex = signal<number | null>(null);
  priceDiscountDropUp = signal(false);
  priceDiscountAlignEnd = signal(false);
  customPriceDiscount = signal('');

  cartPriceDiscounts = computed(() =>
    this.posService
      .cart()
      .items.filter((item) => (item.price_discount_amount ?? 0) > 0.009)
      .map((item) => ({
        productName: item.product_name,
        percent: item.price_discount_percentage ?? 0,
        amount: item.price_discount_amount ?? 0,
      })),
  );

  cartHasPriceDiscount = computed(() => (this.posService.cart().total_price_discount ?? 0) > 0.009);

  applicableGlobalDiscounts = signal<GlobalDiscount[]>([]);
  loadingGlobalDiscounts = signal(false);

  private lastInventorySummary = signal<PosInventorySummaryResponse | null>(null);
  /** Enter llegó antes de que la búsqueda terminara: agrega el primer resultado. */
  private addHighlightedOnNextResults = false;
  private readonly onWindowKeydown = (event: KeyboardEvent): void => {
    if (event.type !== 'keydown') {
      return;
    }
    this.ngZone.run(() => this.onPosKeydown(event));
  };

  photoLoadingStates = signal<Map<string, boolean>>(new Map());
  photoErrorStates = signal<Map<string, boolean>>(new Map());

  /** Código de vendedor inline (tarjeta en el área del catálogo). */
  readonly sellerCodeLoading = signal(false);
  readonly sellerCodeError = signal<string | null>(null);
  /** Vendedor anterior mientras se cambia de vendedor (permite cancelar). */
  readonly previousSeller = signal<PosSellerUser | null>(null);
  private readonly sellerCodePanel = viewChild(PosSellerCodePanelComponent);
  private unclosedDialogOpen = false;
  private acknowledgedUnclosedIds = new Set<string>();
  private productPricingCache = new Map<string, PosPricingOption[]>();
  private readonly sidebar = inject(SidebarService);
  /** Carrito lateral en móvil: el botón vive en la barra del layout. */
  readonly cartDrawer = inject(PosCartDrawerService);
  private readonly destroy$ = new Subject<void>();
  private readonly searchInput$ = new Subject<string>();
  private lastAppliedSearch: string | null = null;

  constructor(
    public posService: POSService,
    public posState: PosStateService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private toast: ToastService,
    private dialog: MatDialog,
    private globalDiscountService: GlobalDiscountService,
    private productService: ProductService,
    private posBranchSession: PosBranchSessionService,
    private customerService: CustomerService,
    private ngZone: NgZone,
    private cartSlots: PosCartSlotsService,
    private quotations: QuotationService,
    private salesOrders: SalesOrderService,
  ) {
    effect(() => {
      const ready = this.slotsReady();
      const editing = this.editingSaleId();
      const slot = this.activeCartSlot();
      const cart = this.posService.cart();
      const customerId = this.selectedCustomerId();
      const customerName = this.selectedCustomerName();
      const orderCustomerId = this.selectedOrderCustomerId();
      const walkInName = this.walkInName();
      const walkInRfc = this.walkInRfc();
      if (!ready || editing) {
        return;
      }
      const key = this.slotScopeKey();
      if (!key) {
        return;
      }
      const state: PosCartSlotState = {
        customerId: customerId || (orderCustomerId != null ? String(orderCustomerId) : null),
        customerName,
        walkInName,
        walkInRfc,
        globalDiscountId: cart.global_discount_id,
        lines: cart.items.filter((item) => !item.is_freight).map((item) => this.lineIdentity(item)),
      };
      untracked(() => this.cartSlots.writeSlot(key, slot, state));
    });
    // Folio abierto en el carrito (ticket regresado o anticipo): se guarda aparte para que
    // no se pierda al salir de la vista, recargar o cuando llega una actualización.
    effect(() => {
      const saleId = this.editingSaleId();
      const cart = this.posService.cart();
      const ready = this.slotsReady();
      const snapshot: PosEditingTicketSnapshot | null = saleId
        ? {
            slot: this.activeCartSlot(),
            saleId,
            folio: this.editingFolio(),
            kind: this.editingTicketKind(),
            advanceAmount: this.editingAdvanceAmount(),
            advanceUsoCfdi: this.editingAdvanceUsoCfdi(),
            advanceMetodoPago: this.editingAdvanceMetodoPago(),
            advanceCollected: this.editingAdvanceCollected(),
            advanceEnvironment: this.editingAdvanceEnvironment(),
            quotationId: this.editingQuotationId(),
            quotationFolio: this.editingQuotationFolio(),
            advanceInvoiceId: this.editingAdvanceInvoiceId(),
            forShipping: this.editingForShipping(),
            notes: this.editingNotes(),
            customerId: this.selectedCustomerId(),
            orderCustomerId: this.selectedOrderCustomerId(),
            customerName: this.selectedCustomerName(),
            walkInName: this.walkInName(),
            walkInRfc: this.walkInRfc(),
            globalDiscount: cart.selected_global_discount ?? null,
            items: cart.items,
            savedAt: Date.now(),
          }
        : null;
      if (!ready || !snapshot) {
        return;
      }
      untracked(() => this.writeEditingSnapshot(snapshot));
    });
    // Número del botón del carrito en la barra móvil.
    effect(() => {
      const count = this.posService.cart().items.length;
      untracked(() => this.cartDrawer.setCount(count));
    });
  }

  readonly canSell = computed(() => this.posState.canCaptureSales());
  readonly canQuote = computed(
    () =>
      this.posState.canCaptureSales() &&
      this.authService.hasPermission(QUOTATION_PERMISSIONS.create),
  );

  readonly cartProductsTabLabel = computed(() => {
    const count = this.posService.cart().items.length;
    return count > 0 ? `Carrito (${count})` : 'Carrito';
  });

  toggleCartTotals(): void {
    const next = !this.cartTotalsOpen();
    this.cartTotalsOpen.set(next);
    try {
      localStorage.setItem(TakeOrderComponent.CART_TOTALS_OPEN_KEY, next ? 'true' : 'false');
    } catch {
      /* ignore quota / private mode */
    }
  }

  /** Por debajo de 1280px la lista y las existencias por sucursal se pintan como tarjeta única (`.lp-card`). */
  readonly catalogCompact = signal(TakeOrderComponent.matches('(max-width: 1279px)'));
  private compactQuery: MediaQueryList | null = null;
  private desktopQuery: MediaQueryList | null = null;
  private readonly onCompactChange = (event: MediaQueryListEvent): void => {
    this.catalogCompact.set(event.matches);
  };
  /** Al pasar a escritorio el carrito vuelve a su columna: el drawer no debe quedar abierto. */
  private readonly onDesktopChange = (event: MediaQueryListEvent): void => {
    if (event.matches) {
      this.cartDrawer.close();
    }
  };

  private static matches(query: string): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  }

  private watchLayoutQueries(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    this.compactQuery = window.matchMedia('(max-width: 1279px)');
    this.compactQuery.addEventListener('change', this.onCompactChange);
    this.catalogCompact.set(this.compactQuery.matches);
    this.desktopQuery = window.matchMedia('(min-width: 1024px)');
    this.desktopQuery.addEventListener('change', this.onDesktopChange);
  }

  private unwatchLayoutQueries(): void {
    this.compactQuery?.removeEventListener('change', this.onCompactChange);
    this.desktopQuery?.removeEventListener('change', this.onDesktopChange);
  }

  /** Tono del stock en la tarjeta: sin existencia = bad, poca (≤ umbral) = warn, resto = good. */
  catalogStockTone(quantity: number | null | undefined): 'good' | 'warn' | 'bad' {
    const qty = Number(quantity) || 0;
    if (qty <= 0) {
      return 'bad';
    }
    return qty <= TakeOrderComponent.LOW_STOCK_THRESHOLD ? 'warn' : 'good';
  }

  /** Línea gris de la tarjeta: unidad · almacén · medidas. */
  catalogCardMeta(product: any): string {
    return [this.catalogUomLabel(product), this.stockWarehouseLabel(product), this.productMeasureLine(product)]
      .filter((part) => !!part)
      .join(' · ');
  }

  setCatalogView(view: 'cards' | 'list' | 'branches'): void {
    this.catalogView.set(view);
    if (view !== 'branches') TakeOrderComponent.writeSession(TakeOrderComponent.CATALOG_VIEW_KEY, view);
    if (view === 'branches') {
      this.loadBranchTable(this.searchTerm());
    }
  }

  private static readCartTotalsOpen(): boolean {
    try {
      return localStorage.getItem(TakeOrderComponent.CART_TOTALS_OPEN_KEY) !== 'false';
    } catch {
      return true;
    }
  }

  private notifyError(message: string, duration = 4500): void {
    this.toast.error(message, { duration });
  }

  private mapPosError(
    backendMessage: string | string[] | undefined | null,
    items?: POSCartItem[],
  ): string {
    return mapPosApiErrorMessage(backendMessage, posProductLabelsById(items));
  }

  private notifySuccess(message: string, duration = 3000): void {
    this.toast.success(message, { duration });
  }

  /** Venta / cotización / anticipo terminados: aviso y cierra el carrito lateral (móvil). */
  private notifyFlowDone(message: string, duration = 3000): void {
    this.notifySuccess(message, duration);
    this.cartDrawer.close();
  }

  private notifyInfo(message: string, duration = 3500): void {
    this.toast.info(message, { duration });
  }

  ngOnInit(): void {
    // IVA 0%: un carrito guardado de antes (con 8%) se pasa a 0% para que el total sea el precio de lista.
    if (this.zeroIva && this.posService.cart().items.some((item) => Number(item.iva_percentage) !== 0)) {
      this.posService.replaceCart(this.posService.cart().items.map((item) => ({ ...item, iva_percentage: 0, ieps_percentage: 0 })));
    }
    void this.posSettings.load(true);
    this.refreshFreight();
    document.addEventListener('visibilitychange', this.onTabVisible);
    this.sidebar.enterPosWorkbench('ventas');
    this.cartDrawer.setAvailable(true);
    this.watchLayoutQueries();
    this.cartDrawer.setCount(this.posService.cart().items.length);
    this.router.events.pipe(takeUntil(this.destroy$)).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.cartDrawer.close();
      }
    });
    window.addEventListener('keydown', this.onWindowKeydown, true);
    this.searchInput$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((term) => this.applyCatalogSearch(term));
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    const resumeTicket = this.route.snapshot.queryParamMap.get('ticket');
    if (resumeTicket) {
      this.pendingResumeTicketId = resumeTicket;
    }
    if (this.authService.isPosCobranzaTerminal()) {
      void this.router.navigate(['/pos/cobranza'], { replaceUrl: true });
    }
  }

  ngAfterViewInit(): void {
    if (this.authService.isPosCobranzaTerminal()) {
      return;
    }
    this.posBranchSession.ensureSelected().subscribe({
      next: (ok) => {
        if (!ok) {
          return;
        }
        resetPosWarehouseForBranch(this.authService.getBillingBranchId());
        this.syncBrowseBranches(this.authService.getBillingBranchId());
        const fiscalFromLogin = this.authService.getFiscalConfigurationId();
        if (fiscalFromLogin) {
          this.posState.fiscalConfigurationId.set(fiscalFromLogin);
        }
        if (this.canUseGlobalDiscounts()) {
          this.loadApplicableGlobalDiscounts();
        }
        this.loadCartSlots();
        this.loadData();
      },
      error: (error) => {
        if (this.isSilentLoadError(error)) return;
        this.notifyError(mapPosApiErrorMessage(error?.error?.message), 5000);
      },
    });
  }

  loadApplicableGlobalDiscounts(): void {
    if (!this.canUseGlobalDiscounts()) {
      this.applicableGlobalDiscounts.set([]);
      this.loadingGlobalDiscounts.set(false);
      return;
    }

    this.loadingGlobalDiscounts.set(true);
    this.globalDiscountService.getApplicableGlobalDiscounts().subscribe({
      next: (discounts) => {
        this.applicableGlobalDiscounts.set(discounts ?? []);
        this.loadingGlobalDiscounts.set(false);
        this.syncSelectedGlobalDiscount(discounts ?? []);
        this.tryApplyPendingGlobalDiscount();
      },
      error: () => {
        this.applicableGlobalDiscounts.set([]);
        this.loadingGlobalDiscounts.set(false);
      },
    });
  }

  openCreateGlobalDiscount(): void {
    if (!this.canCreateGlobalDiscounts()) {
      this.notifyError('No tienes permiso para crear descuentos globales', 3500);
      return;
    }

    this.dialog
      .open(GlobalDiscountFormDialogComponent, {
        width: '640px',
        maxWidth: '95vw',
        maxHeight: '90vh',
        panelClass: 'pos-dialog-panel',
        data: { discount: null },
      })
      .afterClosed()
      .subscribe((created) => {
        if (created) {
          this.loadApplicableGlobalDiscounts();
        }
      });
  }

  onGlobalDiscountChange(discountId: string): void {
    if (!this.canUseGlobalDiscounts()) {
      return;
    }
    if (!discountId) {
      this.posService.setGlobalDiscount(null);
      return;
    }
    const discount = this.applicableGlobalDiscounts().find((item) => item.id === discountId) ?? null;
    this.posService.setGlobalDiscount(discount);
  }

  formatGlobalDiscountOption = formatGlobalDiscountLabel;
  formatLineDiscountOption = formatApplicableDiscountLabel;

  selectedGlobalDiscountId(): string {
    return this.posService.cart().global_discount_id ?? '';
  }

  private syncSelectedGlobalDiscount(discounts: GlobalDiscount[]): void {
    const selectedId = this.posService.cart().global_discount_id;
    if (!selectedId) {
      return;
    }
    const stillApplicable = discounts.find((item) => item.id === selectedId) ?? null;
    if (!stillApplicable) {
      this.posService.setGlobalDiscount(null);
      return;
    }
    this.posService.setGlobalDiscount(stillApplicable);
  }

  isCobranzaTerminal(): boolean {
    return this.authService.isPosCobranzaTerminal();
  }

  ngOnDestroy(): void {
    this.sidebar.leavePosWorkbench('ventas');
    this.cartDrawer.setAvailable(false);
    this.unwatchLayoutQueries();
    this.cancelSlotReprice();
    if (this.landedTimer) clearTimeout(this.landedTimer);
    window.removeEventListener('keydown', this.onWindowKeydown, true);
    this.destroy$.next();
    this.destroy$.complete();
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('visibilitychange', this.onTabVisible);
  }

  terminalLabel(): string {
    const email = this.authService.user_info?.email ?? '';
    return email.split('@')[0] || 'Ventas';
  }

  branchLabel(): string {
    return this.posBranchSession.label();
  }

  canSwitchBranch(): boolean {
    return this.posBranchSession.canSwitch();
  }

  catalogIsReadOnly(): boolean {
    const view = this.catalogBranchId().trim();
    const sell = (this.authService.getBillingBranchId() || '').trim();
    return Boolean(view && sell && view !== sell);
  }

  catalogBranchLabel(): string {
    const id = this.catalogBranchId();
    const match = this.browseBranches().find((row) => row.id === id);
    return match?.display_name || match?.code || 'otra sucursal';
  }

  onCatalogBranch(branchId: string): void {
    this.catalogBranchId.set(branchId);
    this.catalogWarehouseId.set('');
    this.loadProducts(this.searchTerm());
  }

  private syncBrowseBranches(sellingBranchId?: string | null): void {
    const branches = this.authService.getAssignedBranches();
    this.browseBranches.set(branches);
    const selling = (sellingBranchId || this.authService.getBillingBranchId() || '').trim();
    this.catalogBranchId.set(selling);
  }

  onPosKeydown(event: KeyboardEvent): void {
    if (this.isCobranzaTerminal()) {
      return;
    }
    const key = event.key;
    if (key !== 'Escape') {
      this.escExitArmed = false;
    }
    if (this.isPlainCtrl(event, 'KeyI')) {
      event.preventDefault();
      if (this.dialog.openDialogs.length || !this.canSell()) {
        return;
      }
      this.shortcutsOpen.set(false);
      this.openCustomerPicker();
      return;
    }
    if (this.isPlainCtrl(event, 'KeyM')) {
      event.preventDefault();
      if (this.dialog.openDialogs.length) {
        return;
      }
      this.openCajaQueue();
      return;
    }
    if (key === 'Escape') {
      if (event.repeat) {
        return;
      }
      if (this.dialog.openDialogs.length) {
        this.escExitArmed = false;
        this.armFullscreenRestore();
        return;
      }
      if (this.priceDiscountOpenIndex() != null) {
        event.preventDefault();
        this.priceDiscountOpenIndex.set(null);
        this.escExitArmed = false;
        this.armFullscreenRestore();
        return;
      }
      // Carrito lateral abierto (móvil): Esc lo cierra antes que cualquier otra cosa del catálogo.
      if (this.cartDrawer.open()) {
        event.preventDefault();
        this.cartDrawer.close();
        this.escExitArmed = false;
        return;
      }
      if (this.catalogFiltersOpen()) {
        event.preventDefault();
        this.catalogFiltersOpen.set(false);
        this.escExitArmed = false;
        this.armFullscreenRestore();
        return;
      }
      if (this.shortcutsOpen()) {
        event.preventDefault();
        this.shortcutsOpen.set(false);
        this.escExitArmed = false;
        this.armFullscreenRestore();
        return;
      }
      if (this.cajaQueueOpen()) {
        event.preventDefault();
        if (this.cajaExpandedId()) {
          this.cajaExpandedId.set(null);
        } else {
          this.cajaQueueOpen.set(false);
        }
        this.escExitArmed = false;
        this.armFullscreenRestore();
        return;
      }
      event.preventDefault();
      if (this.searchTerm()) {
        this.clearSearch();
        this.escExitArmed = true;
        this.armFullscreenRestore();
        return;
      }
      if (this.escExitArmed && (document.fullscreenElement || this.isFullscreen())) {
        this.escExitArmed = false;
        this.restoreFullscreenAfterEsc = false;
        this.escapeLocked = false;
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        }
        return;
      }
      this.escExitArmed = true;
      this.catalogSearchRef?.nativeElement?.focus();
      this.armFullscreenRestore();
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey || this.dialog.openDialogs.length) {
      return;
    }
    if (this.shortcutsOpen() || this.cajaQueueOpen() || this.cartDrawer.open()) {
      return;
    }
    const target = event.target as HTMLElement | null;
    const inSearch = target?.classList?.contains('pos-search__input') === true;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      if (this.catalogView() === 'branches' || !this.catalogKeysAllowed(target) || this.markedCatalogIndex() < 0) {
        return;
      }
      event.preventDefault();
      this.moveCatalogSelection(key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (key === 'Enter') {
      if (this.catalogView() === 'branches' || !this.catalogKeysAllowed(target) || event.repeat) {
        return;
      }
      if (target?.closest('.pos-product-row, .pos-card, .pos-list-card')) {
        return;
      }
      const product = this.activeCatalogProduct();
      if (!product) {
        if (inSearch && this.searchTerm().trim()) {
          event.preventDefault();
          this.addHighlightedOnNextResults = true;
        }
        return;
      }
      if (!this.canAddToCart(product)) {
        event.preventDefault();
        this.notifyBlockedProduct(product);
        return;
      }
      event.preventDefault();
      this.addHighlightedOnNextResults = false;
      this.addProductToCart(product);
      return;
    }
    if (key.length !== 1 || event.repeat || this.isTypingTarget(target)) {
      return;
    }
    event.preventDefault();
    this.catalogSearchRef?.nativeElement?.focus();
    this.onSearchInput(`${this.searchTerm()}${key}`);
  }

  /** Ctrl + letra, sin Alt, Shift ni la tecla de Windows. Esas letras no las usa el navegador. */
  private isPlainCtrl(event: KeyboardEvent, code: string): boolean {
    return event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.code === code;
  }

  private catalogKeysAllowed(target: HTMLElement | null): boolean {
    if (!target) {
      return true;
    }
    if (target.classList.contains('pos-search__input')) {
      return true;
    }
    if (target.closest('.pos-product-row, .pos-card')) {
      return true;
    }
    if (this.isTypingTarget(target)) {
      return false;
    }
    const tag = target.tagName;
    return tag !== 'BUTTON' && tag !== 'A';
  }

  private activeCatalogProduct(): any | null {
    const index = this.markedCatalogIndex();
    if (index < 0) {
      return null;
    }
    return this.filteredProducts()[index] ?? null;
  }

  private moveCatalogSelection(delta: number): void {
    const rows = this.filteredProducts();
    const current = this.markedCatalogIndex();
    if (!rows.length || current < 0) {
      return;
    }
    const next = Math.min(rows.length - 1, Math.max(0, current + delta));
    if (next === current) {
      return;
    }
    this.catalogActiveIndex.set(next);
    this.scrollCatalogActiveIntoView();
    const input = this.catalogSearchRef?.nativeElement;
    if (input && document.activeElement !== input) {
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    }
  }

  private scrollCatalogActiveIntoView(): void {
    const index = this.markedCatalogIndex();
    if (index < 0) {
      return;
    }
    queueMicrotask(() => {
      const row = this.catalogListRef?.nativeElement?.querySelector<HTMLElement>(
        `[data-catalog-index="${index}"]`,
      );
      row?.scrollIntoView({ block: 'nearest' });
    });
  }

  onCatalogRow(index: number, product: any): void {
    if (this.searchTerm().trim()) {
      this.catalogActiveIndex.set(index);
    }
    if (!this.canAddToCart(product)) {
      this.notifyBlockedProduct(product);
      return;
    }
    this.addProductToCart(product);
  }

  /** Dice por qué no se agregó (en touch no hay tooltip). */
  private notifyBlockedProduct(product: any): void {
    const reason = this.getDisabledTooltip(product);
    if (reason) this.notifyInfo(reason);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    if (!el) {
      return false;
    }
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  openCajaQueue(): void {
    this.shortcutsOpen.set(false);
    this.cajaQueueOpen.set(true);
    this.loadCajaQueue();
  }

  loadCajaQueue(): void {
    if (this.isCobranzaTerminal()) {
      return;
    }
    if (this.cajaQueue().length === 0) {
      this.loadingCajaQueue.set(true);
    }
    this.posService.getSalesAwaitingCaja().subscribe({
      next: ({ sales_in_caja }) => {
        const rows = sales_in_caja ?? [];
        this.cajaQueue.set(rows);
        if (!rows.some((row) => row.id === this.cajaExpandedId())) {
          this.cajaExpandedId.set(null);
        }
        this.loadingCajaQueue.set(false);
      },
      error: (error) => {
        this.loadingCajaQueue.set(false);
        if (this.posState.isDirectSale() || this.isSilentLoadError(error)) return;
        this.notifyError(
          mapPosApiErrorMessage(error?.error?.message) || 'No se pudieron cargar las ventas en caja',
        );
      },
    });
  }

  openCajaCard(id: string): void {
    this.cajaExpandedId.set(id);
  }

  closeCajaCard(): void {
    this.cajaExpandedId.set(null);
  }

  expandedCajaTicket(): PosCajaQueueTicket | null {
    const id = this.cajaExpandedId();
    if (!id) {
      return null;
    }
    return this.cajaQueue().find((row) => row.id === id) ?? null;
  }

  cajaTicketName(ticket: PosCajaQueueTicket): string {
    const customer = ticket.customer;
    if (!customer || customer.is_walk_in) {
      return ticket.walk_in_name?.trim() || 'Público en General';
    }
    return (
      customer.display_name ||
      [customer.name, customer.lastname].filter(Boolean).join(' ').trim() ||
      customer.company_name ||
      'Cliente'
    );
  }

  cajaLineCount(ticket: PosCajaQueueTicket): number {
    return ticket.lines?.length ?? 0;
  }

  cajaPieceCount(ticket: PosCajaQueueTicket): number {
    return (ticket.lines ?? []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  }

  cajaProductLabel(ticket: PosCajaQueueTicket): string {
    const lines = this.cajaLineCount(ticket);
    const pieces = this.cajaPieceCount(ticket);
    if (!lines) {
      return 'Sin productos';
    }
    const lineLabel = lines === 1 ? '1 producto' : `${lines} productos`;
    if (pieces > 0 && pieces !== lines) {
      return `${lineLabel} · ${this.formatStock(pieces)} pzas`;
    }
    return lineLabel;
  }

  cajaSellerName(ticket: PosCajaQueueTicket): string {
    const seller = ticket.seller_user;
    return [seller?.first_name, seller?.last_name].filter(Boolean).join(' ').trim();
  }

  cajaWhen(ticket: PosCajaQueueTicket): string {
    const when = formatBusinessDateTime(ticket.created_at);
    if (!when) {
      return '';
    }
    return `${when.date}, ${when.time}`;
  }

  cajaMoney(amount: number | string | null | undefined, ticket: PosCajaQueueTicket): string {
    return formatUnitCurrency(amount, ticket.currency === 'USD' ? 'USD' : 'MXN');
  }

  cajaHasAmount(value: number | string | null | undefined): boolean {
    return Math.abs(Number(value) || 0) > 0.009;
  }

  recallCajaTicket(ticket: PosCajaQueueTicket): void {
    if (!ticket?.id || this.recallingId()) {
      return;
    }
    const folio = ticket.folio || ticket.id;
    this.askPosConfirm({
      title: 'Regresar a ventas',
      message: `¿Regresar ${folio} a ventas? Sale de POS Caja.`,
      note: ticket.caja_open
        ? 'Caja la tiene abierta. Se le va a quitar y verá que Ventas la regresó.'
        : undefined,
      cancelLabel: 'Cancelar',
      acceptLabel: 'Regresar a ventas',
    }).subscribe((confirmed) => {
      if (!confirmed || !ticket.id || this.recallingId()) {
        return;
      }
      this.runCajaRecall(ticket);
    });
  }

  private runCajaRecall(ticket: PosCajaQueueTicket): void {
    const folio = ticket.folio || ticket.id;
    this.recallingId.set(ticket.id);
    const sellerId = this.posState.seller()?.id;
    const request$ = ticket.kind === 'advance'
      ? this.posService.recallQuotationFromCaja(ticket.id, sellerId)
      : this.posService.recallSaleFromCaja(ticket.id, sellerId);
    request$.subscribe({
      next: (response) => {
        this.recallingId.set(null);
        this.cajaQueueOpen.set(false);
        const note = response?.caja_was_open
          ? `${folio} volvió a ventas. Caja la tenía abierta y se le quitó.`
          : `${folio} volvió a ventas.`;
        this.notifySuccess(note, 5000);
        this.posService.getSalesInProgress().subscribe({
          next: ({ sales_in_progress }) => {
            this.salesInProgress.set(sales_in_progress ?? []);
            const loaded = (sales_in_progress ?? []).find((item) => item.id === ticket.id);
            if (loaded) {
              this.openReturnedTicket(loaded);
            }
          },
        });
        this.loadCajaQueue();
      },
      error: (error) => {
        this.recallingId.set(null);
        this.notifyError(mapPosApiErrorMessage(error?.error?.message) || 'No se pudo regresar el folio', 5000);
        this.loadCajaQueue();
      },
    });
  }

  private persistEditingCustomer(): void {
    const id = this.editingSaleId();
    if (!id) {
      return;
    }
    const customerId = this.selectedOrderCustomerId();
    if (this.editingTicketKind() === 'advance') {
      if (customerId == null || customerId === '') {
        this.notifyError('El anticipo necesita un cliente del catálogo');
        return;
      }
      this.posService.updateQuotationCustomer(id, { customer_id: customerId }).subscribe({
        error: (error) => {
          this.notifyError(mapPosApiErrorMessage(error?.error?.message) || 'No se pudo cambiar el cliente');
        },
      });
      return;
    }
    this.posService.updateSaleCustomer(id, {
      customer_id: customerId ?? null,
      walk_in_name: this.walkInName(),
      walk_in_rfc: this.walkInRfc(),
    }).subscribe({
      error: (error) => {
        this.notifyError(mapPosApiErrorMessage(error?.error?.message) || 'No se pudo cambiar el cliente');
      },
    });
  }

  changeBranch(): void {
    this.slotsReady.set(false);
    this.persistActiveSlotNow();
    this.posBranchSession.pickBranch({ required: false }).subscribe({
      next: (branchId) => {
        if (!branchId) {
          this.slotsReady.set(true);
          return;
        }
        this.posService.clearCart();
        this.resetCustomerSelection();
        this.clearEditingTicket();
        resetPosWarehouseForBranch(branchId);
        this.catalogWarehouseId.set('');
        this.syncBrowseBranches(branchId);
        const fiscal = this.authService.getFiscalConfigurationId();
        if (fiscal) {
          this.posState.fiscalConfigurationId.set(fiscal);
        }
        this.posState.setDailyShift(null);
        this.refreshDailyShift(() => this.notifyBranchSwitchResult(), branchId);
        this.loadCartSlots();
        this.loadProducts(this.searchTerm());
        this.loadSalesInProgress();
      },
      error: (error) => {
        this.slotsReady.set(true);
        this.notifyError(
          mapPosApiErrorMessage(resolveHttpErrorMessage(error, 'No se pudo cambiar la sucursal')),
          5000
        );
      },
    });
  }

  loadData(): void {
    this.refreshDailyShift();
    this.loadSalesInProgress();
  }

  refreshFromHeader(): void {
    if (this.loadingTickets() || this.loading() || this.posState.checkingShift()) {
      return;
    }
    this.loadData();
    this.refreshFreight();
    if (this.posState.seller()) {
      this.loadProducts(this.searchTerm());
    }
  }

  loadSalesInProgress(): void {
    if (this.isCobranzaTerminal()) {
      return;
    }
    this.loadCajaQueue();
    this.loadingTickets.set(true);
    this.posService.getSalesInProgress().subscribe({
      next: ({ sales_in_progress }) => {
        this.salesInProgress.set(sales_in_progress ?? []);
        this.loadingTickets.set(false);
        this.afterTicketsLoaded();
      },
      error: (error) => {
        this.loadingTickets.set(false);
        if (this.isSilentLoadError(error)) return;
        this.notifyError(
          mapPosApiErrorMessage(error?.error?.message) || 'No se pudieron cargar los tickets en ventas',
          5000,
        );
      },
    });
  }

  private afterTicketsLoaded(): void {
    this.tryResumeReturnedTicket();
  }

  private tryResumeReturnedTicket(): boolean {
    const resumeId = this.pendingResumeTicketId;
    if (!resumeId || !this.canSell()) {
      return false;
    }
    const ticket = this.salesInProgress().find((item) => item.id === resumeId);
    if (!ticket) {
      this.pendingResumeTicketId = null;
      this.notifyInfo('Ese folio ya no está en ventas. Búscalo en Folios.');
      return false;
    }
    this.pendingResumeTicketId = null;
    this.openReturnedTicket(ticket);
    void this.router.navigate([], {
      queryParams: { ticket: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    return true;
  }

  /** Abre un folio regresado por caja (anticipo sin cobrar) para corregirlo y reenviarlo. */
  private openReturnedTicketById(id: string, folio: string): void {
    this.posService.getSalesInProgress().subscribe({
      next: ({ sales_in_progress }) => {
        this.salesInProgress.set(sales_in_progress ?? []);
        const ticket = (sales_in_progress ?? []).find((item) => item.id === id);
        if (!ticket) {
          this.notifyError(`${folio} no está en ventas. Si sigue en caja, pídele a caja que lo regrese.`, 5000);
          return;
        }
        this.openReturnedTicket(ticket);
      },
      error: (error) => this.notifyError(resolveHttpErrorMessage(error, 'No se pudo abrir el folio')),
    });
  }

  openReturnedTicket(ticket: PosSaleInProgress): void {
    if (!ticket?.id) {
      return;
    }
    if (this.editingSaleId() && this.editingSaleId() !== ticket.id) {
      this.notifyInfo('Termina el ticket que tienes abierto.');
      return;
    }
    this.ticketSlotAsk.set(ticket);
  }

  confirmTicketSlot(slot: PosCartSlotId): void {
    const ticket = this.ticketSlotAsk();
    if (!ticket) return;
    const kept = this.captureSelectedCustomer();
    this.ticketSlotAsk.set(null);
    if (slot !== this.activeCartSlot()) {
      this.switchCartSlot(slot);
    }
    this.applyReturnedTicket(ticket);
    this.restoreCustomerIfMissing(kept);
  }

  advanceGap(): number {
    if (!this.editingAdvanceCollected()) return 0;
    const paid = Number(this.editingAdvanceAmount() ?? 0);
    const sale = Number(this.posService.cart().grand_total || 0);
    return Math.round((paid - sale) * 100) / 100;
  }

  openAdvancePdf(): void {
    const quotationId = this.editingQuotationId();
    if (!quotationId || this.pdfBusy()) return;
    const known = this.editingAdvanceInvoiceId();
    if (known) {
      this.fetchAdvancePdf(quotationId, known);
      return;
    }
    this.pdfBusy.set('advance');
    this.quotations.getDetail(quotationId).subscribe({
      next: (detail) => {
        const invoiceId = detail.header?.advance_invoice?.id ?? null;
        if (!invoiceId) {
          this.pdfBusy.set('');
          this.notifyError('Esa cotización no tiene PDF de anticipo');
          return;
        }
        this.editingAdvanceInvoiceId.set(invoiceId);
        this.fetchAdvancePdf(quotationId, invoiceId);
      },
      error: (error: unknown) => {
        this.pdfBusy.set('');
        this.notifyError(resolveHttpErrorMessage(error, 'No se pudo abrir el PDF del anticipo'));
      },
    });
  }

  openQuotationPdf(): void {
    const quotationId = this.editingQuotationId();
    if (!quotationId || this.pdfBusy()) return;
    this.pdfBusy.set('quote');
    this.quotations.getDetail(quotationId).subscribe({
      next: (detail) => {
        this.pdfBusy.set('');
        this.openDocumentPath(
          detail.documents?.find((doc) => doc.document_type_name === 'DOCUMENTO_ORIGINAL')?.path,
          'El PDF de la cotización aún se está generando.',
          'Cotización',
        );
      },
      error: (error: unknown) => {
        this.pdfBusy.set('');
        this.notifyError(resolveHttpErrorMessage(error, 'No se pudo abrir la cotización'));
      },
    });
  }

  openSalePdf(): void {
    const orderId = this.editingTicketKind() === 'sale' ? this.editingSaleId() : null;
    if (!orderId || this.pdfBusy()) return;
    this.pdfBusy.set('sale');
    this.salesOrders.getOrderDetailById(orderId).subscribe({
      next: (detail) => {
        this.pdfBusy.set('');
        this.openDocumentPath(
          detail.documents?.find((doc) => doc.document_type_name === 'DOCUMENTO_ORIGINAL')?.path,
          'El PDF de la orden aún se está generando.',
          'Orden',
        );
      },
      error: (error: unknown) => {
        this.pdfBusy.set('');
        this.notifyError(resolveHttpErrorMessage(error, 'No se pudo abrir la orden'));
      },
    });
  }

  private fetchAdvancePdf(quotationId: string, invoiceId: string): void {
    this.pdfBusy.set('advance');
    this.quotations.getAdvancePdf(quotationId, invoiceId).subscribe({
      next: (response) => {
        this.pdfBusy.set('');
        this.openDocumentPath(response.signedUrl, 'No se recibió el PDF del anticipo', 'Anticipo');
      },
      error: (error: unknown) => {
        this.pdfBusy.set('');
        this.notifyError(resolveHttpErrorMessage(error, 'No se pudo abrir el PDF del anticipo'));
      },
    });
  }

  private openDocumentPath(path: string | null | undefined, missing: string, title = 'PDF'): void {
    const url = String(path ?? '').trim();
    if (!url) {
      this.notifyError(missing);
      return;
    }
    openInvoicePdfViewer(this.dialog, url, title);
  }

  private applyReturnedTicket(ticket: PosSaleInProgress): void {
    const collected = !!ticket.advance_collected;
    const lines = (ticket.line_items ?? [])
      .filter((line) => !collected || !isAdvanceConceptSku(line.product_sku))
      .map((line) => this.posService.recalculateItem(mapInProgressLineToCartItem(line)));
    this.posService.replaceCart(lines, ticket.global_discount ?? null);
    this.editingSaleId.set(ticket.id);
    this.editingFolio.set(ticket.folio || ticket.id);
    this.editingTicketKind.set(ticket.kind === 'advance' ? 'advance' : 'sale');
    this.editingAdvanceAmount.set(
      collected || ticket.kind === 'advance' ? Number(ticket.amount_pending ?? 0) || null : null,
    );
    this.editingQuotationId.set(collected ? ticket.quotation_id || ticket.id : null);
    this.editingQuotationFolio.set(collected ? ticket.quotation_folio || ticket.folio || null : null);
    this.editingAdvanceInvoiceId.set(null);
    this.editingAdvanceUsoCfdi.set(ticket.advance_uso_cfdi ?? null);
    this.editingAdvanceMetodoPago.set(ticket.advance_metodo_pago ?? null);
    this.editingAdvanceCollected.set(collected);
    this.editingAdvanceEnvironment.set(
      ticket.advance_stamp_environment === 'demo' || ticket.advance_stamp_environment === 'production'
        ? ticket.advance_stamp_environment
        : null,
    );
    this.editingForShipping.set(
      ticket.for_shipping === true || ticket.for_shipping === 1 || ticket.for_shipping === '1',
    );
    this.editingNotes.set(ticket.kind === 'advance' ? '' : posSaleObservation(ticket.notes));
    const folio = ticket.folio || ticket.id;
    const paid = Number(ticket.amount_pending ?? 0);
    this.notifySuccess(
      collected
        ? `${folio} cargado. Anticipo cobrado ${this.formatCurrency(paid)}. Agrega los productos y registra la venta.`
        : ticket.kind === 'advance'
          ? `${folio} cargado. Corrige el anticipo y pulsa Enviar a caja.`
          : `${folio} cargado. Edita y pulsa Enviar a caja.`,
      4500,
    );

    const customer = ticket.customer;
    const customerId = customer?.id ?? ticket.customer_id;
    if (customerId == null || this.isCounterCustomer(customer)) {
      this.clearSelectedCustomer();
      this.walkInName.set(ticket.walk_in_name ?? '');
      this.walkInRfc.set(ticket.walk_in_rfc ?? '');
      this.walkInTicketOpen.set(false);
    } else {
      this.walkInName.set('');
      this.walkInRfc.set('');
      this.walkInTicketOpen.set(false);
      const nameParts = [customer?.name, customer?.lastname]
        .filter(Boolean)
        .join(' ')
        .trim();
      const company = String(customer?.company_name ?? '').trim();
      this.selectedCustomerId.set(String(customerId));
      this.selectedOrderCustomerId.set(ticket.customer_id ?? customerId);
      this.selectedCustomerName.set(
        company
          ? !nameParts || nameParts.toLowerCase() === company.toLowerCase()
            ? company
            : `${nameParts} · ${company}`
          : nameParts || 'Cliente'
      );
      this.resolveCustomerFiscal(String(customerId), true).subscribe();
    }

    for (const item of this.posService.cart().items) {
      if (item.is_freight) continue;
      this.hydrateCartItemPricing(item.product_id, item.product_uom_id);
    }
  }

  private clearEditingTicket(): void {
    this.forgetEditingSnapshot();
    this.editingSaleId.set(null);
    this.editingFolio.set(null);
    this.editingTicketKind.set('sale');
    this.editingAdvanceAmount.set(null);
    this.editingAdvanceUsoCfdi.set(null);
    this.editingAdvanceMetodoPago.set(null);
    this.editingAdvanceCollected.set(false);
    this.editingAdvanceEnvironment.set(null);
    this.editingQuotationId.set(null);
    this.editingQuotationFolio.set(null);
    this.editingAdvanceInvoiceId.set(null);
    this.pdfBusy.set('');
    this.editingForShipping.set(false);
    this.editingNotes.set('');
  }

  cartSlotBadges(): Array<{ id: PosCartSlotId; count: number; active: boolean }> {
    const snap = this.cartSlots.snapshot();
    const active = this.activeCartSlot();
    const liveCount =
      this.slotsReady() && !this.editingSaleId() ? this.posService.cart().items.length : null;
    return ([1, 2, 3] as const).map((id) => ({
      id,
      active: id === active,
      count: id === active && liveCount != null ? liveCount : snap.slots[id].lines.length,
    }));
  }

  switchCartSlot(slot: PosCartSlotId): void {
    if (this.editingSaleId() || slot === this.activeCartSlot()) {
      return;
    }
    // El reprecio del carrito que dejas no puede caer en el que abres.
    this.cancelSlotReprice();
    this.slotsReady.set(false);
    this.persistActiveSlotNow();
    this.activeCartSlot.set(slot);
    const key = this.slotScopeKey();
    if (key) {
      this.cartSlots.setActive(key, slot);
    }
    const state = this.cartSlots.snapshot().slots[slot];
    this.applySlotContents(state);
    this.slotsReady.set(true);
  }

  openCortes(): void {
    this.dialog.open(PosCortesDialogComponent, {
      width: '520px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      panelClass: 'pos-dialog-panel',
      autoFocus: false,
    });
  }

  openFolios(): void {
    if (this.editingSaleId()) {
      this.notifyInfo('Termina o suelta el ticket de caja antes de usar otro carrito.');
      return;
    }
    const branchId = this.authService.getBillingBranchId();
    const fiscalId = this.posState.fiscalConfigurationId() || this.authService.getFiscalConfigurationId();
    if (!branchId || !fiscalId) {
      this.notifyError('Falta la sucursal o la razón social de la sesión.');
      return;
    }
    this.dialog
      .open(PosFoliosDialogComponent, {
        width: '760px',
        maxWidth: '96vw',
        maxHeight: '90vh',
        panelClass: 'pos-dialog-panel',
        autoFocus: 'first-tabbable',
        data: {
          mode: 'ventas',
          branchId,
          branchLabel: this.branchLabel(),
          fiscalConfigurationId: fiscalId,
          hasOpenShift: true,
          slots: this.cartSlotBadges(),
        },
      })
      .afterClosed()
      .subscribe((pick: PosFolioCartPick | undefined) => {
        if (pick) {
          this.placeFolioInSlot(pick);
        }
      });
  }

  private loadCartSlots(): void {
    const key = this.slotScopeKey();
    if (!key) {
      return;
    }
    this.cancelSlotReprice();
    this.slotsReady.set(false);
    const snap = this.cartSlots.bind(key);
    this.activeCartSlot.set(snap.active);
    this.applySlotContents(snap.slots[snap.active]);
    this.restoreEditingSnapshot(key);
    this.slotsReady.set(true);
  }

  // ── Folio abierto guardado aparte ──────────────────────────────────────────
  private editingStorageKey(scope = this.slotScopeKey()): string {
    return scope ? `${EDITING_TICKET_STORAGE}:${scope}` : '';
  }

  private writeEditingSnapshot(snapshot: PosEditingTicketSnapshot): void {
    const key = this.editingStorageKey();
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(snapshot));
    } catch {
      /* cuota o modo privado: el folio sigue en pantalla, solo no se guarda */
    }
  }

  private forgetEditingSnapshot(): void {
    const key = this.editingStorageKey();
    if (!key) return;
    try {
      localStorage.removeItem(key);
    } catch {
      /* sin almacenamiento */
    }
  }

  /** Vuelve a abrir el folio que quedó en el carrito (mismas líneas y precios del documento). */
  private restoreEditingSnapshot(scope: string): void {
    const key = this.editingStorageKey(scope);
    let snapshot: PosEditingTicketSnapshot | null = null;
    try {
      const raw = key ? localStorage.getItem(key) : null;
      snapshot = raw ? (JSON.parse(raw) as PosEditingTicketSnapshot) : null;
    } catch {
      snapshot = null;
    }
    const maxAgeMs = 3 * 24 * 60 * 60 * 1000;
    if (!snapshot?.saleId || !Array.isArray(snapshot.items) || Date.now() - Number(snapshot.savedAt || 0) > maxAgeMs) {
      if (snapshot) this.forgetEditingSnapshot();
      return;
    }
    this.cancelSlotReprice();
    this.editingSaleId.set(snapshot.saleId);
    this.editingFolio.set(snapshot.folio ?? null);
    this.editingTicketKind.set(snapshot.kind === 'advance' ? 'advance' : 'sale');
    this.editingAdvanceAmount.set(snapshot.advanceAmount ?? null);
    this.editingAdvanceUsoCfdi.set(snapshot.advanceUsoCfdi ?? null);
    this.editingAdvanceMetodoPago.set(snapshot.advanceMetodoPago ?? null);
    this.editingAdvanceCollected.set(Boolean(snapshot.advanceCollected));
    this.editingAdvanceEnvironment.set(snapshot.advanceEnvironment ?? null);
    this.editingQuotationId.set(snapshot.quotationId ?? null);
    this.editingQuotationFolio.set(snapshot.quotationFolio ?? null);
    this.editingAdvanceInvoiceId.set(snapshot.advanceInvoiceId ?? null);
    this.editingForShipping.set(Boolean(snapshot.forShipping));
    this.editingNotes.set(snapshot.notes ?? '');
    this.selectedCustomerId.set(snapshot.customerId ?? '');
    this.selectedOrderCustomerId.set(snapshot.orderCustomerId ?? null);
    this.selectedCustomerName.set(snapshot.customerName || 'Público en General');
    this.walkInName.set(snapshot.walkInName ?? '');
    this.walkInRfc.set(snapshot.walkInRfc ?? '');
    this.posService.replaceCart(snapshot.items, snapshot.globalDiscount ?? null);
    if (snapshot.customerId) {
      this.resolveCustomerFiscal(snapshot.customerId, true).subscribe();
    }
    this.notifyInfo(`Se recuperó el folio ${snapshot.folio || ''} que tenías abierto.`, 3500);
  }

  private placeFolioInSlot(pick: PosFolioCartPick): void {
    if (pick.returnedTicketId) {
      this.openReturnedTicketById(pick.returnedTicketId, pick.folio);
      return;
    }
    if (this.editingSaleId()) {
      this.notifyInfo('Termina o suelta el ticket de caja antes de usar otro carrito.');
      return;
    }
    this.cancelSlotReprice();
    this.slotsReady.set(false);
    const kept = this.captureSelectedCustomer();
    this.persistActiveSlotNow();
    this.activeCartSlot.set(pick.slot);
    const key = this.slotScopeKey();
    if (key) {
      this.cartSlots.setActive(key, pick.slot);
    }
    // Con anticipo se respeta el cliente del documento: no se hereda el del carrito anterior.
    const inherit = pick.advance ? null : kept;
    this.applySlotContents({
      customerId: pick.customerId ?? inherit?.customerId ?? null,
      customerName: pick.customerId ? pick.customerName : (inherit?.customerName || pick.customerName),
      walkInName: pick.customerId || inherit ? '' : pick.walkInName,
      walkInRfc: pick.customerId || inherit ? '' : pick.walkInRfc,
      globalDiscountId: null,
      lines: pick.lines,
    });
    if (!pick.customerId && inherit) {
      this.selectedOrderCustomerId.set(inherit.orderCustomerId);
    }
    if (pick.advance) {
      this.editingSaleId.set(pick.advance.documentId);
      this.editingFolio.set(pick.folio);
      this.editingTicketKind.set(pick.advance.kind);
      this.editingAdvanceAmount.set(pick.advance.paid);
      this.editingAdvanceCollected.set(true);
      this.editingAdvanceEnvironment.set(pick.advance.environment);
      this.editingQuotationId.set(pick.advance.quotationId);
      this.editingQuotationFolio.set(pick.advance.quotationFolio);
      this.editingAdvanceInvoiceId.set(pick.advance.invoiceId);
    } else {
      this.editingAdvanceInvoiceId.set(null);
    }
    this.slotsReady.set(true);
    this.landedSlot.set(pick.slot);
    if (this.landedTimer) clearTimeout(this.landedTimer);
    this.landedTimer = setTimeout(() => this.landedSlot.set(null), 900);
    this.notifyInfo(
      pick.advance
        ? `${pick.advance.quotationFolio} en C${pick.slot}. Anticipo ${this.formatCurrency(pick.advance.paid)}.`
        : `${pick.folio} en C${pick.slot}. Se cobra el precio vigente.`,
      3500,
    );
  }

  private restoreParkedSlot(): void {
    this.cancelSlotReprice();
    this.slotsReady.set(false);
    this.clearEditingTicket();
    this.resetCustomerSelection();
    const snap = this.cartSlots.snapshot();
    this.activeCartSlot.set(snap.active);
    this.applySlotContents(snap.slots[snap.active]);
    this.slotsReady.set(true);
  }

  private applySlotContents(state: PosCartSlotState): void {
    this.resetCustomerSelection();
    if (state.customerId) {
      this.selectedCustomerId.set(state.customerId);
      this.selectedOrderCustomerId.set(state.customerId);
      this.selectedCustomerName.set(state.customerName || 'Cliente');
      this.resolveCustomerFiscal(state.customerId, true).subscribe();
    } else {
      this.walkInName.set(state.walkInName || '');
      this.walkInRfc.set(state.walkInRfc || '');
    }
    const placeholders = state.lines.map((line) =>
      this.posService.recalculateItem(
        mapInProgressLineToCartItem({
          product_id: line.productId,
          product_name: line.productName,
          product_sku: line.productSku,
          product_uom_id: line.productUomId,
          uom_name: line.uomName,
          quantity: line.quantity,
          measure: line.measure ?? null,
          freight_list_id: line.freightListId ?? null,
          // El anticipo marca edición antes de que responda el catálogo. Sin este precio la línea se queda en 0.
          unit_price: Number(line.documentUnitPrice ?? 0),
          iva_percentage: line.documentUnitPrice != null ? this.saleIvaPercent() : 0,
          discount_percentage: line.priceDiscountPercentage,
          product_discount_id: line.priceDiscountPercentage ? null : line.productDiscountId,
        }),
      ),
    );
    this.pendingGlobalDiscountId = state.globalDiscountId;
    this.posService.replaceCart(placeholders, null);
    this.tryApplyPendingGlobalDiscount();
    this.repriceSlotLines(state.lines);
  }

  private cancelSlotReprice(): void {
    this.repriceToken += 1;
    this.repriceSub?.unsubscribe();
    this.repriceSub = null;
  }

  private repriceSlotLines(lines: PosCartSlotLine[]): void {
    this.cancelSlotReprice();
    if (!lines.length) {
      return;
    }
    const token = this.repriceToken;
    const slot = this.activeCartSlot();
    this.repriceSub = forkJoin(
      lines.map((line) =>
        this.posService
          .getPosInventorySummary({
            product_id: line.productId,
            // Ya está en el carrito: no se quita por no tener lotes en la sucursal.
            include_unstocked: true,
            warehouse_id: this.catalogWarehouseId() || undefined,
            billing_branch_id: this.authService.getBillingBranchId() || undefined,
            limit: 20,
          })
          .pipe(catchError(() => of(null))),
      ),
    ).subscribe((results) => {
      if (
        !acceptSlotReprice(
          { token, slot },
          { token: this.repriceToken, slot: this.activeCartSlot(), editing: Boolean(this.editingSaleId()) },
        )
      ) {
        return;
      }
      if (results.every((summary) => summary == null)) {
        return;
      }
      const notices: string[] = [];
      const items: POSCartItem[] = [];
      const currentItems = this.posService.cart().items;
      results.forEach((summary, index) => {
        const line = lines[index];
        if (summary == null) {
          const existing = currentItems[index];
          if (existing && existing.product_id === line.productId) {
            items.push(existing);
          }
          return;
        }
        const rows = (summary.data ?? []) as Array<Record<string, unknown>>;
        const row = rows.find((candidate) => {
          const productId = String(candidate['product_id'] || candidate['id'] || '');
          const uomId = String(candidate['product_uom_id'] || candidate['uom_id'] || '');
          return productId === line.productId && uomId === line.productUomId;
        });
        const label = line.productName || 'Un producto';
        if (!row) {
          notices.push(`${label} ya no está en el catálogo`);
          return;
        }
        const product = {
          ...row,
          id: row['product_id'] || row['id'],
          name: row['product_name'] || row['name'] || label,
          sku: row['product_sku'] || row['sku'] || line.productSku || '',
          product_uom_id: line.productUomId,
          uom_name: row['uom_name'] || line.uomName || 'Pieza',
          suggested_unit_price: Number(row['suggested_unit_price'] ?? row['cost'] ?? 0),
          total_available_quantity: Number(row['total_available_quantity'] ?? row['available_quantity'] ?? 0),
          applicable_discounts: Array.isArray(row['applicable_discounts']) ? row['applicable_discounts'] : [],
        };
        const discounts = product.applicable_discounts as PosApplicableDiscount[];
        const priceDiscount = Number(line.priceDiscountPercentage ?? 0);
        const discount =
          priceDiscount > 0 || !line.productDiscountId
            ? null
            : discounts.find((item) => item.id === line.productDiscountId) ?? null;
        if (line.productDiscountId && priceDiscount <= 0 && !discount) {
          notices.push(`${product.name}: el descuento ya no aplica`);
        }
        let item = this.buildCartItem(product, {
          quantity: line.quantity,
          measure: line.measure ?? null,
          product_discount_id: discount?.id ?? null,
          selected_discount: discount,
        });
        const options = Array.isArray(item.pricing_options) ? item.pricing_options : [];
        const wanted = line.priceListId || '';
        const match = wanted
          ? options.find((option) => String(option.price_list_id) === wanted)
          : undefined;
        const chosen = match ?? options[0];
        if (wanted && !match && chosen) {
          notices.push(`${product.name}: la lista anterior ya no aplica`);
        }
        const catalogPrice = Number(chosen?.price ?? product.suggested_unit_price ?? 0);
        const quotedPrice = line.documentUnitPrice;
        const unitPrice =
          Number.isFinite(catalogPrice) && catalogPrice > 0 ? catalogPrice : Number(quotedPrice ?? 0);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
          notices.push(`${product.name} no tiene precio vigente`);
          const existing = currentItems[index];
          if (existing && existing.product_id === line.productId && existing.unit_price > 0) {
            items.push(existing);
          }
          return;
        }
        const documentPrice = line.documentUnitPrice;
        if (documentPrice != null && Math.abs(documentPrice - unitPrice) > 0.009) {
          notices.push(`${product.name}: el precio cambió`);
        }
        item = this.posService.recalculateItem({
          ...item,
          freight_list_id: line.freightListId ?? null,
          unit_price: unitPrice,
          iva_percentage: this.saleIvaPercent(),
          ieps_percentage: 0,
          selected_price_list_id: chosen ? String(chosen.price_list_id) : '',
          price_discount_percentage: priceDiscount > 0 ? priceDiscount : 0,
          product_discount_id: priceDiscount > 0 ? null : discount?.id ?? null,
          selected_discount: priceDiscount > 0 ? null : discount,
          without_inventory: product.total_available_quantity <= 0 && !this.noInventory,
        });
        items.push(item);
      });
      const globalId = this.pendingGlobalDiscountId ?? this.posService.cart().global_discount_id;
      this.slotsReady.set(false);
      this.posService.replaceCart(items);
      this.pendingGlobalDiscountId = globalId;
      this.tryApplyPendingGlobalDiscount(notices);
      this.slotsReady.set(true);
      if (notices.length) {
        this.notifyInfo(notices.slice(0, 3).join('. '), 5000);
      }
    });
  }

  private tryApplyPendingGlobalDiscount(notices?: string[]): void {
    const id = this.pendingGlobalDiscountId;
    if (!id) {
      return;
    }
    if (this.loadingGlobalDiscounts()) {
      return;
    }
    const discount = this.applicableGlobalDiscounts().find((item) => item.id === id) ?? null;
    this.pendingGlobalDiscountId = null;
    if (!discount) {
      if (this.canUseGlobalDiscounts()) {
        if (notices) {
          notices.push('El descuento de la orden ya no aplica');
        } else {
          this.notifyInfo('El descuento de la orden ya no aplica');
        }
      }
      return;
    }
    this.posService.setGlobalDiscount(discount);
  }

  private persistActiveSlotNow(): void {
    if (this.editingSaleId()) {
      return;
    }
    const key = this.slotScopeKey();
    if (!key) {
      return;
    }
    const cart = this.posService.cart();
    const customerId = this.selectedCustomerId();
    const orderCustomerId = this.selectedOrderCustomerId();
    this.cartSlots.writeSlot(key, this.activeCartSlot(), {
      customerId: customerId || (orderCustomerId != null ? String(orderCustomerId) : null),
      customerName: this.selectedCustomerName(),
      walkInName: this.walkInName(),
      walkInRfc: this.walkInRfc(),
      globalDiscountId: cart.global_discount_id,
      lines: cart.items.filter((item) => !item.is_freight).map((item) => this.lineIdentity(item)),
    });
  }

  private lineIdentity(item: POSCartItem): PosCartSlotLine {
    return {
      productId: item.product_id,
      productUomId: item.product_uom_id,
      quantity: item.quantity,
      measure: item.measure ?? null,
      freightListId: item.freight_list_id ?? null,
      priceListId: item.selected_price_list_id || null,
      productDiscountId: item.product_discount_id ?? null,
      priceDiscountPercentage: item.price_discount_percentage || 0,
      productName: item.product_name,
      productSku: item.product_sku,
      uomName: item.uom_name,
    };
  }

  private slotScopeKey(): string {
    const userId = this.authService.user_info?.sub || '';
    const branchId = this.authService.getBillingBranchId() || '';
    const fiscalId = this.posState.fiscalConfigurationId() || this.authService.getFiscalConfigurationId() || '';
    if (!userId || !branchId || !fiscalId) {
      return '';
    }
    return `${userId}:${branchId}:${fiscalId}`;
  }

  private applyInventorySummaryMeta(summary: PosInventorySummaryResponse): void {
    const enriched = enrichPosInventorySummary(summary);
    this.lastInventorySummary.set(enriched);

    const warehouseId = firstPosSummaryWarehouseId(enriched);
    persistPosWarehouseId(warehouseId);

    const loginBranch = this.authService.getBillingBranchId();
    if (loginBranch) {
      localStorage.setItem('pos_billing_branch_id', loginBranch);
    } else if (enriched.billing_branch_id) {
      localStorage.setItem('pos_billing_branch_id', enriched.billing_branch_id);
    }

    const fiscalId =
      this.authService.getFiscalConfigurationId() ||
      enriched.fiscal_configuration_id ||
      this.posState.fiscalConfigurationId();
    if (fiscalId) {
      this.posState.fiscalConfigurationId.set(fiscalId);
    }
  }

  private resolvePosSaleContext(): { warehouseId: string; fiscalConfigurationId: string } | null {
    const summary = this.lastInventorySummary();
    const warehouseId = firstPosSummaryWarehouseId(summary);
    const fiscalConfigurationId = (
      this.authService.getFiscalConfigurationId() ||
      summary?.fiscal_configuration_id ||
      this.posState.fiscalConfigurationId() ||
      ''
    ).trim();

    if (!warehouseId) {
      this.notifyError(
        'El catálogo POS no incluye almacén de tu sucursal. Recarga el catálogo e intenta de nuevo.',
        6000
      );
      return null;
    }
    if (!fiscalConfigurationId) {
      this.notifyError(
        'No hay configuración fiscal en la sesión. Vuelve a iniciar sesión.',
        6000
      );
      return null;
    }

    persistPosWarehouseId(warehouseId);
    this.posState.fiscalConfigurationId.set(fiscalConfigurationId);
    return { warehouseId, fiscalConfigurationId };
  }

  private rememberBranchContext(branch: unknown): void {
    if (!branch || typeof branch !== 'object') {
      return;
    }
    if (!this.authService.getBillingBranchId()) {
      const id = (branch as { id?: string }).id;
      if (id) {
        localStorage.setItem('pos_billing_branch_id', String(id).trim());
      }
    }
    if (!this.authService.getFiscalConfigurationId()) {
      const fiscalId = resolveFiscalConfigurationIdFromBranch(branch);
      if (fiscalId) {
        this.posState.fiscalConfigurationId.set(String(fiscalId));
      }
    }
  }

  refreshDailyShift(onDone?: () => void, billingBranchId?: string | null): void {
    const branchId = billingBranchId ?? this.authService.getBillingBranchId();
    this.posState.checkingShift.set(true);
    this.posService.getCurrentDailyShift(branchId).subscribe({
      next: (response) => {
        const forActiveBranch = this.posState.applyCurrentDailyShift(response, branchId);
        this.posState.checkingShift.set(false);
        onDone?.();
        if (forActiveBranch) {
          this.ensureFiscalFromShift(forActiveBranch);
        }
        if (this.posState.seller()) {
          this.loadProducts(this.searchTerm());
        }
        this.maybePromptUnclosedShift();
      },
      error: (error) => {
        this.posState.checkingShift.set(false);
        if (!this.posState.hasOpenShiftRecord()) {
          this.posState.setDailyShift(null);
        }
        if (this.posState.seller()) {
          this.loadProducts(this.searchTerm());
        }
        this.maybePromptUnclosedShift();
        onDone?.();
        // Venta directa no usa cortes: un fallo al revisar el corte no se avisa.
        if (error?.status !== 404 && !this.posState.isDirectSale() && !this.isSilentLoadError(error)) {
          this.notifyError(mapPosApiErrorMessage(error.error?.message), 5000);
        }
      },
    });
  }

  private notifyBranchSwitchResult(): void {
    const name = this.posBranchSession.label();
    if (this.posState.requiresPreviousClose()) {
      this.notifyInfo(
        `${name}: hay un corte de otro día. Caja debe cerrarlo. Las ventas quedan en cola.`,
        6500
      );
      return;
    }
    if (this.posState.shiftOpen()) {
      this.notifySuccess(`${name}: corte abierto. Las ventas van a caja.`, 4000);
      return;
    }
    this.notifyInfo(
      `${name}: sin corte. Las ventas quedan en cola hasta que cobranza abra el día.`,
      5500
    );
  }

  private ensureFiscalFromShift(shift: NonNullable<ReturnType<typeof this.posState.dailyShift>>): void {
    if (this.posState.fiscalConfigurationId()) {
      return;
    }
    const fiscalId = resolveFiscalConfigurationIdFromBranch(shift.billing_branch);
    if (fiscalId) {
      this.posState.fiscalConfigurationId.set(String(fiscalId));
    }
  }

  /**
   * Cargas de fondo que se cortan sin respuesta (status 0: la página se recarga al volver de
   * imprimir con PassPRNT, o se fue la red un momento) no se avisan: mostraban «Ocurrió un error en el POS».
   */
  private isSilentLoadError(error: { status?: number } | null | undefined): boolean {
    return !error?.status;
  }

  private maybePromptUnclosedShift(): void {
    // Venta directa: no hay cortes que cerrar; nunca se avisa.
    const alert = this.posState.isDirectSale() ? null : this.posState.unclosedShiftAlert();
    if (!alert) {
      this.maybePromptSellerCode();
      return;
    }
    if (this.acknowledgedUnclosedIds.has(alert.daily_shift_id) || this.unclosedDialogOpen) {
      this.maybePromptSellerCode();
      return;
    }

    this.unclosedDialogOpen = true;
    this.dialog
      .open(UnclosedDailyShiftDialogComponent, {
        width: '440px',
        maxWidth: '95vw',
        disableClose: true,
        panelClass: 'pos-dialog-panel',
        data: { mode: 'ventas', alert },
      })
      .afterClosed()
      .subscribe(() => {
        this.unclosedDialogOpen = false;
        this.acknowledgedUnclosedIds.add(alert.daily_shift_id);
        this.maybePromptSellerCode();
      });
  }

  private maybePromptSellerCode(): void {
    if (this.unclosedDialogOpen) {
      return;
    }
    if (this.authService.isPosCobranzaTerminal()) {
      return;
    }
    if (!this.posState.needsSellerCode()) {
      return;
    }
    this.focusSellerCodePanel();
  }

  /** La tarjeta de código ya se ve cuando falta vendedor; solo se enfoca. */
  focusSellerCodePanel(): void {
    queueMicrotask(() => this.sellerCodePanel()?.focus());
  }

  submitSellerCode(code: number): void {
    if (this.sellerCodeLoading()) {
      return;
    }
    this.sellerCodeLoading.set(true);
    this.sellerCodeError.set(null);
    this.posService.validateSellerCode(code).subscribe({
      next: (response) => {
        this.sellerCodeLoading.set(false);
        if (response.daily_shift) {
          this.posState.setDailyShift(response.daily_shift);
        }
        this.rememberBranchContext(response.terminal_user?.billing_branch);
        this.rememberBranchContext(response.daily_shift?.billing_branch);
        this.previousSeller.set(null);
        this.posState.setSeller(response.seller);
        this.notifySuccess(`Vendedor: ${this.posState.sellerDisplayName()}`, 3000);
        this.loadApplicableGlobalDiscounts();
        this.loadProducts(this.searchTerm());
        this.loadSalesInProgress();
      },
      error: (error) => {
        this.sellerCodeLoading.set(false);
        this.sellerCodeError.set(mapPosApiErrorMessage(error.error?.message));
        this.focusSellerCodePanel();
      },
    });
  }

  changeSeller(): void {
    this.previousSeller.set(this.posState.seller());
    this.sellerCodeError.set(null);
    this.posState.clearSeller();
  }

  cancelSellerChange(): void {
    const previous = this.previousSeller();
    this.previousSeller.set(null);
    this.sellerCodeError.set(null);
    if (previous) {
      this.posState.setSeller(previous);
    }
  }

  onSearchInput(term: string): void {
    const next = term ?? '';
    if (next !== this.searchTerm()) {
      this.catalogActiveIndex.set(-1);
    }
    this.searchTerm.set(next);
    TakeOrderComponent.writeSession(TakeOrderComponent.CATALOG_SEARCH_KEY, next);
    this.searchInput$.next(next);
  }

  catalogWarehouses() {
    return this.lastInventorySummary()?.warehouses ?? [];
  }

  onWarehouseFilter(warehouseId: string): void {
    const nextId = String(warehouseId ?? '').trim();
    if (nextId === this.catalogWarehouseId()) {
      return;
    }
    this.catalogWarehouseId.set(nextId);
    this.loadProducts(this.searchTerm());
  }

  toggleCatalogFilters(event: Event): void {
    event.stopPropagation();
    this.catalogFiltersOpen.update((open) => !open);
  }

  clearSearch(): void {
    if (!this.searchTerm()) {
      this.catalogSearchRef?.nativeElement.focus();
      return;
    }
    this.catalogActiveIndex.set(-1);
    this.addHighlightedOnNextResults = false;
    this.searchTerm.set('');
    TakeOrderComponent.writeSession(TakeOrderComponent.CATALOG_SEARCH_KEY, '');
    this.searchInput$.next('');
    this.applyCatalogSearch('');
    this.catalogSearchRef?.nativeElement.focus();
  }

  private applyCatalogSearch(term: string): void {
    if (this.lastAppliedSearch === term) {
      return;
    }
    this.lastAppliedSearch = term;

    if (this.canSell()) {
      this.loadProducts(term);
      if (this.catalogView() === 'branches') {
        this.loadBranchTable(term);
      }
      return;
    }

    const raw = term.trim();
    const exact = raw.endsWith('!');
    const normalized = (exact ? raw.slice(0, -1) : raw).trim().toLowerCase();
    if (!normalized) {
      this.publishFiltered(exact ? [] : this.products(), exact ? term : '');
      return;
    }

    const filtered = this.products().filter((p) => {
      const sku = String(p.sku ?? '').toLowerCase();
      const externalSku = String(p.external_sku ?? '').toLowerCase();
      if (exact) {
        return sku === normalized || externalSku === normalized;
      }
      return p.name.toLowerCase().includes(normalized) || sku.includes(normalized);
    });
    this.publishFiltered(filtered, term);
  }

  private publishFiltered(rows: any[], search: string): void {
    this.filteredProducts.set(rows);
    const term = search.trim();
    const pendingAdd = this.addHighlightedOnNextResults;
    if (!term || rows.length === 0) {
      this.catalogActiveIndex.set(-1);
      if (search === this.searchTerm()) {
        this.addHighlightedOnNextResults = false;
      }
      return;
    }
    if (this.catalogActiveIndex() < 0 || this.catalogActiveIndex() >= rows.length) {
      this.catalogActiveIndex.set(0);
      this.scrollCatalogActiveIntoView();
    }
    if (pendingAdd && search === this.searchTerm()) {
      this.addHighlightedOnNextResults = false;
      const picked = rows[this.catalogActiveIndex()] ?? rows[0];
      if (picked && this.canAddToCart(picked)) {
        this.addProductToCart(picked);
      } else if (picked) {
        this.notifyBlockedProduct(picked);
      }
    }
  }

  openProductDetail(product: any, event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();

    const productId = product.product_id || product.id;
    if (!productId) {
      return;
    }

    this.dialog
      .open(ProductDetailModalComponent, {
        ...PRODUCT_DETAIL_DIALOG_CONFIG,
        data: {
          product: {
            id: productId,
            name: product.name,
            sku: product.sku,
          },
          isNew: false,
          fiscalConfigurationId: this.posState.fiscalConfigurationId() || undefined,
        },
      })
      .afterClosed()
      .subscribe(() => {
        this.refreshFreight();
        // Precios pudieron cambiar en el detalle: olvidar la caché y refrescar los renglones del carrito.
        for (const key of [...this.productPricingCache.keys()]) {
          if (key.startsWith(`${productId}:`)) this.productPricingCache.delete(key);
        }
        this.posService.cart().items.forEach((item, index) => {
          if (item.product_id === productId) {
            this.hydrateCartItemPricing(item.product_id, item.product_uom_id, index);
          }
        });
        if (this.canSell()) {
          this.loadProducts(this.searchTerm());
        }
      });
  }

  addProductToCart(product: any): void {
    if (!this.canSell()) {
      this.notifyInfo('Ingresa el código del vendedor para agregar productos', 4000);
      return;
    }
    if (!product.has_price) {
      this.notifyError('Este producto no tiene precio configurado', 3000);
      return;
    }
    if (product.sells_by_measure && (product.measure_options?.length ?? 0) > 0) {
      this.openMeasurePicker(product);
      return;
    }

    // Producto que se pesa, en su unidad de kilo: se abre "Pesar" (en vivo con báscula; sin ella, a mano).
    if (this.weighsInPos(product.sells_by_weight, product.uom_name)) {
      this.openWeigh({
        product_name: product.product_name || product.name,
        uom_name: product.uom_name,
        unit_price: Number(product.suggested_unit_price ?? product.cost ?? 0),
      }, (kg) => this.commitProductToCart(product, { quantity: kg, product_discount_id: null, selected_discount: null }));
      return;
    }

    this.commitProductToCart(product, {
      quantity: 1,
      product_discount_id: null,
      selected_discount: null,
    });
  }

  /** La línea del carrito se pesa: muestra el botón "Pesar". */
  canWeighLine(item: POSCartItem): boolean {
    return !item.measure && this.weighsInPos(item.sells_by_weight, item.uom_name);
  }

  /**
   * Se pesa solo si la organización tiene "Pesar productos" (Configuración › Punto de venta), el producto está marcado
   * "Se pesa en el punto de venta" y se vende en su unidad de kilo (la caja o el manojo no se pesan).
   */
  private weighsInPos(sellsByWeight: boolean | undefined, uomName: string | null | undefined): boolean {
    return !!sellsByWeight && this.posSettings.weighEnabled() && isWeightUom(uomName);
  }

  /** Pesa de nuevo una línea del carrito: el peso reemplaza la cantidad. */
  weighLine(index: number): void {
    const item = this.posService.cart().items[index];
    if (!item) return;
    this.openWeigh({
      product_name: item.product_name,
      uom_name: item.uom_name,
      unit_price: Number(item.unit_price ?? 0),
      current_quantity: item.quantity,
    }, (kg) => this.updateQuantity(index, kg));
  }

  private openWeigh(data: PosWeighDialogData, onWeight: (kg: number) => void): void {
    this.dialog
      .open<PosWeighDialogComponent, PosWeighDialogData, number | undefined>(PosWeighDialogComponent, {
        ...POS_WEIGH_DIALOG_CONFIG,
        data,
      })
      .afterClosed()
      .subscribe((kg) => {
        if (kg && kg > 0) onWeight(kg);
      });
  }

  hasApplicableDiscounts(product: any): boolean {
    return Boolean(product.has_applicable_discounts) ||
      (Array.isArray(product.applicable_discounts) && product.applicable_discounts.length > 0);
  }

  productMeasureLine(product: any): string {
    if (!hasMeasureTotals(product?.measure_totals)) {
      return '';
    }
    return formatMeasureTotalsLine(product.measure_totals, formatInventoryNumber);
  }

  catalogCardTrack(product: any): string {
    return `${product?.id || product?.product_id || ''}:${product?.product_uom_id || product?.uom_id || ''}`;
  }

  catalogUomLabel(product: any): string {
    const label = String(product?.uom_name || product?.uom_abbreviation || '').trim();
    return label || 'Pieza';
  }

  // ── Producto por medida (covers…) ───────────────────────────────────────────
  // Al agregarlo se elige la medida y las piezas. La línea guarda cantidad = piezas × medida
  // (en la unidad del producto) y el precio por unidad; el carrito agrupa sus medidas.
  readonly measurePicker = signal<any | null>(null);
  readonly measurePick = signal<number | null>(null);
  readonly measurePieces = signal(1);

  openMeasurePicker(product: any): void {
    const options: number[] = product.measure_options ?? [];
    this.measurePicker.set(product);
    this.measurePick.set(options.length === 1 ? options[0] : null);
    this.measurePieces.set(1);
  }

  closeMeasurePicker(): void {
    this.measurePicker.set(null);
  }

  measureUnitPrice(product: any): number {
    return Number(product?.suggested_unit_price ?? product?.cost ?? 0);
  }

  setMeasurePieces(value: number): void {
    const pieces = Math.floor(Number(value));
    this.measurePieces.set(Number.isFinite(pieces) && pieces > 0 ? Math.min(pieces, 9999) : 1);
  }

  /** Agrega la medida elegida. Con keepOpen deja el selector abierto para otra medida. */
  confirmMeasure(keepOpen = false): void {
    const product = this.measurePicker();
    const measure = this.measurePick();
    if (!product || !measure) {
      this.notifyInfo('Elige un tamaño', 2500);
      return;
    }
    const pieces = this.measurePieces();
    this.commitProductToCart(product, {
      quantity: Math.round(pieces * measure * 1000) / 1000,
      measure,
      product_discount_id: null,
      selected_discount: null,
    });
    if (keepOpen) {
      this.measurePick.set(null);
      this.measurePieces.set(1);
    } else {
      this.closeMeasurePicker();
    }
  }

  formatMeasureValue(value: number | null | undefined): string {
    const n = Number(value ?? 0);
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)));
  }

  /** Piezas de una línea por medida. */
  linePieces(item: POSCartItem): number {
    return item.measure ? Math.round((item.quantity / item.measure) * 1000) / 1000 : item.quantity;
  }

  updateMeasurePieces(index: number, pieces: number): void {
    const item = this.posService.cart().items[index];
    if (!item?.measure) return;
    this.updateQuantity(index, pieces > 0 ? Math.round(pieces * item.measure * 1000) / 1000 : 0);
  }

  /** Primera línea de un grupo de medidas del mismo producto (ahí va el encabezado). */
  isMeasureGroupStart(index: number): boolean {
    const items = this.posService.cart().items;
    const item = items[index];
    if (!item?.measure) return false;
    const prev = items[index - 1];
    return !(prev?.measure && prev.product_id === item.product_id);
  }

  private measureGroupIndexes(index: number): number[] {
    const items = this.posService.cart().items;
    const productId = items[index]?.product_id;
    const indexes: number[] = [];
    for (let i = index; i < items.length && items[i].measure && items[i].product_id === productId; i++) {
      indexes.push(i);
    }
    return indexes;
  }

  measureGroupCount(index: number): number {
    return this.measureGroupIndexes(index).length;
  }

  measureGroupTotal(index: number): number {
    const items = this.posService.cart().items;
    return this.measureGroupIndexes(index).reduce((sum, i) => sum + Number(items[i].line_total || 0), 0);
  }

  removeMeasureGroup(index: number): void {
    const indexes = this.measureGroupIndexes(index);
    for (let k = indexes.length - 1; k >= 0; k--) {
      this.removeItem(indexes[k]);
    }
  }

  /** "+ Medida" desde el carrito: abre el selector con los datos de la línea. */
  addMeasureFromLine(index: number): void {
    const item = this.posService.cart().items[index];
    if (!item) return;
    this.openMeasurePicker({
      product_id: item.product_id,
      product_name: item.product_name,
      product_sku: item.product_sku,
      product_uom_id: item.product_uom_id,
      uom_id: item.uom_id,
      uom_name: item.uom_name,
      suggested_unit_price: item.suggested_unit_price ?? item.unit_price,
      suggested_iva_percentage: item.suggested_iva_percentage,
      suggested_ieps_percentage: item.suggested_ieps_percentage,
      pricing_options: item.pricing_options ?? [],
      applicable_discounts: item.applicable_discounts ?? [],
      measure_options: item.measure_options ?? [],
      total_available_quantity: item.without_inventory ? 0 : 1,
      has_price: true,
      sells_by_measure: true,
    });
  }

  // ── Flete (submódulo de Productos) ──────────────────────────────────────────
  /** Texto del botón: cuánto se cobra ahora o cuánto costaría activarlo en esta línea. */
  freightLabel(item: POSCartItem): string {
    const list = this.posService.freightListFor(item.product_id);
    const active = this.posService.cart().items.find((line) => line.is_freight && line.freight_list_id === item.freight_list_id);
    if (item.freight_list_id) return active ? `Con flete · ${this.formatCurrency(active.freight_gross ?? 0)} c/pz` : 'Con flete';
    if (!list) return '';
    const charged = this.posService.cart().items.find((line) => line.is_freight && line.freight_list_id === list.id);
    const pieces = (charged?.quantity ?? 0) + freightPieces(item);
    return `Agregar flete · ${this.formatCurrency(freightPriceFor(list.tiers, pieces))} c/pz`;
  }

  canFreight(item: POSCartItem): boolean {
    return !item.is_freight && (!!item.freight_list_id || !!this.posService.freightListFor(item.product_id));
  }

  /** Vuelve a pedir qué productos llevan flete: se puede activar con el punto de venta abierto. */
  private refreshFreight(): void {
    if (!this.authService.hasFeature(SUBMODULES.productFreight)) return;
    this.posService.loadFreightConfig().pipe(takeUntil(this.destroy$)).subscribe({ error: () => undefined });
  }

  private readonly onTabVisible = (): void => {
    if (document.visibilityState === 'visible') this.refreshFreight();
  };

  /** Las listas no cargaron: se piden otra vez y no se deja guardar sin cobrar el flete. */
  private retryFreight(): void {
    this.notifyError('No se pudo calcular el flete. Vuelve a intentar o quita el flete.', 4000);
    this.posService.loadFreightConfig().subscribe({ error: () => undefined });
  }

  private commitProductToCart(
    product: any,
    selection: {
      quantity: number;
      measure?: number | null;
      product_discount_id: string | null;
      selected_discount: PosApplicableDiscount | null;
    }
  ): void {
    const cartItem = this.buildCartItem(product, selection);
    this.posService.addItem(cartItem);
    this.hydrateCartItemPricing(cartItem.product_id, cartItem.product_uom_id);
    this.notifySuccess(
      cartItem.without_inventory
        ? `${cartItem.product_name} agregado sin inventario`
        : `${cartItem.product_name} agregado`,
      2000,
    );
  }

  private buildCartItem(
    product: any,
    selection: {
      quantity: number;
      measure?: number | null;
      product_discount_id: string | null;
      selected_discount: PosApplicableDiscount | null;
    }
  ): POSCartItem {
    const productUomId = String(product.product_uom_id || product.uom_id || '').trim();
    const base: POSCartItem = {
      product_id: product.product_id || product.id,
      product_name: product.product_name || product.name,
      product_sku: product.product_sku || product.sku || '',
      product_uom_id: productUomId,
      uom_id: product.uom_id || productUomId,
      uom_name: product.uom_name || 'Pieza',
      quantity: Math.max(0.001, selection.quantity),
      measure: selection.measure ?? null,
      measure_options: Array.isArray(product.measure_options) ? product.measure_options : undefined,
      sells_by_weight: product.sells_by_weight === true,
      unit_price: Number(product.suggested_unit_price ?? product.cost ?? 0),
      iva_percentage: this.saleIvaPercent(),
      ieps_percentage: 0,
      subtotal: 0,
      line_gross_subtotal: 0,
      line_discount_amount: 0,
      price_discount_percentage: 0,
      price_discount_amount: 0,
      iva_amount: 0,
      ieps_amount: 0,
      line_total: 0,
      product_discount_id: selection.product_discount_id,
      selected_discount: selection.selected_discount,
      pricing_options: normalizePosPricingOptions(collectPosPricingOptions(product)),
      selected_price_list_id: '',
      suggested_unit_price: Number(product.suggested_unit_price ?? product.cost ?? 0),
      suggested_iva_percentage: Number(product.suggested_iva_percentage ?? 8),
      suggested_ieps_percentage: Number(product.suggested_ieps_percentage ?? 0),
      applicable_discounts: Array.isArray(product.applicable_discounts) ? product.applicable_discounts : [],
      without_inventory: Number(product.total_available_quantity ?? 0) <= 0 && !this.noInventory,
    };

    return this.posService.recalculateItem(base);
  }

  updateQuantity(index: number, quantity: number): void {
    if (quantity <= 0) {
      this.posService.removeItem(index);
    } else {
      this.posService.updateItemQuantity(index, quantity);
    }
  }

  removeItem(index: number): void {
    const open = this.priceDiscountOpenIndex();
    if (open === index) {
      this.priceDiscountOpenIndex.set(null);
    } else if (open != null && open > index) {
      this.priceDiscountOpenIndex.set(open - 1);
    }
    this.posService.removeItem(index);
  }

  @HostListener('document:click', ['$event'])
  closePriceDiscountOnOutside(event: MouseEvent): void {
    const target = event.target;
    if (this.priceDiscountOpenIndex() != null) {
      if (!(target instanceof Element) || !target.closest('.pos-line__off')) {
        this.priceDiscountOpenIndex.set(null);
      }
    }
    if (!this.catalogFiltersOpen()) return;
    if (target instanceof Element && target.closest('.pos-filters')) return;
    this.catalogFiltersOpen.set(false);
  }

  togglePriceDiscount(index: number, event?: Event): void {
    if (!this.canApplyPriceDiscount()) return;
    const opening = this.priceDiscountOpenIndex() !== index;
    this.priceDiscountOpenIndex.set(opening ? index : null);
    if (!opening) return;
    const button = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    if (button) this.placePriceDiscountPopover(button);
    const item = this.posService.cart().items[index];
    const pct = Number(item?.price_discount_percentage ?? 0);
    const isPreset = Math.abs(pct - 5) < 0.001 || Math.abs(pct - 3) < 0.001;
    this.customPriceDiscount.set(pct > 0 && !isPreset ? String(pct) : '');
  }

  private placePriceDiscountPopover(button: HTMLElement): void {
    const scroller = button.closest('.pos-cart__lines');
    const limit = scroller instanceof HTMLElement ? scroller.getBoundingClientRect() : null;
    const buttonBox = button.getBoundingClientRect();
    if (!limit) {
      this.priceDiscountDropUp.set(false);
      this.priceDiscountAlignEnd.set(false);
      return;
    }
    const spaceBelow = limit.bottom - buttonBox.bottom;
    const spaceAbove = buttonBox.top - limit.top;
    this.priceDiscountDropUp.set(spaceBelow < 52 && spaceAbove > spaceBelow);
    this.priceDiscountAlignEnd.set(limit.right - buttonBox.left < 230);
  }

  applyPriceDiscount(index: number, percent: number): void {
    if (!this.canApplyPriceDiscount()) return;
    const item = this.posService.cart().items[index];
    if (!item) return;
    const current = Number(item.price_discount_percentage ?? 0);
    const next = Math.abs(current - percent) < 0.001 ? 0 : percent;
    this.posService.updateItemPriceDiscount(index, next);
  }

  applyCustomPriceDiscount(index: number): void {
    if (!this.canApplyPriceDiscount()) return;
    const raw = String(this.customPriceDiscount() ?? '').trim().replace(',', '.');
    const pct = Number(raw);
    if (!raw || !Number.isFinite(pct) || pct <= 0 || pct > 100) {
      this.notifyError('El descuento debe estar entre 0.01% y 100%', 3500);
      return;
    }
    this.posService.updateItemPriceDiscount(index, normalizePriceDiscountPercent(pct));
  }

  clearPriceDiscount(index: number): void {
    this.customPriceDiscount.set('');
    this.posService.updateItemPriceDiscount(index, 0);
  }

  hasPriceDiscount(item: POSCartItem): boolean {
    return Number(item.price_discount_percentage ?? 0) > 0.009;
  }

  isPriceDiscountPreset(item: POSCartItem, percent: number): boolean {
    return Math.abs(Number(item.price_discount_percentage ?? 0) - percent) < 0.001;
  }

  formatPriceDiscount(percent: number | string | null | undefined): string {
    const n = Number(percent);
    if (!Number.isFinite(n)) return '0';
    return n.toLocaleString('es-MX', { maximumFractionDigits: 2 });
  }

  priceDiscountPercent(line: { discount_percentage?: number | string | null }): number {
    const pct = Number(line.discount_percentage ?? 0);
    return Number.isFinite(pct) && pct > 0 ? pct : 0;
  }

  onLineDiscountChange(index: number, discountId: string): void {
    const item = this.posService.cart().items[index];
    if (!item) {
      return;
    }

    if (!discountId) {
      this.posService.updateItemDiscount(index, null);
      return;
    }

    const discounts = Array.isArray(item.applicable_discounts) ? item.applicable_discounts : [];
    const selected = discounts.find((discount) => discount.id === discountId) ?? null;
    this.posService.updateItemDiscount(index, selected);
  }

  onPricingOptionChange(index: number, optionId: string): void {
    const selectedId = optionId == null ? '' : String(optionId);
    this.applyPricingOption(index, selectedId);
    const item = this.posService.cart().items[index];
    if (!item || !selectedId) {
      return;
    }
    this.hydrateCartItemPricing(item.product_id, item.product_uom_id, index, selectedId);
  }

  private applyPricingOption(index: number, optionId: string): void {
    const item = this.posService.cart().items[index];
    if (!item) {
      return;
    }

    if (!optionId) {
      this.posService.updateItemPricing(index, {
        unit_price: Number(item.suggested_unit_price ?? item.unit_price ?? 0),
        iva_percentage: this.saleIvaPercent(),
        ieps_percentage: 0,
        selected_price_list_id: '',
      });
      return;
    }

    const options = Array.isArray(item.pricing_options) ? item.pricing_options : [];
    const selected = options.find((opt) => String(opt.price_list_id) === String(optionId));
    if (!selected) {
      return;
    }

    const unitPrice = Number(selected.price);
    this.posService.updateItemPricing(index, {
      unit_price: Number.isFinite(unitPrice) ? unitPrice : Number(item.unit_price ?? 0),
      iva_percentage: this.saleIvaPercent(),
      ieps_percentage: 0,
      selected_price_list_id: String(selected.price_list_id),
    });
  }

  private hydrateCartItemPricing(
    productId: string,
    productUomId: string,
    index?: number,
    selectedId?: string
  ): void {
    const cacheKey = `${productId}:${productUomId || ''}`;
    const apply = (options: PosPricingOption[]) => {
      if (options.length === 0) {
        return;
      }
      const items = this.posService.cart().items;
      const targetIndex =
        index != null && items[index]?.product_id === productId
          ? index
          : items.findIndex(
              (item) =>
                item.product_id === productId &&
                String(item.product_uom_id || '') === String(productUomId || '')
            );
      if (targetIndex < 0) {
        return;
      }
      this.posService.replaceItemPricingOptions(targetIndex, options);
      const currentId =
        selectedId ?? this.posService.cart().items[targetIndex]?.selected_price_list_id ?? '';
      if (currentId) {
        this.applyPricingOption(targetIndex, currentId);
      }
    };

    const cached = this.productPricingCache.get(cacheKey);
    if (cached) {
      apply(cached);
      return;
    }

    this.productService.getProductPrices(productId, this.catalogBranchId() || this.authService.getBillingBranchId()).subscribe({
      next: (raw) => {
        const prices = filterProductPricesForUom(unwrapProductPriceList(raw), productUomId);
        const options = normalizePosPricingOptions(prices);
        if (options.length > 0) {
          this.productPricingCache.set(cacheKey, options);
        }
        apply(options);
      },
      error: () => {
        // Si falla el detalle de precios, se mantiene lo que vino en el summary POS.
      },
    });
  }

  private completeCollectedAdvance(): void {
    const quotationId = this.editingQuotationId() || this.editingSaleId();
    if (!quotationId || this.saving() || this.confirming()) return;
    const cart = this.posService.cart();
    if (cart.items.length === 0) {
      this.notifyInfo('Agrega los productos de la venta', 3000);
      return;
    }
    if (hasUnpricedFreight(cart.items)) {
      this.retryFreight();
      return;
    }
    const paid = Number(this.editingAdvanceAmount() ?? 0);
    const sale = Number(cart.grand_total || 0);
    if (sale + 0.009 < paid) {
      this.notifyError(`Sobran ${this.formatCurrency(paid - sale)}. Agrega otro producto.`, 4000);
      return;
    }
    this.saving.set(true);
    this.quotations
      .closeAdvance(quotationId, {
        environment: this.editingAdvanceEnvironment() ?? defaultStampEnvironment(),
        from_pos: true,
        line_items: cart.items.map((item) => mapCartLineToOrderLine(item)),
      })
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          const folio = result.sales_order?.folio || 'OV';
          const difference = Number(result.difference || 0);
          this.notifyFlowDone(
            difference > 0.009
              ? `Venta ${folio} lista. Caja cobra ${this.formatCurrency(difference)}.`
              : `Venta ${folio} lista. El anticipo la cubre.`,
            7000,
          );
          this.posService.clearCart();
          this.clearEditingTicket();
          this.resetCustomerSelection();
          this.loadSalesInProgress();
        },
        error: (error) => {
          this.saving.set(false);
          this.notifyError(
            resolveHttpErrorMessage(error, 'No se pudo generar la venta'),
            6000,
          );
        },
      });
  }

  saveOrder(): void {
    if (this.editingAdvanceCollected()) {
      this.completeCollectedAdvance();
      return;
    }
    if (this.isEditingReturnedAdvance()) {
      this.resendReturnedQuotation();
      return;
    }
    if (this.saving() || this.confirming()) {
      return;
    }
    if (!this.canSell()) {
      this.notifyError('Identifica al vendedor con su código para registrar la venta', 4000);
      this.focusSellerCodePanel();
      return;
    }

    const cart = this.posService.cart();
    if (cart.items.length === 0) {
      this.notifyInfo('Agrega productos a la orden', 3000);
      return;
    }
    if (hasUnpricedFreight(cart.items)) {
      this.retryFreight();
      return;
    }
    if (this.cartHasWithoutInventory()) {
      this.notifyError('Hay productos sin inventario. Solo se puede cotizar.', 4000);
      return;
    }

    const seller = this.posState.seller();
    if (!seller?.id) {
      this.focusSellerCodePanel();
      return;
    }

    const ctx = this.resolvePosSaleContext();
    if (!ctx) {
      return;
    }

    if (!this.validateWalkInTicketFields()) {
      return;
    }

    // Venta directa: sin confirmación, notas ni caja. Se registra, se cobra en efectivo y se imprime.
    if (this.posState.isDirectSale() && !this.editingSaleId()) {
      this.registerDirectSale(cart, ctx, seller.id);
      return;
    }

    this.confirmCheckout({
      kind: 'sale',
      title: this.isEditingReturnedTicket() ? 'Enviar a caja' : 'Registrar venta',
      subtitle: this.isEditingReturnedTicket()
        ? `Se actualizará el folio ${this.editingFolio()} y volverá a caja.`
        : this.posState.salesQueueMode()
        ? 'Se registrará y quedará en cola hasta que caja cierre el corte anterior y abra el de hoy.'
        : 'Se registrará la venta y el cliente pasará a caja para pagar.',
      totalLabel: this.formatCurrency(cart.grand_total),
      itemSummary: this.cartItemSummary(cart),
      customerLabel: this.ticketCustomerLabel(),
      acceptLabel: this.isEditingReturnedTicket() ? 'Enviar a caja' : 'Registrar venta',
      queued: this.posState.salesQueueMode(),
      initialForShipping: this.editingSaleId() ? this.editingForShipping() : null,
      customerId: this.selectedOrderCustomerId(),
      defaultRouteId: this.selectedCustomerRouteId(),
      initialNotes: this.editingNotes(),
    }).subscribe((confirmed) => {
      if (!confirmed || typeof confirmed !== 'object' || !('forShipping' in confirmed)) {
        return;
      }

      const payload = buildVentasPosOrderPayload(cart, {
        warehouseId: ctx.warehouseId,
        fiscalConfigurationId: ctx.fiscalConfigurationId,
        sellerUserId: seller.id,
        terminalLabel: this.terminalLabel(),
        customerId: this.selectedOrderCustomerId() ?? undefined,
        walkInName: this.walkInName(),
        walkInRfc: normalizeWalkInRfc(this.walkInRfc()),
        forShipping: confirmed.forShipping,
        estimatedDeliveryDate: confirmed.estimatedDeliveryDate,
        routeId: confirmed.routeId,
        notes: confirmed.notes,
      });

      this.saving.set(true);
      const editingId = this.editingSaleId();
      if (editingId) {
        this.posService.replacePosSaleCart(editingId, {
          line_items: payload.line_items,
          customer_id: payload.customer_id,
          global_discount_id: payload.global_discount_id,
          walk_in_name: payload.walk_in_name,
          walk_in_rfc: payload.walk_in_rfc,
          for_shipping: payload.for_shipping,
          requires_shipping: payload.requires_shipping,
          estimated_delivery_date: payload.estimated_delivery_date,
          route_id: payload.route_id,
          notes: payload.notes,
        }).subscribe({
          next: () => {
            this.posService.sendSaleToCaja(editingId).subscribe({
              next: (response) => {
                this.saving.set(false);
                const folioLabel = response.sales_order?.folio || this.editingFolio() || 'sin folio';
                const queued = isPosOrderQueued(response.sales_order) || this.posState.salesQueueMode();
                const customerLabel = this.ticketCustomerLabel();
                const message = queued
                  ? `Venta en cola (${folioLabel}) para ${customerLabel}. El cliente debe pasar a caja cuando abran el corte del día.`
                  : `Venta enviada a caja (${folioLabel}) para ${customerLabel}. El cliente debe pasar a caja para pagar.`;
                this.notifyFlowDone(message, 6000);
                this.restoreParkedSlot();
                this.loadProducts(this.searchTerm());
                this.loadSalesInProgress();
              },
              error: (error) => {
                this.saving.set(false);
                const backendMessage = error?.error?.message;
                const msg =
                  this.mapPosError(backendMessage, cart.items) || 'Error al enviar a caja';
                this.notifyError(msg, 6000);
              },
            });
          },
          error: (error) => {
            this.saving.set(false);
            const backendMessage = error?.error?.message;
            const msg =
              this.mapPosError(backendMessage, cart.items) || 'Error al actualizar el ticket';
            this.notifyError(msg, 6000);
          },
        });
        return;
      }

      this.posService.createPosSalesOrder(payload).subscribe({
        next: (order) => {
          this.saving.set(false);
          const folioLabel = order.folio ? order.folio : 'sin folio';
          const queued = isPosOrderQueued(order) || this.posState.salesQueueMode();
          const customerLabel = this.ticketCustomerLabel();
          const message = queued
            ? `Venta en cola (${folioLabel}) para ${customerLabel}. El cliente debe pasar a caja cuando abran el corte del día.`
            : `Venta registrada (${folioLabel}) para ${customerLabel}. El cliente debe pasar a caja para pagar.`;
          this.notifyFlowDone(message, 6000);
          this.posService.clearCart();
          this.resetCustomerSelection();
          this.loadProducts(this.searchTerm());
        },
        error: (error) => {
          this.saving.set(false);
          const backendMessage = error?.error?.message;
          const msg =
            this.mapPosError(backendMessage, cart.items) || 'Error al crear la orden de venta';
          this.notifyError(msg, 6000);
          if (error?.status === 400 && isDiscountApiError(backendMessage)) {
            this.loadProducts(this.searchTerm());
          }
        },
      });
    });
  }

  /** Venta directa (submódulo pos_direct_sale): crear, marcar pagada en efectivo e imprimir el ticket. */
  private registerDirectSale(
    cart: ReturnType<typeof this.posService.cart>,
    ctx: NonNullable<ReturnType<typeof this.resolvePosSaleContext>>,
    sellerId: string,
  ): void {
    const payload = buildVentasPosOrderPayload(cart, {
      warehouseId: ctx.warehouseId,
      fiscalConfigurationId: ctx.fiscalConfigurationId,
      sellerUserId: sellerId,
      terminalLabel: this.terminalLabel(),
      customerId: this.selectedOrderCustomerId() ?? undefined,
      walkInName: this.walkInName(),
      walkInRfc: normalizeWalkInRfc(this.walkInRfc()),
      forShipping: false,
    });
    this.saving.set(true);
    this.posService.createPosSalesOrder(payload).subscribe({
      next: (order) => {
        const folio = order.folio || 'sin folio';
        this.posService.clearCart();
        this.resetCustomerSelection();
        this.posService.directCollectSale(order.id).subscribe({
          next: async (response) => {
            this.saving.set(false);
            this.notifyFlowDone(`Venta ${folio} cobrada`, 3000);
            this.loadProducts(this.searchTerm());
            const receipt = response.receipt;
            if (!receipt) {
              this.notifyError(`Venta ${folio} cobrada, pero no llegó el ticket. Reimprímelo desde Folios.`, 6000);
              return;
            }
            try {
              const printed = await printTicketWithPrinterFallback(this.dialog, this.receiptPrint, () =>
                // Venta directa: siempre 2 tickets (cliente y negocio), cada uno cortado.
                this.receiptPrint.printReceipt(receipt, DIRECT_SALE_TICKET_COPIES, { cutEach: true }),
              );
              if (!printed) this.notifyError('Elige la impresora de tickets para imprimir.', 5000);
            } catch (err) {
              this.notifyError(err instanceof Error ? err.message : 'No se pudo imprimir el ticket', 6000);
            }
          },
          error: (error) => {
            this.saving.set(false);
            const msg = error?.error?.message;
            this.notifyError(
              `Venta ${folio} registrada, pero no se pudo cobrar: ${Array.isArray(msg) ? msg[0] : msg || 'error'}`,
              8000,
            );
            this.loadProducts(this.searchTerm());
          },
        });
      },
      error: (error) => {
        this.saving.set(false);
        const backendMessage = error?.error?.message;
        if (!backendMessage) {
          // Sin texto del servidor: se dice el código para saber qué pasó; la venta pudo quedar registrada.
          this.notifyError(
            `No se pudo registrar la venta (código ${error?.status ?? 0}). Revisa en Folios si quedó antes de repetirla.`,
            8000,
          );
          this.loadProducts(this.searchTerm());
          return;
        }
        this.notifyError(this.mapPosError(backendMessage, cart.items) || 'Error al registrar la venta', 6000);
      },
    });
  }

  private resendReturnedQuotation(): void {
    if (this.saving() || this.confirming()) {
      return;
    }
    if (!this.canSell()) {
      this.notifyError('Identifica al vendedor con su código para enviar a caja', 4000);
      this.focusSellerCodePanel();
      return;
    }

    const cart = this.posService.cart();
    if (cart.items.length === 0) {
      this.notifyInfo('Agrega productos a la cotización', 3000);
      return;
    }
    if (hasUnpricedFreight(cart.items)) {
      this.retryFreight();
      return;
    }

    const seller = this.posState.seller();
    if (!seller?.id) {
      this.focusSellerCodePanel();
      return;
    }

    const ctx = this.resolvePosSaleContext();
    if (!ctx) {
      return;
    }

    const editingId = this.editingSaleId();
    if (!editingId) {
      return;
    }

    const customerId = this.selectedCustomerId();
    this.resolveCustomerFiscal(customerId, true).subscribe((customerFiscal) => {
      if (this.selectedCustomerId() !== customerId) {
        return;
      }
      this.confirmCheckout({
        kind: 'quote',
        title: 'Enviar a caja',
        subtitle: `Se actualizará el folio ${this.editingFolio()} y el anticipo volverá a caja.`,
        totalLabel: this.formatCurrency(cart.grand_total),
        cartTotal: Number(cart.grand_total),
        itemSummary: this.cartItemSummary(cart),
        itemLine: this.cartItemLine(cart),
        customerLabel: this.selectedCustomerName(),
        customerFiscal: this.selectedCustomerId() ? customerFiscal : undefined,
        customerActions: {
          edit: () => this.editSelectedCustomerFromDialog(),
          change: () => this.changeCustomerFromDialog(),
        },
        acceptLabel: 'Enviar a caja',
        initialAdvanceAmount: this.editingAdvanceAmount(),
        initialAdvanceUsoCfdi: this.editingAdvanceUsoCfdi(),
        initialAdvanceMetodoPago: this.editingAdvanceMetodoPago(),
      }).subscribe((confirmed) => {
        if (!isPosCheckoutQuoteResult(confirmed)) {
          return;
        }
        if (confirmed.advanceAmount == null) {
          this.notifyError('El anticipo es obligatorio para reenviar a caja', 4000);
          return;
        }

        const payload = buildVentasPosOrderPayload(cart, {
          warehouseId: ctx.warehouseId,
          fiscalConfigurationId: ctx.fiscalConfigurationId,
          sellerUserId: seller.id,
          terminalLabel: this.terminalLabel(),
          customerId: this.selectedOrderCustomerId() ?? undefined,
        });
        const quoteNotes = confirmed.notes.trim();

        this.saving.set(true);
        this.posService.sendQuotationToCaja(editingId, {
          line_items: payload.line_items,
          customer_id: payload.customer_id,
          global_discount_id: payload.global_discount_id,
          ...(quoteNotes ? { notes: quoteNotes } : {}),
          advance_amount: confirmed.advanceAmount,
          ...(confirmed.advanceUsoCfdi ? { advance_uso_cfdi: confirmed.advanceUsoCfdi } : {}),
          ...(confirmed.advanceMetodoPago ? { advance_metodo_pago: confirmed.advanceMetodoPago } : {}),
          ...(confirmed.advanceStampEnvironment
            ? { advance_stamp_environment: confirmed.advanceStampEnvironment }
            : {}),
          ...(confirmed.advancePublicName ? { walk_in_name: confirmed.advancePublicName } : {}),
        }).subscribe({
          next: (response) => {
            this.saving.set(false);
            const folioLabel = response.quotation?.folio || this.editingFolio() || 'sin folio';
            this.notifyFlowDone(
              `Anticipo ${folioLabel} enviado a caja (${this.formatCurrency(confirmed.advanceAmount ?? 0)}).`,
              7000,
            );
            this.restoreParkedSlot();
            this.loadProducts(this.searchTerm());
            this.loadSalesInProgress();
          },
          error: (error) => {
            this.saving.set(false);
            const backendMessage = error?.error?.message;
            const msg =
              this.mapPosError(backendMessage, cart.items) || 'Error al enviar el anticipo a caja';
            this.notifyError(msg, 6000);
          },
        });
      });
    });
  }

  openAdvanceWizard(): void {
    if (this.saving() || this.confirming()) return;
    if (!this.canQuote()) {
      this.notifyError('No tienes permiso para cotizar', 4000);
      return;
    }
    if (!this.canSell()) {
      this.notifyError('Identifica al vendedor con su código para el anticipo', 4000);
      this.focusSellerCodePanel();
      return;
    }
    const seller = this.posState.seller();
    const ctx = this.resolvePosSaleContext();
    if (!seller?.id || !ctx) return;
    const customerId = this.selectedCustomerId();
    this.resolveCustomerFiscal(customerId, true).subscribe((customerFiscal) => {
      const cart = this.posService.cart();
      this.dialog
        .open(AdvanceWizardDialogComponent, {
          width: '440px',
          maxWidth: '95vw',
          autoFocus: false,
          panelClass: 'advance-wizard-dialog',
          data: {
            mode: 'open',
            cartTotal: Number(cart.grand_total || 0),
            cartCount: cart.items.length,
            customerLabel: this.selectedCustomerName(),
            customerReady: !!customerId && customerFiscal.ready,
            missingFiscal: customerFiscal.missing,
            walkIn: !customerId,
            ivaPercent: this.saleIvaPercent(),
          },
        })
        .afterClosed()
        .subscribe((result: AdvanceWizardOpenResult | undefined) => {
          if (!result || result.mode !== 'open') return;
          // Sin cliente del catálogo: anticipo a público en general con el nombre capturado.
          const picked = this.selectedOrderCustomerId();
          const orderCustomerId = customerId && picked != null && picked !== '' ? picked : null;
          const payload = result.advanceCase === 'products'
            ? buildVentasPosOrderPayload(cart, {
                warehouseId: ctx.warehouseId,
                fiscalConfigurationId: ctx.fiscalConfigurationId,
                sellerUserId: seller.id,
                terminalLabel: this.terminalLabel(),
                customerId: orderCustomerId ?? undefined,
              })
            : {
                fiscal_configuration_id: ctx.fiscalConfigurationId,
                warehouse_id: ctx.warehouseId,
                customer_id: orderCustomerId ?? undefined,
                expected_delivery_date: todayIsoDate(),
                seller_user_id: seller.id,
                notes: `Anticipo - ${this.terminalLabel()}`,
                line_items: [],
              };
          this.saving.set(true);
          this.posService
            .createPosQuotation({
              ...payload,
              advance_amount: result.amount,
              advance_case: result.advanceCase,
              advance_iva_percentage: result.ivaPercent,
              advance_uso_cfdi: 'G01',
              advance_metodo_pago: 'PUE',
              advance_stamp_environment: result.stampEnvironment,
              ...(result.publicName ? { walk_in_name: result.publicName } : {}),
            })
            .subscribe({
              next: (quotation) => {
                this.saving.set(false);
                const folioLabel = quotation.folio || 'sin folio';
                this.notifyFlowDone(
                  `Anticipo ${folioLabel} en caja por ${this.formatCurrency(result.amount)}.`,
                  7000,
                );
                if (result.advanceCase === 'products') {
                  this.posService.clearCart();
                }
                this.resetCustomerSelection();
              },
              error: (error) => {
                this.saving.set(false);
                this.notifyError(
                  this.mapPosError(error?.error?.message, cart.items) || 'No se pudo crear el anticipo',
                  6000,
                );
              },
            });
        });
    });
  }

  saveQuotation(): void {
    if (this.saving() || this.confirming()) {
      return;
    }
    if (!this.canQuote()) {
      this.notifyError('No tienes permiso para cotizar', 4000);
      return;
    }
    if (!this.canSell()) {
      this.notifyError('Identifica al vendedor con su código para cotizar', 4000);
      this.focusSellerCodePanel();
      return;
    }

    const cart = this.posService.cart();
    if (hasUnpricedFreight(cart.items)) {
      this.retryFreight();
      return;
    }

    const seller = this.posState.seller();
    if (!seller?.id) {
      this.focusSellerCodePanel();
      return;
    }

    const ctx = this.resolvePosSaleContext();
    if (!ctx) {
      return;
    }

    const customerId = this.selectedCustomerId();
    this.resolveCustomerFiscal(customerId, true).subscribe((customerFiscal) => {
      if (this.selectedCustomerId() !== customerId) {
        return;
      }
      this.openQuotationConfirm(cart, ctx, seller.id, customerFiscal);
    });
  }

  private openQuotationConfirm(
    cart: POSCart,
    ctx: { warehouseId: string; fiscalConfigurationId: string },
    sellerUserId: string,
    customerFiscal: PosCheckoutCustomerFiscal,
  ): void {
    this.confirmCheckout({
      kind: 'quote',
      title: 'Guardar cotización',
      subtitle: 'Activa la factura de anticipo si el cliente deja dinero. Con productos se abre la venta. Sin productos queda la cotización.',
      totalLabel: this.formatCurrency(cart.grand_total),
      cartTotal: Number(cart.grand_total),
      itemCount: cart.items.length,
      itemSummary: this.cartItemSummary(cart),
      itemLine: this.cartItemLine(cart),
      customerLabel: this.selectedCustomerName(),
      customerFiscal: this.selectedCustomerId() ? customerFiscal : undefined,
      customerActions: {
        edit: () => this.editSelectedCustomerFromDialog(),
        change: () => this.changeCustomerFromDialog(),
      },
      acceptLabel: 'Guardar cotización',
    }).subscribe((confirmed) => {
      if (!isPosCheckoutQuoteResult(confirmed)) {
        return;
      }

      const payload = buildVentasPosOrderPayload(cart, {
        warehouseId: ctx.warehouseId,
        fiscalConfigurationId: ctx.fiscalConfigurationId,
        sellerUserId,
        terminalLabel: this.terminalLabel(),
        customerId: this.selectedOrderCustomerId() ?? undefined,
      });
      const quoteNotes = confirmed.notes.trim();
      if (quoteNotes) {
        payload.notes = quoteNotes;
      }
      const advanceAmount = confirmed.advanceAmount;
      const advanceUsoCfdi = confirmed.advanceUsoCfdi;
      const advanceMetodoPago = confirmed.advanceMetodoPago;

      this.saving.set(true);
      this.posService.createPosQuotation(
        advanceAmount != null
          ? {
              ...payload,
              advance_amount: advanceAmount,
              ...(advanceUsoCfdi ? { advance_uso_cfdi: advanceUsoCfdi } : {}),
              ...(advanceMetodoPago ? { advance_metodo_pago: advanceMetodoPago } : {}),
              ...(confirmed.advanceStampEnvironment
                ? { advance_stamp_environment: confirmed.advanceStampEnvironment }
                : {}),
              ...(confirmed.advanceFormaPago
                ? { advance_forma_pago: confirmed.advanceFormaPago }
                : {}),
              advance_case: cart.items.length ? 'products' : 'unknown',
              ...(confirmed.advancePublicName ? { walk_in_name: confirmed.advancePublicName } : {}),
              advance_iva_percentage: this.saleIvaPercent() === 16 ? 16 : 8,
            }
          : payload,
      ).subscribe({
        next: (quotation) => {
          this.saving.set(false);
          const folioLabel = quotation.folio ? quotation.folio : 'sin folio';
          if (advanceAmount != null) {
            this.notifyFlowDone(
              cart.items.length
                ? `Cotización ${folioLabel} en caja. Ahí se cobra el anticipo. La venta quedó con los productos.`
                : `Cotización ${folioLabel} en caja. Ahí se cobra el anticipo.`,
              7000,
            );
          } else {
            this.notifyFlowDone(`Cotización guardada (${folioLabel}). No se retuvo inventario.`, 6000);
          }
          this.posService.clearCart();
          this.resetCustomerSelection();
          this.loadProducts(this.searchTerm());
        },
        error: (error) => {
          this.saving.set(false);
          const backendMessage = error?.error?.message;
          const msg =
            this.mapPosError(backendMessage, cart.items) || 'Error al crear la cotización';
          this.notifyError(msg, 6000);
        },
      });
    });
  }

  private emptyCustomerFiscal(): PosCheckoutCustomerFiscal {
    return {
      ready: false,
      missing: ['RFC', 'Razón social', 'Código postal fiscal'],
    };
  }

  private fiscalSnapshot(customer: any): PosCheckoutCustomerFiscal {
    return buildCustomerFiscalSnapshot(customer);
  }

  private rememberCustomerFiscal(customerId: string, customer: any): void {
    this.customerFiscalCache = { id: customerId, fiscal: this.fiscalSnapshot(customer) };
  }

  private resolveCustomerFiscal(customerId: string, force = false): Observable<PosCheckoutCustomerFiscal> {
    if (!customerId) {
      return of(this.emptyCustomerFiscal());
    }
    if (!force && this.customerFiscalCache?.id === customerId) {
      return of(this.customerFiscalCache.fiscal);
    }
    return this.customerService.getCustomer(customerId).pipe(
      map((response) => {
        const customer = unwrapCustomerPayload(response) ?? response;
        const fiscal = this.fiscalSnapshot(customer);
        if (this.selectedCustomerId() === customerId) {
          this.customerFiscalCache = { id: customerId, fiscal };
        }
        return fiscal;
      }),
      catchError(() => of(this.emptyCustomerFiscal())),
    );
  }

  private confirmCheckout(data: PosCheckoutConfirmDialogData) {
    this.confirming.set(true);
    return this.dialog
      .open<PosCheckoutConfirmDialogComponent, PosCheckoutConfirmDialogData, PosCheckoutConfirmResult>(
        PosCheckoutConfirmDialogComponent,
        {
          width: data.kind === 'quote' ? '1280px' : '420px',
          maxWidth: '95vw',
          maxHeight: '95vh',
          disableClose: true,
          panelClass: 'pos-dialog-panel',
          autoFocus: 'first-tabbable',
          data,
        },
      )
      .afterClosed()
      .pipe(
        tap(() => this.confirming.set(false)),
      );
  }

  private cartItemLine(cart: POSCart): string {
    const parts = cart.items
      .map((item) => {
        const name = item.product_name?.trim();
        if (!name) return '';
        const qty = Number(item.quantity || 0);
        return qty > 0 ? `${name} × ${qty}` : name;
      })
      .filter(Boolean);
    return parts.length ? parts.join(' · ') : 'Sin productos';
  }

  private cartItemSummary(cart: POSCart): string {
    const lines = cart.items.length;
    const qty = cart.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const lineLabel = lines === 1 ? '1 producto' : `${lines} productos`;
    if (qty > 0 && qty !== lines) {
      return `${lineLabel} · ${qty} pzas`;
    }
    return lineLabel;
  }

  openCustomerPicker(): void {
    this.pickCustomer().subscribe();
  }

  /** Abre el selector y aplica el cliente elegido. Emite true si hubo cambio. */
  private pickCustomer(): Observable<boolean> {
    if (this.advanceCustomerLocked()) {
      return of(false);
    }
    return this.dialog
      .open(PosCustomerPickerDialogComponent, {
        width: '520px',
        height: '640px',
        maxWidth: '95vw',
        maxHeight: '85vh',
        autoFocus: false,
        panelClass: 'pos-dialog-panel',
        data: { selectedCustomerId: this.selectedCustomerId() },
      })
      .afterClosed()
      .pipe(
        map((result: PosCustomerPickerDialogResult | undefined) => {
          if (!result) {
            return false;
          }
          if (!result.customerId) {
            this.clearSelectedCustomer();
            return true;
          }
          this.selectedCustomerId.set(result.customerId);
          const collectId = result.customer
            ? resolvePosCollectCustomerId(result.customer)
            : resolvePosCollectCustomerId({ id: result.customerId });
          this.selectedOrderCustomerId.set(collectId ?? result.customerId);
          this.selectedCustomerName.set(this.customerDisplayName(result.customer));
          this.selectedCustomerRouteId.set(result.customer?.default_route_id || null);
          this.rememberCustomerFiscal(result.customerId, result.customer);
          return true;
        }),
        tap((changed) => {
          const id = this.selectedCustomerId();
          if (changed && id) {
            this.resolveCustomerFiscal(id, true).subscribe();
          }
          if (changed) {
            this.persistEditingCustomer();
          }
        }),
      );
  }

  private currentCustomerSnapshot(force = false): Observable<PosCheckoutCustomerSnapshot> {
    const id = this.selectedCustomerId();
    return this.resolveCustomerFiscal(id, force).pipe(
      map((fiscal) => ({ label: this.selectedCustomerName(), fiscal })),
    );
  }

  /** Desde Guardar cotización: cambia de cliente y devuelve sus datos fiscales. */
  private changeCustomerFromDialog(): Observable<PosCheckoutCustomerSnapshot | null> {
    return this.pickCustomer().pipe(
      switchMap((changed) => {
        if (!changed) {
          return of(null);
        }
        if (!this.selectedCustomerId()) {
          return of({ label: this.selectedCustomerName(), fiscal: null });
        }
        return this.currentCustomerSnapshot(true);
      }),
    );
  }

  /** Desde Guardar cotización: edita los datos fiscales del cliente y los vuelve a leer. */
  private editSelectedCustomerFromDialog(): Observable<PosCheckoutCustomerSnapshot | null> {
    const customerId = this.selectedCustomerId();
    if (!customerId) {
      return of(null);
    }
    return this.customerService.getCustomer(customerId).pipe(
      switchMap((response) => {
        const customer = unwrapCustomerPayload(response) ?? response;
        return this.dialog
          .open(CustomerEditModalComponent, {
            ...CUSTOMER_FORM_DIALOG_CONFIG,
            data: { customer, initialTab: 'fiscal' },
          })
          .afterClosed();
      }),
      switchMap(() => this.currentCustomerSnapshot(true)),
      catchError(() => of(null)),
    );
  }

  /** Botón Editar del cliente elegido: abre su ficha en Datos fiscales y vuelve a leerlos. */
  editSelectedCustomer(): void {
    if (!this.selectedCustomerId()) return;
    this.editSelectedCustomerFromDialog().subscribe();
  }

  clearCustomerFromCart(): void {
    if (this.advanceCustomerLocked()) return;
    this.clearSelectedCustomer();
    this.persistEditingCustomer();
  }

  /** La venta que cierra un anticipo se factura al mismo cliente del anticipo (CFDI relacionado). */
  private advanceCustomerLocked(): boolean {
    if (!this.editingAdvanceCollected()) return false;
    this.notifyError(`El anticipo se facturó a ${this.selectedCustomerName() || 'otro cliente'}. La venta va al mismo cliente.`, 4500);
    return true;
  }

  private captureSelectedCustomer(): {
    customerId: string;
    orderCustomerId: number | string | null;
    customerName: string;
  } | null {
    const customerId = this.selectedCustomerId();
    if (!customerId) return null;
    return {
      customerId,
      orderCustomerId: this.selectedOrderCustomerId(),
      customerName: this.selectedCustomerName(),
    };
  }

  private restoreCustomerIfMissing(
    kept: { customerId: string; orderCustomerId: number | string | null; customerName: string } | null,
  ): void {
    if (!kept || this.selectedCustomerId()) return;
    this.selectedCustomerId.set(kept.customerId);
    this.selectedOrderCustomerId.set(kept.orderCustomerId);
    this.selectedCustomerName.set(kept.customerName);
    this.walkInName.set('');
    this.walkInRfc.set('');
    this.resolveCustomerFiscal(kept.customerId, true).subscribe();
  }

  private isCounterCustomer(customer?: {
    name?: string;
    lastname?: string;
    company_name?: string;
    is_walk_in?: boolean;
  } | null): boolean {
    if (!customer?.is_walk_in) return false;
    const company = String(customer.company_name ?? '').trim().toLowerCase();
    const person = [customer.name, customer.lastname].filter(Boolean).join(' ').trim().toLowerCase();
    const publicName = (value: string) =>
      value === 'público en general' || value === 'publico en general' || value === 'venta de mostrador';
    const companyIsPublic = !company || publicName(company);
    const personIsPublic = !person || publicName(person);
    return companyIsPublic && personIsPublic;
  }

  clearSelectedCustomer(): void {
    this.selectedCustomerId.set('');
    this.selectedOrderCustomerId.set(null);
    this.selectedCustomerName.set('Público en General');
    this.selectedCustomerRouteId.set(null);
    this.walkInTicketOpen.set(false);
    this.customerFiscalCache = null;
  }

  onCustomerRowClick(): void {
    if (this.hasSelectedCustomer()) {
      this.openCustomerPicker();
      return;
    }
    this.walkInTicketOpen.update((open) => !open);
  }

  private resetCustomerSelection(): void {
    this.clearSelectedCustomer();
    this.walkInName.set('');
    this.walkInRfc.set('');
  }

  onWalkInRfcChange(value: string): void {
    this.walkInRfc.set((value ?? '').toUpperCase().replace(/[\s-]/g, ''));
  }

  walkInCustomerHint(): string {
    return this.ticketCustomerLabel();
  }

  ticketCustomerName(ticket: PosSaleInProgress): string {
    return posRegisteredCustomerLabel(ticket.customer, ticket.walk_in_name);
  }

  ticketCustomerLabel(): string {
    if (this.hasSelectedCustomer()) {
      return this.selectedCustomerName();
    }
    const name = this.walkInName().trim();
    const rfc = this.walkInRfc().trim();
    if (name && rfc) {
      return `${name} · ${rfc}`;
    }
    if (name) {
      return name;
    }
    if (rfc) {
      return `Público en General · ${rfc}`;
    }
    return 'Público en General';
  }

  private validateWalkInTicketFields(): boolean {
    if (this.hasSelectedCustomer()) {
      return true;
    }
    if (!isValidWalkInRfc(this.walkInRfc())) {
      this.walkInTicketOpen.set(true);
      this.notifyError('El RFC debe tener 12 o 13 caracteres', 4000);
      return false;
    }
    return true;
  }

  customerInitials(): string {
    const name = this.selectedCustomerName();
    const words = name.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }

  private customerDisplayName(customer: any): string {
    if (!customer) {
      return 'Cliente';
    }
    const parts = [customer.name, customer.lastname].filter(Boolean).join(' ').trim();
    const company = String(customer.company_name ?? '').trim();
    if (company) {
      if (!parts || parts.toLowerCase() === company.toLowerCase()) {
        return company;
      }
      return `${parts} · ${company}`;
    }
    return parts || customer.email || 'Cliente';
  }

  cancel(): void {
    const editing = this.isEditingReturnedTicket();
    this.askPosConfirm({
      title: editing ? 'Descartar cambios' : 'Descartar orden',
      message: editing
        ? `¿Descartar cambios de ${this.editingFolio()}? El ticket sigue en ventas.`
        : '¿Descartar orden actual?',
      cancelLabel: 'Seguir',
      acceptLabel: 'Descartar',
    }).subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      if (editing) {
        this.restoreParkedSlot();
        return;
      }
      this.posService.clearCart();
      this.resetCustomerSelection();
    });
  }

  /** Diálogo de la app. `confirm()` del navegador saca el POS de pantalla completa. */
  private askPosConfirm(data: PosConfirmDialogData): Observable<boolean> {
    return this.dialog
      .open(PosConfirmDialogComponent, {
        width: '420px',
        maxWidth: '95vw',
        panelClass: 'pos-dialog-panel',
        autoFocus: 'first-tabbable',
        data,
      })
      .afterClosed()
      .pipe(
        map((confirmed) => confirmed === true),
        takeUntil(this.destroy$),
      );
  }

  formatCurrency(amount: number | string | null | undefined): string {
    return formatUnitCurrency(amount);
  }

  formatCatalogPrice(amount: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
  }

  hasLineDiscount(item: POSCartItem): boolean {
    return Number(item.line_discount_amount) > 0.009;
  }

  /** Precio unitario neto, después del descuento de línea. */
  discountedUnitPrice(item: POSCartItem): number {
    const qty = Number(item.quantity) || 1;
    const discountUnit = Number(item.line_discount_amount) / qty;
    return Math.max(Number(item.unit_price) - discountUnit, 0);
  }

  /** Importe de la línea con impuestos, antes del descuento. */
  lineTotalBeforeDiscount(item: POSCartItem): number {
    const unitGross = this.unitPriceWithTaxes(item.unit_price, item.iva_percentage, item.ieps_percentage);
    return unitGross * (Number(item.quantity) || 0);
  }

  /** Precio de lista neto más el IVA elegido en el punto de venta. */
  pricingOptionGross(opt: { price?: number | string }): number {
    return this.unitPriceWithTaxes(opt.price, this.saleIvaPercent(), 0);
  }

  suggestedPricingGross(item: POSCartItem): number {
    return this.unitPriceWithTaxes(
      item.suggested_unit_price ?? item.unit_price,
      this.saleIvaPercent(),
      0,
    );
  }

  catalogPriceGross(product: {
    cost?: number | string;
    suggested_unit_price?: number | string;
  }): number {
    return this.unitPriceWithTaxes(
      product.suggested_unit_price ?? product.cost,
      this.saleIvaPercent(),
      0,
    );
  }

  canChangeSaleIva(): boolean {
    // IVA 0% por organización: la tasa es fija y no se puede cambiar.
    return !this.zeroIva && this.authService.user_info?.is_manager === true;
  }

  setSaleIva(percent: 8 | 16): void {
    this.saleIvaPercent.set(percent);
    const items = this.posService.cart().items.map((item) => ({
      ...item,
      iva_percentage: percent,
      ieps_percentage: 0,
    }));
    this.posService.replaceCart(items);
  }

  stockWarehouseLabel(product: {
    warehouse_names?: string[] | string | null;
    warehouse_name?: string | null;
    batches?: Array<{ warehouse_name?: string | null }> | null;
  }): string {
    const fromList = Array.isArray(product?.warehouse_names)
      ? product.warehouse_names
      : typeof product?.warehouse_names === 'string'
        ? product.warehouse_names.split(',')
        : [];
    const fromBatches = (product?.batches ?? []).map((batch) => batch?.warehouse_name);
    const names = [...fromList, product?.warehouse_name, ...fromBatches]
      .map((name) => String(name ?? '').trim())
      .filter(Boolean);
    return [...new Set(names)].join(', ');
  }

  private unitPriceWithTaxes(
    net: number | string | null | undefined,
    ivaPercentage: number | string | null | undefined,
    iepsPercentage: number | string | null | undefined
  ): number {
    const price = Number(net) || 0;
    const iva = Number(ivaPercentage) || 0;
    const ieps = Number(iepsPercentage) || 0;
    return price * (1 + iva / 100 + ieps / 100);
  }

  getProductPhotoUrl(product: any): string {
    if (product.primary_photo_url) {
      return product.primary_photo_url;
    }
    return '';
  }

  hasProductPhoto(product: any): boolean {
    return !!product.primary_photo_url && !this.hasPhotoError(product.id);
  }

  isPhotoLoading(productId: string): boolean {
    return this.photoLoadingStates().get(productId) || false;
  }

  hasPhotoError(productId: string): boolean {
    return this.photoErrorStates().get(productId) || false;
  }

  onPhotoError(productId: string): void {
    const errorStates = new Map(this.photoErrorStates());
    errorStates.set(productId, true);
    this.photoErrorStates.set(errorStates);
  }

  onPhotoLoad(productId: string): void {
    const loadingStates = new Map(this.photoLoadingStates());
    loadingStates.set(productId, false);
    this.photoLoadingStates.set(loadingStates);
  }

  /** Vender sin inventario (submódulo): todo producto con precio se vende, sin revisar existencias. */
  get noInventory(): boolean {
    return this.authService.hasFeature(SUBMODULES.posNoInventory);
  }

  /** Con lista de flete activa se vende aunque no haya existencia (igual que en el servidor). */
  private sellsUnstocked(productId: string | null | undefined): boolean {
    return !!productId && !!this.posService.freightListFor(productId);
  }

  toggleAllowWithoutInventory(): void {
    this.allowWithoutInventory.update((on) => !on);
  }

  canAddToCart(product: any): boolean {
    if (this.catalogIsReadOnly() || !this.canSell()) {
      return false;
    }
    if (this.priceListError()) {
      return false;
    }
    const hasPrice = product.suggested_unit_price != null || product.cost != null;
    if (!hasPrice) {
      return false;
    }
    const stock = Number(product.total_available_quantity ?? 0);
    return (
      stock > 0 ||
      this.allowWithoutInventory() ||
      this.noInventory ||
      this.sellsUnstocked(product.product_id || product.id)
    );
  }

  getDisabledTooltip(product: any): string {
    if (this.catalogIsReadOnly()) {
      return 'Solo consulta. No se vende mercancía de otra sucursal';
    }
    if (!this.posState.seller()) {
      return 'Identifica al vendedor con su código';
    }
    if (product.suggested_unit_price == null && product.cost == null) {
      return 'Producto sin precio configurado';
    }
    if (!this.canAddToCart(product)) {
      return 'Sin inventario. Para cotizarlo enciende Filtros › Agregar sin inventario';
    }
    return '';
  }

  async toggleFullscreen(): Promise<void> {
    const root = this.posRootRef?.nativeElement;
    if (!root) return;
    try {
      if (document.fullscreenElement) {
        this.escExitArmed = false;
        this.restoreFullscreenAfterEsc = false;
        this.escapeLocked = false;
        await document.exitFullscreen();
      } else {
        await root.requestFullscreen();
        await this.holdEscapeInFullscreen();
      }
    } catch {
      this.notifyError('No se pudo cambiar a pantalla completa', 2500);
    }
  }

  private armFullscreenRestore(): void {
    if (this.escapeLocked) {
      return;
    }
    if (document.fullscreenElement || this.isFullscreen()) {
      this.restoreFullscreenAfterEsc = true;
    }
  }

  /** Chrome suelta pantalla completa con Esc. Retener la tecla deja el primer Esc para la búsqueda. */
  private async holdEscapeInFullscreen(): Promise<void> {
    const keyboard = (navigator as Navigator & {
      keyboard?: { lock?: (keyCodes?: string[]) => Promise<void> };
    }).keyboard;
    if (!keyboard?.lock || !document.fullscreenElement) {
      this.escapeLocked = false;
      return;
    }
    try {
      await keyboard.lock(['Escape']);
      this.escapeLocked = true;
    } catch {
      this.escapeLocked = false;
    }
  }

  private onFullscreenChange = (): void => {
    const active = !!document.fullscreenElement;
    this.isFullscreen.set(active);
    if (active) {
      void this.holdEscapeInFullscreen();
      return;
    }
    this.escapeLocked = false;
    if (!this.restoreFullscreenAfterEsc) {
      return;
    }
    this.restoreFullscreenAfterEsc = false;
    const root = this.posRootRef?.nativeElement;
    if (!root) {
      return;
    }
    void root.requestFullscreen().then(() => this.holdEscapeInFullscreen()).catch(() => undefined);
  };

  catalogEmptyMessage(): string {
    if (this.priceListError()) {
      return 'No se pudo cargar el catálogo. Revisa la sucursal.';
    }
    if (this.searchTerm().trim()) {
      return 'No hay productos que coincidan con tu búsqueda.';
    }
    if (this.catalogWarehouseId()) {
      return 'No hay productos en esta bodega.';
    }
    return 'No hay productos disponibles en esta sucursal.';
  }

  retryCatalogLoad(): void {
    this.loadProducts(this.searchTerm());
    if (this.catalogView() === 'branches') {
      this.loadBranchTable(this.searchTerm());
    }
  }

  retryBranchTable(): void {
    this.loadBranchTable(this.searchTerm());
  }

  private buildBranchRows(): Array<{
    key: string;
    product: string;
    sku: string;
    branch: string;
    city: string | null;
    quantity: number;
    uom: string;
    here: boolean;
  }> {
    const data = this.branchStock();
    if (!data) {
      return [];
    }
    const hereId = this.catalogBranchId();
    const branches = new Map(data.branches.map((branch) => [branch.id, branch]));
    const rows = data.products.flatMap((product) =>
      product.branches.map((cell) => {
        const branch = branches.get(cell.billing_branch_id);
        const quantity = Number(cell.quantity);
        const city = this.branchCityLabel(branch?.city, branch?.name);
        return {
          key: `${product.product_id}:${cell.billing_branch_id}`,
          product: product.name,
          sku: product.sku,
          branch: prettyPosBranchLabel(branch?.name || 'Sucursal'),
          city,
          quantity: Number.isFinite(quantity) ? quantity : 0,
          uom: cell.uom_name || product.uom_name || 'Pieza',
          here: cell.billing_branch_id === hereId,
        };
      }),
    );
    rows.sort(
      (a, b) =>
        b.quantity - a.quantity ||
        a.product.localeCompare(b.product, 'es') ||
        a.branch.localeCompare(b.branch, 'es'),
    );
    return rows;
  }

  private branchCityLabel(city: string | null | undefined, name: string | null | undefined): string | null {
    const prettyCity = city?.trim() ? prettyPosBranchLabel(city) : '';
    const prettyName = name?.trim() ? prettyPosBranchLabel(name) : '';
    if (!prettyCity || prettyCity.toLowerCase() === prettyName.toLowerCase()) {
      return null;
    }
    return prettyCity;
  }

  private loadBranchTable(search: string): void {
    const term = search.trim();
    if (!term) {
      this.branchTableRequest += 1;
      this.branchStock.set(null);
      this.branchTableLoading.set(false);
      this.branchTableError.set('');
      return;
    }
    const requestId = ++this.branchTableRequest;
    this.branchTableLoading.set(true);
    this.branchTableError.set('');
    this.posService.getPosBranchStock(term).subscribe({
      next: (response) => {
        if (requestId !== this.branchTableRequest || term !== this.searchTerm().trim()) {
          return;
        }
        this.branchStock.set(response);
        this.branchTableLoading.set(false);
      },
      error: (error: unknown) => {
        if (requestId !== this.branchTableRequest) {
          return;
        }
        this.branchStock.set(null);
        this.branchTableLoading.set(false);
        this.branchTableError.set(
          resolveHttpErrorMessage(error, 'No se pudieron consultar las sucursales.'),
        );
      },
    });
  }

  selectCategory(categoryId: string): void {
    if (this.selectedCategoryId() === categoryId) return;
    this.selectedCategoryId.set(categoryId);
    this.loadProducts(this.searchTerm());
  }

  private loadCategoriesOnce(): void {
    if (!this.categoryChipsOn || this.categoriesRequested) return;
    this.categoriesRequested = true;
    this.posService.getPosCategories().subscribe({
      next: (rows) => {
        this.posCategories.set(rows);
        setTimeout(() => this.updateCatScroll());
      },
      error: () => (this.categoriesRequested = false),
    });
  }

  /** Recalcula si hay categorías ocultas a la izquierda o derecha. */
  updateCatScroll(): void {
    const el = this.catChipsRef()?.nativeElement;
    if (!el) {
      this.catCanLeft.set(false);
      this.catCanRight.set(false);
      return;
    }
    this.catCanLeft.set(el.scrollLeft > 2);
    this.catCanRight.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }

  /** Flechas: recorre casi una pantalla de botones. */
  scrollCats(direction: -1 | 1): void {
    const el = this.catChipsRef()?.nativeElement;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(160, el.clientWidth * 0.8), behavior: 'smooth' });
  }

  /** Rueda del mouse vertical mueve la fila de lado (en computadora no hay deslizar con el dedo). */
  onCatWheel(event: WheelEvent): void {
    const el = this.catChipsRef()?.nativeElement;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    el.scrollLeft += event.deltaY;
    this.updateCatScroll();
  }

  @HostListener('window:resize')
  onCatResize(): void {
    this.updateCatScroll();
  }

  private loadProducts(search = ''): void {
    if (!this.posState.seller()) {
      return;
    }
    this.loadCategoriesOnce();

    this.loading.set(true);
    this.posService
      .getPosInventorySummary({
        search: search.trim() || undefined,
        // Al buscar sale todo lo que coincide, aunque nunca haya tenido inventario aquí.
        include_unstocked: Boolean(search.trim()),
        warehouse_id: this.catalogWarehouseId() || undefined,
        billing_branch_id: this.catalogBranchId() || undefined,
        category_id: (this.categoryChipsOn && !search.trim() && this.selectedCategoryId()) || undefined,
        limit: 200,
      })
      .subscribe({
        next: (summary) => {
          if ((search ?? '') !== this.searchTerm()) {
            return;
          }
          this.applyInventorySummaryMeta(summary);
          const rows = summary.data ?? [];
          const normalized = (rows || []).map((row: any) => ({
            ...row,
            id: row.product_id || row.id,
            name: row.product_name || row.name || 'Producto',
            sku: row.product_sku || row.sku || '',
            primary_photo_url: row.product_photo || row.primary_photo_url || null,
            cost: Number(row.suggested_unit_price ?? row.cost ?? 0),
            suggested_iva_percentage: Number(row.suggested_iva_percentage ?? 8),
            suggested_ieps_percentage: Number(row.suggested_ieps_percentage ?? 0),
            has_price: row.suggested_unit_price != null || row.cost != null,
            total_available_quantity: Number(row.total_available_quantity ?? row.available_quantity ?? 0),
            measure_totals: Array.isArray(row.measure_totals) ? row.measure_totals : [],
            sells_by_measure: row.sells_by_measure === true,
            sells_by_weight: row.sells_by_weight === true,
            measure_options: Array.isArray(row.measure_options)
              ? row.measure_options.map(Number).filter((n: number) => n > 0)
              : [],
            pricing_options: normalizePosPricingOptions(collectPosPricingOptions(row)),
            product_uom_id: row.product_uom_id || row.uom_id || '',
            applicable_discounts: Array.isArray(row.applicable_discounts) ? row.applicable_discounts : [],
            has_applicable_discounts:
              Boolean(row.has_applicable_discounts) ||
              (Array.isArray(row.applicable_discounts) && row.applicable_discounts.length > 0),
          }));
          this.products.set(normalized);
          this.priceListError.set(false);
          this.publishFiltered(normalized, search);
          this.loading.set(false);
        },
        error: (error) => {
          if ((search ?? '') !== this.searchTerm()) {
            return;
          }
          const recovery = normalizePosInventorySummary(error?.error);
          if (error?.status === 400 && recovery.warehouses.length > 0) {
            persistPosWarehouseId('');
            this.applyInventorySummaryMeta(recovery);
            this.loadProducts(search);
            return;
          }

          this.products.set([]);
          this.publishFiltered([], search);
          this.priceListError.set(true);
          this.loading.set(false);
          this.notifyError('No se pudo cargar inventario POS', 4000);
        },
      });
  }
}
