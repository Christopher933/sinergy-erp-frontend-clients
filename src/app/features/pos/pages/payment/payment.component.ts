import {
  AfterViewInit,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  ElementRef,
  computed,
  inject,
  NgZone,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { SidebarService } from '../../../../core/services/sidebar.service';
import {
  LucideAngularModule,
  Wallet,
  Maximize2,
  Minimize2,
  Search,
  User,
  Store,
  ChevronRight,
  Banknote,
  CreditCard,
  ArrowRightLeft,
  Layers,
  RefreshCw,
  Receipt,
  ChevronLeft,
  Printer,
  Eye,
  Landmark,
  Pencil,
  FileText,
  X,
  Plus,
  Undo2,
  AlertTriangle,
  Truck,
  Info,
  Hash,
} from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { PosConfirmDialogComponent } from '../../components/pos-confirm-dialog/pos-confirm-dialog.component';
import { SellerCodeDialogComponent } from '../../components/seller-code-dialog/seller-code-dialog.component';
import { PosFoliosDialogComponent } from '../../components/pos-folios-dialog/pos-folios-dialog.component';
import { POS_PERMISSIONS } from '../../config/permissions.config';
import { ExchangeRateService } from '../../../../core/services/exchange-rate.service';
import { PosOverlayHostDirective } from '../../directives/pos-overlay-host.directive';
import { POSService } from '../../services/pos.service';
import { PosStateService } from '../../services/pos-state.service';
import { PosBranchSessionService } from '../../services/pos-branch-session.service';
import {
  dailyShiftPartialCount,
  dailyShiftRemovedTotal,
  dailyShiftSalesTotal,
  dailyShiftTerminalLabel,
  expectedCashInDrawer,
  formatPosMixed,
  formatPosMoney,
  formatPosUsd,
  parsePosMoney,
  partialPerformedByLabel,
  PosLedgerSegment,
  partialShiftSequence,
  partialShiftTotalLabel,
  PosDailyShiftDetail,
  PosDailyShiftPartial,
} from '../../models/pos-daily-shift.model';
import { mapPosApiErrorMessage } from '../../constants/pos-api-errors';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  OpenDailyShiftDialogComponent,
  OpenDailyShiftDialogResult,
} from '../../components/open-daily-shift-dialog/open-daily-shift-dialog.component';
import {
  CashOutflowDialogComponent,
  CashOutflowDialogResult,
} from '../../components/cash-outflow-dialog/cash-outflow-dialog.component';
import {
  PartialShiftDialogComponent,
  PartialShiftDialogResult,
} from '../../components/partial-shift-dialog/partial-shift-dialog.component';
import { CashBalanceTableComponent } from '../../components/cash-balance-table/cash-balance-table.component';
import { CloseDailyShiftDialogComponent, CloseDailyShiftDialogData, CloseDailyShiftDialogResult } from '../../components/close-daily-shift-dialog/close-daily-shift-dialog.component';
import { UnclosedDailyShiftDialogComponent } from '../../components/unclosed-daily-shift-dialog/unclosed-daily-shift-dialog.component';
import {
  PosCustomerPickerDialogComponent,
  PosCustomerPickerDialogResult,
} from '../../components/pos-customer-picker-dialog/pos-customer-picker-dialog.component';
import {
  buildCollectPayload,
  isValidCollectCustomerId,
  resolvePosCollectCustomerId,
  buildCashBreakdownPayload,
  cashDenomKey,
  CASH_MXN_DENOMINATIONS,
  CASH_USD_DENOMINATIONS,
  CashDenominationCounts,
  collectAppliedDelta,
  collectAppliedTotal,
  collectCashShortfallMxn,
  collectCashShortfallUsd,
  collectChangeMxn,
  collectChangeUsd,
  collectChangeDisplay,
  displayCashChange,
  canDocumentOrderInUsd,
  posDocumentCurrencySplit,
  CollectPaymentMethod,
  collectPhoneDigits,
  defaultCollectForm,
  usdAmountCoveringMxn,
  parseOrderTotal,
  PosCollectForm,
  mixedSelectedCount,
  mixedRemainderMxn,
  mixedRemainderTarget,
  mixedSelectedParts,
  applyMixedRemainderToLast,
  fillMixedMethodWithRemainder,
  MixedPaymentType,
  MixedPartId,
  addMixedCardPayment,
  addMixedTransferPayment,
  enableMixedCard,
  enableMixedTransfer,
  disableMixedTransfer,
  removeMixedTransferPayment,
  setMixedTransferReference,
  disableMixedCard,
  removeMixedCardPayment,
  setMixedCardKind,
  setMixedCardReference,
  PosCardKind,
  MAX_MIXED_CARD_PAYMENTS,
  MAX_MIXED_TRANSFER_PAYMENTS,
  sumCashDenominations,
  syncCashFormFromReceived,
  validateCollectForm,
} from '../../utils/pos-collect.util';
import { isValidWalkInRfc, normalizeWalkInRfc } from '../../utils/walk-in-ticket.util';
import {
  CollectedSaleItem,
  CollectedSalesSummary,
  collectedByLabel,
  collectedSaleCustomerCompany,
  collectedSaleCustomerLabel,
  collectedSaleFolio,
  collectedSaleSellerLabel,
  collectedSaleTotal,
  paymentMethodLabel,
  posCustomerCompanySubtitle,
  posRegisteredCustomerLabel,
} from '../../models/pos-collected-sales.model';
import { PosSaleReceipt } from '../../models/pos-receipt.model';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { posCollectionCardRows, posCollectionTransferRows } from '../../models/pos-sale-collection.model';
import {
  POS_PRINTER_DIALOG_CONFIG,
  PosPrinterSettingsDialogComponent,
} from '../../components/pos-printer-settings-dialog/pos-printer-settings-dialog.component';
import {
  PosCollectPrintDialogComponent,
  PosCollectPrintDialogData,
} from '../../components/pos-collect-print-dialog/pos-collect-print-dialog.component';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { QuotationDetailDialogComponent } from '../../../quotations/components/quotation-detail-dialog/quotation-detail-dialog.component';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import {
  SalesOrderInvoiceStampDialogComponent,
  SalesOrderInvoiceStampDialogResult,
} from '../../../sales-orders/components/sales-order-invoice-stamp-dialog/sales-order-invoice-stamp-dialog.component';
import { SalesOrderService } from '../../../sales-orders/services/sales-order.service';
import {
  orderRouteRequired,
  showEstimatedDeliveryDate,
  showOrderRoute,
} from '../../../sales-orders/models/sales-order-creation-settings.model';
import { AssignClientRouteModalComponent } from '../../../customers/components/assign-client-route-modal/assign-client-route-modal.component';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { of, Subscription, timer } from 'rxjs';
import { catchError, map, retry, switchMap } from 'rxjs/operators';
import { PosCajaRecallNotice } from '../../services/pos.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { Customer } from '../../../customers/models/customer-group.model';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { CreditUsageBarComponent } from '../../../customers/components/credit-usage-bar/credit-usage-bar.component';
import { isCustomerCreditEnabled, unwrapCustomerPayload } from '../../../customers/utils/customer-credit.util';
import {
  amountInCreditCurrency,
  normalizeCreditCurrency,
} from '../../../customers/utils/credit-currency.util';
import { CustomerEditModalComponent } from '../../../customers/components/customer-edit-modal/customer-edit-modal.component';
import { CUSTOMER_FORM_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import {
  inferFiscalPersonTypeFromRfc,
  inferReceptorRegimen,
} from '../../../customers/utils/fiscal-person-type.util';
import { buildCustomerFiscalSnapshot } from '../../components/pos-checkout-confirm-dialog/pos-checkout-confirm-dialog.component';
import {
  CFDI_REGIMEN_RECEPTOR_OPTIONS,
  isLocalStampHost,
} from '../../../sales-orders/models/sales-order-electronic-invoice.model';

interface PendingSaleCustomer {
  id?: number;
  name?: string;
  lastname?: string;
  company_name?: string;
  fiscal_razon_social?: string;
  is_walk_in?: boolean;
  credit_enabled?: boolean;
}

interface PendingSale {
  id: string;
  kind?: 'sale' | 'advance';
  folio?: string;
  quotation_folio?: string | null;
  total?: number | string;
  currency?: string | null;
  exchange_rate?: number | string | null;
  /** Saldo real por cobrar (considera anticipos registrados en detalle OV). */
  amount_pending?: number | string;
  amount_paid?: number | string;
  created_at?: string;
  updated_at?: string;
  fiscal_configuration_id?: string;
  fiscal_configuration?: { id?: string; razon_social?: string; rfc?: string };
  customer?: PendingSaleCustomer;
  seller_user?: { first_name?: string; last_name?: string; pos_user_code?: number | null };
  terminal_user?: { first_name?: string; last_name?: string; pos_user_type?: string };
  walk_in_name?: string | null;
  walk_in_rfc?: string | null;
  for_shipping?: boolean | number | string | null;
}

type CustomerMode = 'walk_in' | 'registered';
type DashboardTab = 'pending' | 'collected' | 'shifts';


/** Venta abierta en el panel de cobro, recordada en la pestaña (sobrevive recargas y vistas). */
const CAJA_SELECTED_SALE_KEY = 'pos.caja.selectedSale';

function readRememberedCajaSale(): string | null {
  try {
    return sessionStorage.getItem(CAJA_SELECTED_SALE_KEY);
  } catch {
    return null;
  }
}

function rememberCajaSale(id: string | null): void {
  try {
    if (id) sessionStorage.setItem(CAJA_SELECTED_SALE_KEY, id);
    else sessionStorage.removeItem(CAJA_SELECTED_SALE_KEY);
  } catch {
    /* sin almacenamiento */
  }
}

@Component({
  selector: 'app-payment',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, CreditUsageBarComponent, SpinnerComponent, PosOverlayHostDirective, CashBalanceTableComponent],
  templateUrl: './payment.component.html',
  styleUrls: ['./payment.component.scss'],
})
export class PaymentComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('posRoot') posRootRef?: ElementRef<HTMLElement>;

  readonly Wallet = Wallet;
  readonly Maximize2 = Maximize2;
  readonly Minimize2 = Minimize2;
  readonly Search = Search;
  readonly User = User;
  readonly Store = Store;
  readonly ChevronRight = ChevronRight;
  readonly Banknote = Banknote;
  readonly CreditCard = CreditCard;
  readonly ArrowRightLeft = ArrowRightLeft;
  readonly Layers = Layers;
  readonly RefreshCw = RefreshCw;
  readonly Info = Info;
  shortcutsOpen = signal(false);
  private cajaWatchTimer: ReturnType<typeof setInterval> | null = null;
  private cajaRecallSub: Subscription | null = null;
  private readonly shownRecallIds = new Set<string>();
  private readonly ngZone = inject(NgZone);
  private ignoreCajaEject = false;
  private destroyed = false;
  private cashierDialogOpen = false;
  private cashierPrompted = false;
  private collectedBadgeTimer: ReturnType<typeof setTimeout> | null = null;
  collectedBadgeHold = signal<number | null>(null);
  collectedBadgePulse = signal(false);
  collectedBadgePop = signal(false);
  collectedBadgeDelta = signal(0);
  readonly Receipt = Receipt;
  readonly ChevronLeft = ChevronLeft;
  readonly Printer = Printer;
  readonly Hash = Hash;
  readonly Eye = Eye;
  readonly Landmark = Landmark;
  readonly Pencil = Pencil;
  readonly FileText = FileText;
  readonly X = X;
  readonly Undo2 = Undo2;
  readonly Plus = Plus;
  readonly AlertTriangle = AlertTriangle;
  readonly Truck = Truck;

  pendingSales = signal<PendingSale[]>([]);
  /** Folios que acaban de llegar, para marcar la carta. */
  arrivedIds = signal<string[]>([]);
  collectedSales = signal<CollectedSaleItem[]>([]);
  collectedSummary = signal<CollectedSalesSummary | null>(null);
  selectedSale = signal<PendingSale | null>(null);
  selectedCollectedSale = signal<CollectedSaleItem | null>(null);
  collectionDetail = signal<Record<string, unknown> | null>(null);
  loading = signal(false);
  loadingCollected = signal(false);
  loadingShiftDetail = signal(false);
  loadingCollectionDetail = signal(false);
  collecting = signal(false);
  shippingBusyId = signal<string | null>(null);
  returningToSales = signal(false);
  printingReceipt = signal(false);
  isFullscreen = signal(false);
  dashboardTab = signal<DashboardTab>('pending');
  searchFolio = signal('');
  searchCollectedFolio = signal('');
  queueKind = signal<'all' | 'advance' | 'sale'>('all');
  queueSeller = signal('');
  customerPanelOpen = signal(false);
  collectForm = signal<PosCollectForm>(defaultCollectForm(0));
  customerMode = signal<CustomerMode>('walk_in');
  selectedCustomerId = signal('');
  /** ID enviado en POST collect (legacy numérico o UUID). */
  selectedCollectCustomerId = signal<number | string | null>(null);
  selectedCustomerName = signal('Público en General');
  walkInName = signal('');
  walkInPhone = signal('');
  walkInTicketOpen = signal(false);
  walkInRfc = signal('');
  readonly walkInRfcInvalid = computed(() => this.customerMode() === 'walk_in' && !isValidWalkInRfc(this.walkInRfc()));
  selectedCustomerDetail = signal<Customer | null>(null);
  generateInvoice = signal(false);
  stampEnvironment = signal<'demo' | 'production' | null>(null);
  collectError = signal<string | null>(null);
  dailyUsdMxnRate = signal<number | null>(null);
  orderCurrencyChoice = signal<'MXN' | 'USD'>('MXN');
  cashBillCounts = signal<CashDenominationCounts>({});
  cashManualMxn = signal(0);
  cashManualUsd = signal(0);

  readonly cashMxnDenominations = CASH_MXN_DENOMINATIONS;
  readonly cashUsdDenominations = CASH_USD_DENOMINATIONS;
  /** Qué moneda se captura en efectivo. Ambas quedan aplicadas aunque se oculte un panel. */
  readonly cashCurrencyView = signal<'MXN' | 'USD' | 'both'>('both');

  readonly shift = computed(() => this.posState.dailyShift());
  readonly shiftOpen = computed(() => this.posState.shiftOpen());
  readonly hasOpenShiftRecord = computed(() => this.posState.hasOpenShiftRecord());
  readonly requiresPreviousClose = computed(() => this.posState.requiresPreviousClose());
  readonly shiftDrawer = computed(() => {
    const shift = this.shift();
    return shift ? this.buildCloseDailyShiftData(shift) : null;
  });
  private unclosedDialogRef: MatDialogRef<UnclosedDailyShiftDialogComponent> | null = null;

  readonly queueBoard = computed(() => {
    if (this.dashboardTab() === 'pending') return true;
    if (this.dashboardTab() === 'collected') return !this.selectedCollectedSale();
    return false;
  });

  readonly filteredPendingSales = computed(() => {
    const term = this.searchFolio().trim().toLowerCase();
    const kind = this.queueKind();
    const seller = this.queueSeller();
    return this.pendingSales().filter((sale) => {
      if (kind === 'advance' && sale.kind !== 'advance') return false;
      if (kind === 'sale' && sale.kind === 'advance') return false;
      if (seller && this.sellerLabel(sale) !== seller) return false;
      if (!term) return true;
      const folio = (sale.folio || '').toLowerCase();
      const sellerName = this.sellerLabel(sale).toLowerCase();
      const customer = this.customerLabel(sale).toLowerCase();
      const company = this.customerCompanyLabel(sale).toLowerCase();
      const rfc = (sale.walk_in_rfc || '').toLowerCase();
      return (
        folio.includes(term) ||
        sellerName.includes(term) ||
        customer.includes(term) ||
        company.includes(term) ||
        rfc.includes(term) ||
        sale.id.toLowerCase().includes(term)
      );
    });
  });

  readonly queueSellers = computed(() => {
    const names = new Set<string>();
    for (const sale of this.pendingSales()) {
      const label = this.sellerLabel(sale);
      if (label && label !== '—') names.add(label);
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'es'));
  });

  readonly filteredCollectedSales = computed(() => {
    const term = this.searchCollectedFolio().trim().toLowerCase();
    const list = this.collectedSales();
    if (!term) {
      return list;
    }
    return list.filter((item) => {
      const folio = collectedSaleFolio(item).toLowerCase();
      const customer = collectedSaleCustomerLabel(item).toLowerCase();
      const company = collectedSaleCustomerCompany(item).toLowerCase();
      const method = paymentMethodLabel(item.payment?.payment_method).toLowerCase();
      return folio.includes(term) || customer.includes(term) || company.includes(term) || method.includes(term);
    });
  });

  readonly collectedBadgeVisible = computed(() => {
    const hold = this.collectedBadgeHold();
    if (hold != null) return hold;
    return this.collectedCountNow();
  });

  readonly collectedSummaryLabel = computed(() => {
    const summary = this.collectedSummary();
    const count = summary?.count ?? this.collectedSales().length;
    const total = formatPosMoney(summary?.total_mxn ?? 0);
    const credit = Number(summary?.credit_mxn ?? 0);
    if (credit > 0) {
      return `${count} cobrada${count === 1 ? '' : 's'} · ${total} · Crédito ${formatPosMoney(credit)}`;
    }
    return `${count} cobrada${count === 1 ? '' : 's'} · ${total}`;
  });

  readonly pendingEmptyMessage = computed(() => {
    if (
      this.pendingSales().length > 0 &&
      (this.queueKind() !== 'all' || !!this.queueSeller() || !!this.searchFolio().trim())
    ) {
      return 'Ningún recibo coincide con los filtros.';
    }
    const collectedCount = this.collectedSummary()?.count ?? this.collectedSales().length;
    if (collectedCount > 0) {
      return `No hay ventas por cobrar. Ya hay ${collectedCount} orden(es) cobrada(s) en este corte — revisa la pestaña Órdenes cobradas.`;
    }

    const shift = this.shift();
    const shiftTotal = shift ? dailyShiftSalesTotal(shift) : 0;
    if (shiftTotal > 0) {
      return 'El corte muestra ventas registradas, pero ninguna aparece por cobrar. Si vienen de Ventas en cola, se asignan al abrir el corte del día.';
    }

    return 'No hay ventas pendientes de cobro.';
  });

  /** Monto a cobrar en POS (saldo pendiente, no necesariamente el total original). */
  readonly orderTotal = computed(() => this.amountPending(this.selectedSale()));

  readonly appliedTotal = computed(() => collectAppliedTotal(this.collectForm()));

  readonly changeMxn = computed(() => collectChangeMxn(this.collectForm(), this.orderTotal()));

  readonly changeUsd = computed(() => collectChangeUsd(this.collectForm(), this.orderTotal()));

  readonly changeDisplay = computed(() =>
    collectChangeDisplay(this.collectForm(), this.orderTotal())
  );

  readonly cashShortfallMxn = computed(() => collectCashShortfallMxn(this.collectForm(), this.orderTotal()));

  readonly cashShortfallUsd = computed(() =>
    collectCashShortfallUsd(this.collectForm(), this.orderTotal())
  );

  readonly appliedDelta = computed(() => collectAppliedDelta(this.collectForm(), this.orderTotal()));
  /** A crédito siempre se puede elegir la moneda; en otros métodos, solo si el pago en USD es mayor. */
  readonly canChooseUsdOrder = computed(
    () =>
      this.collectForm().paymentMethod === 'credit' ||
      canDocumentOrderInUsd(this.collectForm(), this.orderTotal()),
  );
  readonly hasUsdPayment = computed(
    () => posDocumentCurrencySplit(this.collectForm(), this.orderTotal()).usdAppliedMxn > 0.009,
  );
  readonly documentCurrency = computed<'MXN' | 'USD'>(() =>
    this.canChooseUsdOrder() && this.orderCurrencyChoice() === 'USD' ? 'USD' : 'MXN',
  );

  readonly mixedRemainder = computed(() => mixedRemainderMxn(this.collectForm(), this.orderTotal()));

  readonly mixedAutoTarget = computed(() => mixedRemainderTarget(this.collectForm()));

  readonly amountsOk = computed(() => {
    const form = this.collectForm();
    const total = this.orderTotal();
    if (form.paymentMethod === 'credit') {
      const charge = this.creditOrderCharge().amount;
      if (charge == null || total <= 0) {
        return false;
      }
      if (this.allowCreditExceed()) {
        return true;
      }
      return this.creditAvailable() + 0.01 >= charge;
    }
    return validateCollectForm(form, total) === null;
  });

  readonly showCreditTab = computed(() => {
    if (this.selectedSale()?.kind === 'advance') {
      return false;
    }
    if (this.customerMode() !== 'registered') {
      return false;
    }
    if (this.selectedSale()?.customer?.credit_enabled === true) {
      return true;
    }
    return isCustomerCreditEnabled(this.selectedCustomerDetail());
  });

  readonly saleCreditRazonSocial = computed(() => {
    const sale = this.selectedSale();
    const fromSale = sale?.fiscal_configuration?.razon_social?.trim();
    if (fromSale) {
      return fromSale;
    }
    const fiscalId = this.saleFiscalConfigurationId();
    const match = this.selectedCustomerDetail()?.credits?.find(
      (item) => String(item.fiscal_configuration_id) === String(fiscalId)
    );
    return match?.razon_social?.trim() || '';
  });

  readonly creditAvailable = computed(() => Number(this.selectedCustomerDetail()?.credit_available ?? 0));

  readonly creditCurrency = computed(() =>
    normalizeCreditCurrency(this.selectedCustomerDetail()?.credit_currency),
  );

  /** Saldo de la orden expresado en la moneda de la línea de crédito. */
  readonly creditOrderCharge = computed(() => {
    const sale = this.selectedSale();
    // Los importes de la orden siempre están en MXN; la moneda de la orden solo define el documento.
    const orderCurrency = 'MXN' as const;
    const creditCurrency = this.creditCurrency();
    const orderRate = Number(sale?.exchange_rate);
    const dailyRate = Number(this.collectForm().usdExchangeRate);
    const rate = orderRate > 0 ? orderRate : dailyRate;
    return {
      ...amountInCreditCurrency({
        amount: this.orderTotal(),
        orderCurrency,
        creditCurrency,
        exchangeRate: orderCurrency === creditCurrency ? null : rate,
      }),
      rate: orderCurrency === creditCurrency ? null : rate > 0 ? rate : null,
      orderCurrency,
    };
  });

  readonly allowCreditExceed = computed(() =>
    this.selectedCustomerDetail()?.allow_credit_exceed === true,
  );

  readonly canReturnToSales = computed(() =>
    this.authService.hasPermission(POS_PERMISSIONS.returnToSales) ||
    this.authService.hasPermission(POS_PERMISSIONS.viewSales) ||
    this.authService.hasPermission(POS_PERMISSIONS.createSale) ||
    this.authService.hasPermission('pos:Create') ||
    this.authService.hasPermission('pos:Update') ||
    this.authService.hasPermission('PosShift:Read') ||
    this.authService.hasPermission('PosShift:Update')
  );

  readonly fiscalReadyForInvoice = computed(() => this.selectedCustomerDetail()?.fiscal_ready_for_invoice === true);

  readonly showInvoiceSwitch = computed(
    () => this.customerMode() === 'registered' && this.selectedSale()?.kind !== 'advance',
  );

  isAdvanceSale(sale?: PendingSale | null): boolean {
    return (sale ?? this.selectedSale())?.kind === 'advance';
  }

  readonly advanceFiscal = computed(() => {
    if (!this.isAdvanceSale()) return null;
    const customer = this.selectedCustomerDetail();
    return customer ? buildCustomerFiscalSnapshot(customer) : null;
  });

  readonly advanceFiscalWarning = computed(() => {
    if (!this.isAdvanceSale()) return null;
    const customer = this.selectedCustomerDetail();
    if (!customer) return null;
    const rfc = String(customer.fiscal_rfc ?? '').replace(/[\s-]/g, '').toUpperCase();
    const stored = String(customer.fiscal_person_type ?? '').trim().toLowerCase();
    const inferred = inferFiscalPersonTypeFromRfc(rfc);
    if (!inferred || (stored !== 'fisica' && stored !== 'moral') || inferred === stored) {
      return null;
    }
    const regimen = inferReceptorRegimen(rfc, stored);
    return `El RFC es de persona ${inferred}. En catálogo está como ${stored}. El CFDI usará régimen ${regimen}.`;
  });

  advanceRegimenLabel(): string {
    const code = this.advanceFiscal()?.regimen ?? '';
    return CFDI_REGIMEN_RECEPTOR_OPTIONS.find((option) => option.id === code)?.name ?? code;
  }

  isRegimenCollectError(): boolean {
    const message = this.collectError() ?? '';
    return /régimen|regimen|persona moral|persona física/i.test(message);
  }

  readonly invoiceSwitchDisabled = computed(
    () => !this.stampEnvironment() || !this.fiscalReadyForInvoice(),
  );

  private readonly sidebar = inject(SidebarService);

  constructor(
    private posService: POSService,
    public posState: PosStateService,
    private authService: AuthService,
    private route: ActivatedRoute,
    private router: Router,
    private toast: ToastService,
    private dialog: MatDialog,
    private exchangeRateService: ExchangeRateService,
    private customerService: CustomerService,
    private salesOrderService: SalesOrderService,
    private fiscalConfigService: FiscalConfigurationService,
    private posBranchSession: PosBranchSessionService
  ) {}

  private preselectOrderId = signal<string | null>(null);

  ngOnInit(): void {
    this.sidebar.enterPosWorkbench('caja');
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.startCajaRecallStream();
    this.loadDailyExchangeRate();
    const orderId = this.route.snapshot.queryParamMap.get('orderId');
    if (orderId) {
      this.preselectOrderId.set(orderId);
    }
  }

  ngAfterViewInit(): void {
    this.posBranchSession.ensureSelected().subscribe({
      next: (ok) => {
        if (ok) {
          this.refreshDailyShift();
        }
      },
      error: (error) => this.toast.error(mapPosApiErrorMessage(error.error?.message)),
    });
  }

  ngOnDestroy(): void {
    this.sidebar.leavePosWorkbench('caja');
    this.destroyed = true;
    this.clearCollectedBadgeTimer();
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    const current = this.selectedSale();
    this.cajaRecallSub?.unsubscribe();
    this.cajaRecallSub = null;
    this.stopCajaWatch();
    if (current) {
      this.releaseCajaPresence(current);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onCajaKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.selectedSale() && !this.dialog.openDialogs.length && !this.collecting()) {
      event.preventDefault();
      this.clearSelectedSale();
      return;
    }
    // Móvil: el detalle de una cobrada es hoja lateral; Esc la cierra (en escritorio no cambia nada).
    if (
      event.key === 'Escape' &&
      this.selectedCollectedSale() &&
      !this.dialog.openDialogs.length &&
      window.matchMedia('(max-width: 1023px)').matches
    ) {
      event.preventDefault();
      this.clearSelectedCollected();
      return;
    }
    if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.code !== 'KeyQ') {
      return;
    }
    event.preventDefault();
    if (this.dialog.openDialogs.length) {
      return;
    }
    this.openFolios();
  }

  openFolios(): void {
    const branchId = this.authService.getBillingBranchId();
    const fiscalId = this.posState.fiscalConfigurationId() || this.authService.getFiscalConfigurationId();
    if (!branchId || !fiscalId) {
      this.toast.error('Falta la sucursal o la razón social de la sesión.');
      return;
    }
    this.dialog.open(PosFoliosDialogComponent, {
      width: '760px',
      maxWidth: '96vw',
      maxHeight: '90vh',
      panelClass: 'pos-dialog-panel',
      autoFocus: 'first-tabbable',
      data: {
        mode: 'caja',
        branchId,
        branchLabel: this.branchLabel(),
        fiscalConfigurationId: fiscalId,
        hasOpenShift: this.posState.hasOpenShiftRecord(),
        slots: [],
        onAbonoRecorded: () => this.refreshFromHeader(),
      },
    });
  }

  terminalLabel(): string {
    const email = this.authService.user_info?.email ?? '';
    return email.split('@')[0] || 'Caja';
  }

  changeCashier(): void {
    this.openCashierCodeDialog();
  }

  openCashierCodeDialog(onReady?: (cashierId: string) => void): void {
    if (this.cashierDialogOpen) {
      return;
    }
    this.cashierDialogOpen = true;
    const dialogRef = this.dialog.open(SellerCodeDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      disableClose: !this.posState.cashier(),
      panelClass: 'pos-dialog-panel',
      data: {
        title: 'Código de caja',
        subtitle: 'Ingresa tu código para cobrar. Puede ser de caja o de ventas.',
      },
    });

    dialogRef.afterClosed().subscribe((code: number | undefined) => {
      this.cashierDialogOpen = false;
      if (code == null) {
        return;
      }
      this.posService.validateCashierCode(code).subscribe({
        next: (response) => {
          if (!response.cashier?.id) {
            this.toast.error('No se pudo identificar a quien cobra');
            this.openCashierCodeDialog(onReady);
            return;
          }
          this.posState.setCashier(response.cashier);
          this.toast.success(`Cajero: ${this.posState.cashierDisplayName()}`, { duration: 3000 });
          onReady?.(response.cashier.id);
        },
        error: (error) => {
          this.toast.error(mapPosApiErrorMessage(error.error?.message));
          this.openCashierCodeDialog(onReady);
        },
      });
    });
  }

  private maybePromptCashier(): void {
    if (this.cashierPrompted || this.posState.cashier() || this.cashierDialogOpen || this.destroyed) {
      return;
    }
    this.cashierPrompted = true;
    this.openCashierCodeDialog();
  }

  private ensureCashier(run: (cashierId: string) => void): void {
    const current = this.posState.cashier();
    if (current?.id) {
      run(current.id);
      return;
    }
    this.openCashierCodeDialog(run);
  }

  branchLabel(): string {
    return this.posBranchSession.label();
  }

  canSwitchBranch(): boolean {
    return this.posBranchSession.canSwitch();
  }

  changeBranch(): void {
    this.posBranchSession.pickBranch({ required: false }).subscribe({
      next: (branchId) => {
        if (!branchId) {
          return;
        }
        const fiscal = this.authService.getFiscalConfigurationId();
        if (fiscal) {
          this.posState.fiscalConfigurationId.set(fiscal);
        }
        this.posState.setDailyShift(null);
        this.refreshDailyShift(true, branchId);
      },
      error: (error) =>
        this.toast.error(
          mapPosApiErrorMessage(resolveHttpErrorMessage(error, 'No se pudo cambiar la sucursal'))
        ),
    });
  }

  private notifyBranchSwitchResult(todayShiftOpen: boolean, previousClose: boolean): void {
    const name = this.posBranchSession.label();
    if (previousClose) {
      this.toast.info(`${name}: hay un corte de otro día. Ciérralo antes de abrir el de hoy.`);
      return;
    }
    if (todayShiftOpen) {
      this.toast.success(`${name}: corte abierto.`);
      return;
    }
    this.toast.info(`${name}: sin corte. Ábrelo aquí para cobrar, o las ventas quedan en cola.`);
  }

  refreshDailyShift(afterBranchSwitch = false, billingBranchId?: string | null): void {
    const branchId = billingBranchId ?? this.authService.getBillingBranchId();
    this.posState.checkingShift.set(true);
    this.posService.getCurrentDailyShift(branchId).subscribe({
      next: (response) => {
        const openShift = this.posState.applyCurrentDailyShift(response, branchId);
        this.applyUsdExchangeRateFromShift(response.usd_exchange_rate);
        this.posState.checkingShift.set(false);
        if (openShift) {
          this.loadPendingSales();
          this.loadCollectedSales();
          this.loadShiftDetail();
        } else {
          this.pendingSales.set([]);
          this.collectedSales.set([]);
          this.collectedSummary.set(null);
        }
        if (afterBranchSwitch) {
          this.notifyBranchSwitchResult(
            this.posState.shiftOpen(),
            this.posState.requiresPreviousClose()
          );
        }
        this.promptUnclosedShiftIfNeeded();
      },
      error: (error) => {
        this.posState.checkingShift.set(false);
        if (!this.posState.hasOpenShiftRecord()) {
          this.posState.setDailyShift(null);
        }
        if (error?.status !== 404) {
          this.toast.error(mapPosApiErrorMessage(error.error?.message));
        }
        this.maybePromptCashier();
      },
    });
  }

  private promptUnclosedShiftIfNeeded(): void {
    const alert = this.posState.unclosedShiftAlert();
    if (!alert) {
      this.unclosedDialogRef?.close();
      this.unclosedDialogRef = null;
      this.maybePromptCashier();
      return;
    }

    const openAlertId = this.unclosedDialogRef?.componentInstance?.data?.alert?.daily_shift_id;
    if (this.unclosedDialogRef && openAlertId === alert.daily_shift_id) {
      return;
    }

    this.unclosedDialogRef?.close();
    this.unclosedDialogRef = this.dialog.open(UnclosedDailyShiftDialogComponent, {
      width: '440px',
      maxWidth: '95vw',
      disableClose: true,
      panelClass: 'pos-dialog-panel',
      autoFocus: false,
      data: {
        mode: 'cobranza',
        alert,
        onCloseShift: () => this.closeDailyShift(),
      },
    });
    const unclosedRef = this.unclosedDialogRef;
    unclosedRef.afterClosed().subscribe(() => {
      if (this.unclosedDialogRef === unclosedRef) {
        this.unclosedDialogRef = null;
      }
      this.maybePromptCashier();
    });
  }

  openDailyShift(): void {
    if (this.posState.requiresPreviousClose()) {
      this.promptUnclosedShiftIfNeeded();
      this.toast.info('Cierra el corte de ayer antes de abrir el de hoy.');
      return;
    }
    const dialogRef = this.dialog.open(OpenDailyShiftDialogComponent, {
      width: '420px',
      maxWidth: '95vw',
      disableClose: true,
      panelClass: 'pos-dialog-panel',
    });

    dialogRef.afterClosed().subscribe((result: OpenDailyShiftDialogResult | undefined) => {
      if (!result) {
        return;
      }
      this.posService.openDailyShift(result).subscribe({
        next: (response) => {
          this.posState.setDailyShift(response.daily_shift);
          const assigned = response.queued_sales_assigned ?? 0;
          if (assigned > 0) {
            this.toast.success(`Corte abierto. Se asignaron ${assigned} órdenes de cola.`, {
              duration: 5000,
            });
            this.toast.info(`Tienes ${assigned} órdenes por cobrar`, { duration: 5000 });
          } else {
            this.toast.success(response.message || 'Corte del día abierto');
          }
          this.loadPendingSales();
          this.loadCollectedSales();
        },
        error: (error) => this.toast.error(mapPosApiErrorMessage(error.error?.message)),
      });
    });
  }

  setDashboardTab(tab: DashboardTab): void {
    this.dashboardTab.set(tab);
    if (tab === 'pending') {
      this.selectedCollectedSale.set(null);
      this.collectionDetail.set(null);
      return;
    }
    if (tab === 'collected') {
      this.selectedSale.set(null);
      this.collectError.set(null);
      this.loadCollectedSales();
      return;
    }
    this.selectedSale.set(null);
    this.selectedCollectedSale.set(null);
    this.collectionDetail.set(null);
    this.collectError.set(null);
    this.loadShiftDetail();
    this.loadCollectedSales();
  }

  loadShiftDetail(): void {
    const shiftId = this.shift()?.id;
    if (!shiftId || !this.posState.hasOpenShiftRecord()) {
      return;
    }
    this.loadingShiftDetail.set(true);
    this.posService.getDailyShift(shiftId).subscribe({
      next: (detail) => {
        this.posState.setDailyShift(detail);
        this.loadingShiftDetail.set(false);
      },
      error: (error) => {
        this.loadingShiftDetail.set(false);
        this.toast.error(mapPosApiErrorMessage(error.error?.message));
      },
    });
  }

  loadCollectedSales(): void {
    if (!this.posState.hasOpenShiftRecord()) {
      this.collectedSales.set([]);
      this.collectedSummary.set(null);
      return;
    }
    this.loadingCollected.set(true);
    const shiftId = this.shift()?.id;
    this.posService.getCollectedSales(shiftId ? { daily_shift_id: shiftId } : undefined).subscribe({
      next: (response) => {
        this.collectedSales.set(response.collected_sales ?? []);
        this.collectedSummary.set(response.summary);
        this.loadingCollected.set(false);
      },
      error: (error) => {
        this.loadingCollected.set(false);
        this.toast.error(mapPosApiErrorMessage(error.error?.message));
      },
    });
  }

  selectCollectedSale(item: CollectedSaleItem): void {
    this.selectedCollectedSale.set(item);
    this.collectionDetail.set(null);
    const orderId = item.sales_order?.id;
    if (!orderId) {
      return;
    }
    this.loadingCollectionDetail.set(true);
    this.posService.getSaleCollection(orderId).subscribe({
      next: (detail) => {
        this.collectionDetail.set((detail ?? {}) as Record<string, unknown>);
        this.loadingCollectionDetail.set(false);
      },
      error: (error) => {
        this.loadingCollectionDetail.set(false);
        this.toast.error(mapPosApiErrorMessage(error.error?.message));
      },
    });
  }

  clearSelectedCollected(): void {
    this.selectedCollectedSale.set(null);
    this.collectionDetail.set(null);
  }

  refreshListPanel(): void {
    if (this.dashboardTab() === 'collected') {
      this.loadCollectedSales();
      return;
    }
    if (this.dashboardTab() === 'shifts') {
      this.loadShiftDetail();
      this.loadCollectedSales();
      return;
    }
    this.loadPendingSales();
  }

  refreshFromHeader(): void {
    if (this.posState.checkingShift()) {
      return;
    }
    this.refreshDailyShift();
  }

  openPartialShift(): void {
    this.ensureCashier(() => this.openPartialShiftDialog());
  }

  private openPartialShiftDialog(): void {
    const shift = this.shift();
    if (!shift?.id) {
      return;
    }

    const dialogRef = this.dialog.open(PartialShiftDialogComponent, {
      width: '560px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      disableClose: true,
      panelClass: 'pos-dialog-panel',
      data: {
        dailyShiftId: shift.id,
        entries: this.shiftSegment(shift, null)?.entries ?? [],
        usdRate: this.shiftUsdRate(shift),
      },
    });

    dialogRef.afterClosed().subscribe((result: PartialShiftDialogResult | undefined) => {
      if (!result) {
        return;
      }
      this.posService.createPartialShift(shift.id, {
        ...result,
        performed_by_user_id: this.posState.cashier()?.id,
      }).subscribe({
        next: () => {
          this.toast.success('Corte parcial registrado');
          this.setDashboardTab('shifts');
          this.loadShiftDetail();
        },
        error: (error) => this.toast.error(mapPosApiErrorMessage(error.error?.message)),
      });
    });
  }

  /** Salida de dinero (Gasto / Vale con comentario). Sin autorización; resta del saldo. */
  openCashOutflow(): void {
    this.ensureCashier(() => {
      const shift = this.shift();
      if (!shift?.id) {
        return;
      }
      const balance = shift.cash_balance;
      const drawer = this.shiftDrawer();
      const dialogRef = this.dialog.open(CashOutflowDialogComponent, {
        width: '440px',
        maxWidth: '95vw',
        maxHeight: '90vh',
        disableClose: true,
        panelClass: 'pos-dialog-panel',
        data: {
          balanceMxn: balance?.mxn ?? (drawer ? (drawer.expectedCashMxn ?? 0) - drawer.openingCashMxn : 0),
          balanceUsd: balance?.usd ?? (drawer ? (drawer.expectedCashUsd ?? 0) - drawer.openingCashUsd : 0),
        },
      });
      dialogRef.afterClosed().subscribe((result: CashOutflowDialogResult | undefined) => {
        if (!result) {
          return;
        }
        this.posService.createCashOutflow(shift.id, result).subscribe({
          next: () => {
            this.toast.success(`Salida registrada: ${result.reason === 'voucher' ? 'Vale' : 'Gasto'}`);
            this.setDashboardTab('shifts');
            this.loadShiftDetail();
          },
          error: (error) => this.toast.error(mapPosApiErrorMessage(error.error?.message)),
        });
      });
    });
  }

  /** Tramo del corte: lo que recogió el parcial N, o lo que sigue en caja (`null`). */
  shiftSegment(shift: PosDailyShiftDetail, partialNumber: number | null): PosLedgerSegment | null {
    return shift.segments?.find((segment) => segment.partial_number === partialNumber) ?? null;
  }

  shiftUsdRate(shift: PosDailyShiftDetail): number | null {
    const rate = Number(shift.usd_exchange_rate ?? this.collectForm().usdExchangeRate ?? 0);
    return rate > 0 ? rate : null;
  }

  mixedMoney(mxn: unknown, usd: unknown): string {
    return formatPosMixed(mxn, usd);
  }

  usdMoney(value: unknown): string {
    return formatPosUsd(value);
  }

  shiftFundLabel(shift: PosDailyShiftDetail): string {
    return formatPosMixed(shift.opening_cash_mxn, shift.opening_cash_usd);
  }

  /** Saldo de caja sin fondo, en pesos (USD al tipo de cambio). */
  shiftBalanceLabel(shift: PosDailyShiftDetail): string {
    if (shift.cash_balance) {
      return formatPosMoney(shift.cash_balance.total_in_mxn);
    }
    const drawer = this.shiftDrawer();
    return drawer ? formatPosMoney((drawer.expectedCashMxn ?? 0) - drawer.openingCashMxn) : '—';
  }

  partialNumberOf(partial: PosDailyShiftPartial, index: number): number {
    return Number(partial.partial_number ?? this.resolvePartialShiftSequence(partial, index));
  }

  entryKindLabel(kind: string): string {
    return kind === 'abono' ? 'Abono' : kind === 'advance' ? 'Anticipo' : 'Cobro';
  }

  closeDailyShift(): void {
    const shift = this.shift();
    if (!shift?.id) {
      return;
    }

    const dialogRef = this.dialog.open(CloseDailyShiftDialogComponent, {
      width: '600px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      disableClose: true,
      panelClass: 'pos-dialog-panel',
      data: this.buildCloseDailyShiftData(shift),
    });

    dialogRef.afterClosed().subscribe((result: CloseDailyShiftDialogResult | undefined) => {
      if (!result) {
        return;
      }
      this.posService.closeDailyShift(shift.id, result).subscribe({
        next: (closed) => {
          this.posState.setUnclosedShiftAlert(null);
          this.unclosedDialogRef?.close();
          this.unclosedDialogRef = null;
          this.posState.setDailyShift(null);
          this.pendingSales.set([]);
          this.selectedSale.set(null);
          this.toast.success(this.closeShiftResultMessage(closed));
          this.refreshDailyShift();
        },
        error: (error) => this.toast.error(mapPosApiErrorMessage(error.error?.message)),
      });
    });
  }

  private buildCloseDailyShiftData(shift: PosDailyShiftDetail): CloseDailyShiftDialogData {
    const drawer = shift.cash_drawer;
    const summary = this.collectedSummary();
    const openingMxn = parsePosMoney(drawer?.opening_cash_mxn ?? shift.opening_cash_mxn);
    const openingUsd = parsePosMoney(drawer?.opening_cash_usd ?? shift.opening_cash_usd);
    const advances = shift.advance_payments ?? [];
    const advanceOf = (method: string) =>
      advances
        .filter((row) => row.payment_method === method)
        .reduce((sum, row) => sum + parsePosMoney(row.amount_mxn), 0);
    const advanceCashMxn = advanceOf('cash');
    const useDrawer = drawer != null;
    const collectedCashMxn = useDrawer
      ? parsePosMoney(drawer.collected_cash_mxn)
      : parsePosMoney(summary?.cash_mxn) + advanceCashMxn;
    const collectedCashUsd = useDrawer
      ? parsePosMoney(drawer.collected_cash_usd)
      : parsePosMoney(summary?.cash_usd);
    const removedMxn = parsePosMoney(drawer?.removed_total_mxn ?? dailyShiftRemovedTotal(shift));
    const removedUsd = parsePosMoney(drawer?.removed_total_usd ?? shift.totals?.removed_total_usd);
    const outflowMxn = parsePosMoney(drawer?.outflow_total_mxn);
    const outflowUsd = parsePosMoney(drawer?.outflow_total_usd);
    return {
      shiftDate: shift.shift_date,
      branchLabel: this.branchLabel(),
      openingCashMxn: openingMxn,
      openingCashUsd: openingUsd,
      collectedCashMxn,
      collectedCashUsd,
      advanceCashMxn,
      collectedTransferMxn: useDrawer
        ? parsePosMoney(drawer.collected_transfer_mxn)
        : parsePosMoney(summary?.transfer_mxn) + advanceOf('transfer'),
      collectedCardMxn: useDrawer
        ? parsePosMoney(drawer.collected_card_mxn)
        : parsePosMoney(summary?.card_mxn) + advanceOf('card'),
      collectedCheckMxn: useDrawer
        ? parsePosMoney(drawer.collected_check_mxn)
        : parsePosMoney(summary?.check_mxn) + advanceOf('check'),
      collectedCheckUsd: useDrawer
        ? parsePosMoney(drawer.collected_check_usd)
        : parsePosMoney(summary?.check_usd),
      collectedCreditMxn: parsePosMoney(summary?.credit_mxn ?? drawer?.collected_credit_mxn),
      removedMxn,
      removedUsd,
      outflowMxn,
      outflowUsd,
      usdRate: this.shiftUsdRate(shift),
      expectedCashMxn: expectedCashInDrawer(openingMxn, collectedCashMxn, removedMxn + outflowMxn),
      expectedCashUsd: expectedCashInDrawer(openingUsd, collectedCashUsd, removedUsd + outflowUsd),
      partialCount: this.shiftPartialCount(shift),
      pendingCount: this.pendingSales().length,
      isHistorical: this.posState.requiresPreviousClose(),
    };
  }

  private closeShiftResultMessage(shift: PosDailyShiftDetail): string {
    const diff = parsePosMoney(shift.cash_drawer?.cash_difference_mxn);
    if (diff > 0.009) {
      return `Corte cerrado. Sobrante ${formatPosMoney(diff)}.`;
    }
    if (diff < -0.009) {
      return `Corte cerrado. Faltante ${formatPosMoney(Math.abs(diff))}.`;
    }
    return 'Corte cerrado. La caja cuadra.';
  }

  loadPendingSales(options?: { quiet?: boolean }): void {
    if (!options?.quiet) {
      this.loading.set(true);
    }
    this.posService.getPendingSales().subscribe({
      next: ({ pending_sales }) => {
        const list = this.newestFirst((pending_sales ?? []) as PendingSale[]);
        this.pendingSales.set(list);
        const selected = this.selectedSale();
        if (selected && !list.some((sale) => sale.id === selected.id)) {
          this.selectedSale.set(null);
        }
        const preselect = this.preselectOrderId();
        if (preselect) {
          const match = list.find((s) => s.id === preselect);
          if (match) {
            this.selectSale(match);
          }
          this.preselectOrderId.set(null);
        } else if (!this.selectedSale()) {
          // La venta que estaba abierta antes de recargar o cambiar de vista vuelve a abrirse
          // si sigue pendiente; si ya se cobró o regresó, se olvida.
          const remembered = readRememberedCajaSale();
          if (remembered) {
            const match = list.find((s) => s.id === remembered);
            if (match) {
              this.selectSale(match);
            } else {
              rememberCajaSale(null);
            }
          }
        }
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.toast.error(mapPosApiErrorMessage(error.error?.message));
      },
    });
  }

  isForShipping(value: unknown): boolean {
    return value === true || value === 1 || value === '1';
  }

  togglePendingShipping(event: Event, sale: PendingSale): void {
    event.preventDefault();
    event.stopPropagation();
    if (sale.kind === 'advance' || !sale.id || this.shippingBusyId()) return;
    this.applyShippingFlag(sale.id, !this.isForShipping(sale.for_shipping));
  }

  toggleCollectedShipping(event: Event, orderId?: string | null, current?: unknown): void {
    event.preventDefault();
    event.stopPropagation();
    if (!orderId || this.shippingBusyId()) return;
    this.applyShippingFlag(orderId, !this.isForShipping(current));
  }

  private applyShippingFlag(orderId: string, next: boolean): void {
    if (!next) {
      this.patchShipping(orderId, false, { estimated_delivery_date: null, route_id: null });
      return;
    }
    this.salesOrderService.getCreationSettings().subscribe((settings) => {
      const date = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Tijuana',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      const needsRoute = orderRouteRequired(settings.fields, settings.routes_enabled, true);
      const sendDate = showEstimatedDeliveryDate(settings.fields, true) ? date : null;
      if (needsRoute || showOrderRoute(settings.fields, settings.routes_enabled, true)) {
        this.dialog
          .open(AssignClientRouteModalComponent, {
            width: '460px',
            maxWidth: '95vw',
            data: { routes: settings.routes, saveAsDefault: false },
          })
          .afterClosed()
          .subscribe((result) => {
            if (needsRoute && !result?.route_id) return;
            this.patchShipping(orderId, true, {
              estimated_delivery_date: sendDate,
              route_id: result?.route_id || null,
            });
          });
        return;
      }
      this.patchShipping(orderId, true, { estimated_delivery_date: sendDate });
    });
  }

  private patchShipping(
    orderId: string,
    next: boolean,
    extras?: { estimated_delivery_date?: string | null; route_id?: string | null },
  ): void {
    this.shippingBusyId.set(orderId);
    this.salesOrderService.setForShipping(orderId, next, extras).subscribe({
      next: () => {
        this.shippingBusyId.set(null);
        this.pendingSales.update((list) =>
          list.map((item) => (item.id === orderId ? { ...item, for_shipping: next } : item)),
        );
        const selected = this.selectedSale();
        if (selected?.id === orderId) {
          this.selectedSale.set({ ...selected, for_shipping: next });
        }
        this.collectedSales.update((list) =>
          list.map((item) =>
            item.sales_order?.id === orderId
              ? { ...item, sales_order: { ...item.sales_order, for_shipping: next } }
              : item,
          ),
        );
        const collected = this.selectedCollectedSale();
        if (collected?.sales_order?.id === orderId) {
          this.selectedCollectedSale.set({
            ...collected,
            sales_order: { ...collected.sales_order, for_shipping: next },
          });
        }
        this.toast.success(next ? 'Marcada para envío' : 'Ya no es para envío');
      },
      error: (error) => {
        this.shippingBusyId.set(null);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo cambiar el envío'));
      },
    });
  }

  selectSale(sale: PendingSale): void {
    const previous = this.selectedSale();
    if (previous?.id && previous.id !== sale.id) {
      this.releaseCajaPresence(previous);
    }
    this.dashboardTab.set('pending');
    this.selectedCollectedSale.set(null);
    this.collectionDetail.set(null);
    this.selectedSale.set(sale);
    rememberCajaSale(sale.id);
    this.stampEnvironment.set(null);
    this.orderCurrencyChoice.set('MXN');
    this.collectError.set(null);
    const total = this.amountPending(sale);
    this.cashBillCounts.set({});
    this.cashManualMxn.set(0);
    this.cashManualUsd.set(0);
    this.collectForm.set(this.buildCollectFormForTotal(total));
    this.initCustomerFromSale(sale);
    this.startCajaWatch(sale);
  }

  /** Ojo de la cola de caja: en ventas abre la orden; en anticipos, la cotización (su id es el de la cotización). */
  openPendingDetail(event: Event, sale: PendingSale): void {
    if (sale.kind !== 'advance') {
      this.openSaleDetail(event, sale.id);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!sale.id) return;
    this.dialog.open(QuotationDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { quotationId: sale.id },
    });
  }

  openSaleDetail(event: Event, orderId?: string | null): void {
    event.preventDefault();
    event.stopPropagation();
    if (!orderId) {
      return;
    }
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId },
    });
  }

  clearSelectedSale(): void {
    rememberCajaSale(null);
    const current = this.selectedSale();
    this.stopCajaWatch();
    if (current) {
      this.releaseCajaPresence(current);
    }
    this.selectedSale.set(null);
    this.collectError.set(null);
  }

  setPaymentMethod(method: CollectPaymentMethod): void {
    const total = this.orderTotal();
    this.collectForm.update((form) => {
      const next = { ...form, paymentMethod: method };
      if (method === 'cash') {
        this.cashBillCounts.set({});
        this.cashManualMxn.set(0);
        this.cashManualUsd.set(0);
        next.amountCashMxn = total;
        next.amountCashUsd = 0;
        next.receivedCashMxn = 0;
        next.receivedCashUsd = 0;
      }
      if (method === 'transfer') {
        next.amountTransferMxn = total;
      }
      if (method === 'card') {
        next.amountCardMxn = total;
      }
      if (method === 'check') {
        next.amountCheckMxn = total;
        next.amountCheckUsd = 0;
        next.checkCurrency = 'MXN';
      }
      if (method === 'mixed') {
        next.mixedUsesCash = false;
        next.mixedUsesTransfer = false;
        next.mixedUsesCard = false;
        next.mixedUsesCheck = false;
        next.mixedCashMxn = 0;
        next.mixedReceivedMxn = 0;
        next.mixedTransferPayments = [];
        next.mixedCardPayments = [];
        next.mixedCheckMxn = 0;
        next.mixedCheckUsd = 0;
        next.mixedCheckCurrency = 'MXN';
        next.mixedCheckRef = '';
      }
      return this.applyPayerDefaults(next);
    });
    // A crédito, la moneda de la orden arranca en la moneda de la línea de crédito del cliente.
    this.orderCurrencyChoice.set(method === 'credit' ? this.creditCurrency() : 'MXN');
    this.collectError.set(null);
  }

  patchCollectForm(patch: Partial<PosCollectForm>, editedMixed?: MixedPartId): void {
    this.collectForm.update((form) => {
      let next = { ...form, ...patch };
      if (patch.mixedCashMxn != null && next.mixedReceivedMxn < next.mixedCashMxn) {
        next.mixedReceivedMxn = next.mixedCashMxn;
      }
      if (patch.mixedCashUsd != null && next.mixedReceivedUsd < next.mixedCashUsd) {
        next.mixedReceivedUsd = next.mixedCashUsd;
      }
      if (next.paymentMethod === 'mixed' && editedMixed) {
        next = applyMixedRemainderToLast(next, this.orderTotal(), editedMixed);
      }
      return next;
    });
    this.collectError.set(null);
  }

  onMixedAmountChange(type: MixedPaymentType, value: string | number | null): void {
    const amount = this.parseMoneyInput(value);
    if (type === 'cash') {
      this.patchCollectForm({ mixedCashMxn: amount }, 'cash');
      return;
    }
    if (type === 'transfer') {
      this.onMixedTransferAmountChange(0, value);
      return;
    }
    if (type === 'card') {
      this.onMixedCardAmountChange(0, value);
      return;
    }
    this.onMixedCheckAmountChange(value);
  }

  onMixedCheckAmountChange(value: string | number | null): void {
    const amount = this.parseMoneyInput(value);
    if (this.collectForm().mixedCheckCurrency === 'USD') {
      this.patchCollectForm({ mixedCheckUsd: amount, mixedCheckMxn: 0 }, 'check');
      return;
    }
    this.patchCollectForm({ mixedCheckMxn: amount, mixedCheckUsd: 0 }, 'check');
  }

  setCheckCurrency(currency: 'MXN' | 'USD'): void {
    const total = this.orderTotal();
    this.collectForm.update((form) => {
      const rate = form.usdExchangeRate;
      if (form.paymentMethod === 'mixed') {
        if (currency === 'USD') {
          const usd =
            form.mixedCheckMxn > 0 ? usdAmountCoveringMxn(form.mixedCheckMxn, rate) : form.mixedCheckUsd;
          return { ...form, mixedCheckCurrency: 'USD', mixedCheckMxn: 0, mixedCheckUsd: usd };
        }
        const mxn =
          form.mixedCheckUsd > 0 && rate > 0 ? roundMoney(form.mixedCheckUsd * rate) : form.mixedCheckMxn;
        return { ...form, mixedCheckCurrency: 'MXN', mixedCheckUsd: 0, mixedCheckMxn: mxn };
      }
      if (currency === 'USD') {
        return {
          ...form,
          checkCurrency: 'USD',
          amountCheckMxn: 0,
          amountCheckUsd: usdAmountCoveringMxn(total, rate),
        };
      }
      return {
        ...form,
        checkCurrency: 'MXN',
        amountCheckUsd: 0,
        amountCheckMxn: total,
      };
    });
    this.collectError.set(null);
  }

  checkUsdInMxn(usd: number): number {
    const rate = this.collectForm().usdExchangeRate;
    if (usd <= 0 || rate <= 0) {
      return 0;
    }
    return roundMoney(usd * rate);
  }

  onMixedCashUsdChange(value: string | number | null): void {
    this.patchCollectForm({ mixedCashUsd: this.parseMoneyInput(value) }, 'cash');
  }

  onMixedTransferAmountChange(index: number, value: string | number | null): void {
    const amount = this.parseMoneyInput(value);
    const part: MixedPartId = `transfer:${index}`;
    this.collectForm.update((form) =>
      applyMixedRemainderToLast(
        {
          ...form,
          mixedTransferPayments: form.mixedTransferPayments.map((transfer, transferIndex) =>
            transferIndex === index ? { ...transfer, amountMxn: amount } : transfer,
          ),
        },
        this.orderTotal(),
        part,
      ),
    );
    this.collectError.set(null);
  }

  onMixedTransferRefChange(index: number, value: string): void {
    this.collectForm.update((form) => setMixedTransferReference(form, index, value));
    this.collectError.set(null);
  }

  onMixedCardAmountChange(index: number, value: string | number | null): void {
    const amount = this.parseMoneyInput(value);
    const part: MixedPartId = `card:${index}`;
    this.collectForm.update((form) =>
      applyMixedRemainderToLast(
        {
          ...form,
          mixedCardPayments: form.mixedCardPayments.map((card, cardIndex) =>
            cardIndex === index ? { ...card, amountMxn: amount } : card,
          ),
        },
        this.orderTotal(),
        part,
      ),
    );
    this.collectError.set(null);
  }

  onMixedCardRefChange(index: number, value: string): void {
    this.collectForm.update((form) => setMixedCardReference(form, index, value));
    this.collectError.set(null);
  }

  onMixedCardKindChange(index: number, kind: PosCardKind): void {
    this.collectForm.update((form) => setMixedCardKind(form, index, kind));
    this.collectError.set(null);
  }

  cardKindLabel(kind: unknown): string {
    if (kind === 'debit') return 'débito';
    if (kind === 'credit') return 'crédito';
    return '';
  }

  applyMixedRemainderTo(part: MixedPartId): void {
    this.collectForm.update((form) => fillMixedMethodWithRemainder(form, this.orderTotal(), part));
    this.collectError.set(null);
  }

  onUsdExchangeRateChange(value: string | number | null): void {
    const rate = this.parseMoneyInput(value);
    this.collectForm.update((form) => {
      const next = { ...form, usdExchangeRate: rate };
      if (next.paymentMethod === 'check' && next.checkCurrency === 'USD') {
        next.amountCheckMxn = 0;
        next.amountCheckUsd = usdAmountCoveringMxn(this.orderTotal(), rate);
      }
      return next;
    });
    this.syncCashFromBillCounts();
  }

  tapBill(currency: 'MXN' | 'USD', denomination: number): void {
    this.setBillCount(currency, denomination, this.getBillCount(currency, denomination) + 1);
  }

  setManualCashReceived(currency: 'MXN' | 'USD', value: number): void {
    const amount = roundMoney(Math.max(0, value));
    if (currency === 'MXN') {
      this.cashManualMxn.set(amount);
    } else {
      this.cashManualUsd.set(amount);
    }
    this.syncCashFromBillCounts();
  }

  hasCashInput(currency: 'MXN' | 'USD'): boolean {
    const denoms = currency === 'MXN' ? CASH_MXN_DENOMINATIONS : CASH_USD_DENOMINATIONS;
    const hasBills = denoms.some((denom) => this.getBillCount(currency, denom) > 0);
    const manual = currency === 'MXN' ? this.cashManualMxn() : this.cashManualUsd();
    return hasBills || manual > 0;
  }

  clearCashCurrency(currency: 'MXN' | 'USD'): void {
    const denoms = currency === 'MXN' ? CASH_MXN_DENOMINATIONS : CASH_USD_DENOMINATIONS;
    this.cashBillCounts.update((counts) => {
      const next = { ...counts };
      for (const denom of denoms) {
        delete next[cashDenomKey(currency, denom)];
      }
      return next;
    });
    if (currency === 'MXN') {
      this.cashManualMxn.set(0);
    } else {
      this.cashManualUsd.set(0);
    }
    this.syncCashFromBillCounts();
  }

  exchangeRateBadgeLabel(): string {
    const rate = this.collectForm().usdExchangeRate;
    if (!rate || rate <= 0) {
      return 'Sin TC';
    }
    return `TC $${rate}`;
  }

  getBillCount(currency: 'MXN' | 'USD', denomination: number): number {
    return this.cashBillCounts()[cashDenomKey(currency, denomination)] ?? 0;
  }

  setBillCount(currency: 'MXN' | 'USD', denomination: number, value: number): void {
    const key = cashDenomKey(currency, denomination);
    this.cashBillCounts.update((counts) => ({
      ...counts,
      [key]: Math.max(0, Math.floor(Number(value) || 0)),
    }));
    this.syncCashFromBillCounts();
  }

  cashReceivedMxnLabel(): string {
    return this.formatCurrency(this.collectForm().receivedCashMxn);
  }

  cashReceivedUsdLabel(): string {
    return this.formatCurrencyUsd(this.collectForm().receivedCashUsd);
  }

  mixedUsdShortfall(): number {
    const form = this.collectForm();
    if (form.paymentMethod !== 'mixed' || !form.mixedUsesCash) {
      return 0;
    }
    return Math.max(0, Math.round((form.mixedCashUsd - form.mixedReceivedUsd) * 100) / 100);
  }

  setExactCashReceived(currency: 'MXN' | 'USD' = 'MXN'): void {
    const form = this.collectForm();
    if (form.paymentMethod !== 'mixed') {
      return;
    }
    if (currency === 'USD') {
      this.patchCollectForm({ mixedReceivedUsd: form.mixedCashUsd });
      return;
    }
    this.patchCollectForm({ mixedReceivedMxn: form.mixedCashMxn });
  }

  addReceivedCash(delta: number, currency: 'MXN' | 'USD' = 'MXN'): void {
    const form = this.collectForm();
    if (form.paymentMethod !== 'mixed') {
      return;
    }
    if (currency === 'USD') {
      this.patchCollectForm({ mixedReceivedUsd: roundMoney(form.mixedReceivedUsd + delta) });
      return;
    }
    this.patchCollectForm({ mixedReceivedMxn: roundMoney(form.mixedReceivedMxn + delta) });
  }

  parseMoneyInput(value: string | number | null | undefined): number {
    if (value === null || value === undefined || value === '') {
      return 0;
    }
    const n = Number(String(value).replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }

  /** Muestra vacío en vez de 0 para no obligar a borrar antes de teclear. */
  moneyInputValue(value: number): number | null {
    return value === 0 ? null : value;
  }

  toggleMixedType(type: MixedPaymentType, enabled: boolean): void {
    const total = this.orderTotal();
    this.collectForm.update((form) => {
      let next = { ...form };
      if (type === 'cash') {
        next.mixedUsesCash = enabled;
        next.mixedCashMxn = enabled ? next.mixedCashMxn : 0;
        next.mixedCashUsd = enabled ? next.mixedCashUsd : 0;
        next.mixedReceivedMxn = enabled ? Math.max(next.mixedReceivedMxn, next.mixedCashMxn) : 0;
        next.mixedReceivedUsd = enabled ? Math.max(next.mixedReceivedUsd, next.mixedCashUsd) : 0;
      }
      if (type === 'transfer') {
        next = enabled ? enableMixedTransfer(next) : disableMixedTransfer(next);
      }
      if (type === 'card') {
        next = enabled ? enableMixedCard(next) : disableMixedCard(next);
      }
      if (type === 'check') {
        next.mixedUsesCheck = enabled;
        next.mixedCheckMxn = enabled ? next.mixedCheckMxn : 0;
        next.mixedCheckUsd = enabled ? next.mixedCheckUsd : 0;
        next.mixedCheckCurrency = enabled ? next.mixedCheckCurrency : 'MXN';
        next.mixedCheckRef = enabled ? next.mixedCheckRef : '';
      }
      next = applyMixedRemainderToLast(next, total, null);
      return this.applyPayerDefaults(next);
    });
    this.collectError.set(null);
  }

  addMixedTransfer(): void {
    this.collectForm.update((form) =>
      applyMixedRemainderToLast(addMixedTransferPayment(form), this.orderTotal(), null),
    );
    this.collectError.set(null);
  }

  removeMixedTransfer(index: number): void {
    const onlyOne = this.collectForm().mixedTransferPayments.length <= 1;
    if (index === 0 && onlyOne) {
      this.toggleMixedType('transfer', false);
      return;
    }
    this.collectForm.update((form) =>
      applyMixedRemainderToLast(removeMixedTransferPayment(form, index), this.orderTotal(), null),
    );
    this.collectError.set(null);
  }

  canAddMixedTransfer(): boolean {
    const form = this.collectForm();
    return form.mixedUsesTransfer && form.mixedTransferPayments.length < MAX_MIXED_TRANSFER_PAYMENTS;
  }

  mixedTransferPart(index: number): MixedPartId {
    return `transfer:${index}`;
  }

  addMixedCard(): void {
    this.collectForm.update((form) =>
      applyMixedRemainderToLast(addMixedCardPayment(form), this.orderTotal(), null),
    );
    this.collectError.set(null);
  }

  removeMixedCard(index: number): void {
    const onlyOne = this.collectForm().mixedCardPayments.length <= 1;
    if (index === 0 && onlyOne) {
      this.toggleMixedType('card', false);
      return;
    }
    this.collectForm.update((form) =>
      applyMixedRemainderToLast(removeMixedCardPayment(form, index), this.orderTotal(), null),
    );
    this.collectError.set(null);
  }

  canAddMixedCard(): boolean {
    const form = this.collectForm();
    return form.mixedUsesCard && form.mixedCardPayments.length < MAX_MIXED_CARD_PAYMENTS;
  }

  mixedTypeCount(): number {
    return mixedSelectedCount(this.collectForm());
  }

  mixedPartIndex(part: MixedPartId): number {
    const index = mixedSelectedParts(this.collectForm()).indexOf(part);
    return index >= 0 ? index + 1 : 0;
  }

  mixedCardPart(index: number): MixedPartId {
    return `card:${index}`;
  }

  mixedSummaryTone(): 'ok' | 'warn' | 'over' | '' {
    if (this.mixedTypeCount() < 2) {
      return '';
    }
    if (this.mixedRemainder() < -0.009) {
      return 'over';
    }
    if (this.mixedRemainder() > 0.009) {
      return 'warn';
    }
    return this.amountsOk() ? 'ok' : 'warn';
  }

  mixedStatusLabel(): string {
    if (this.mixedTypeCount() < 2) {
      return 'Elige dos pagos';
    }
    if (this.mixedRemainder() > 0.009) {
      return `Falta ${this.formatCurrency(this.mixedRemainder())}`;
    }
    if (this.mixedRemainder() < -0.009) {
      return 'Te pasaste';
    }
    return validateCollectForm(this.collectForm(), this.orderTotal()) ?? 'Listo';
  }

  showMixedFill(): boolean {
    return this.mixedTypeCount() >= 2 && this.mixedRemainder() > 0.009;
  }

  creditInsufficient(): boolean {
    if (this.allowCreditExceed()) {
      return false;
    }
    const charge = this.creditOrderCharge().amount;
    return (
      this.collectForm().paymentMethod === 'credit' &&
      charge != null &&
      this.creditAvailable() + 0.01 < charge
    );
  }

  creditExceedAuthorized(): boolean {
    const charge = this.creditOrderCharge().amount;
    return (
      this.collectForm().paymentMethod === 'credit' &&
      this.allowCreditExceed() &&
      charge != null &&
      this.creditAvailable() + 0.01 < charge
    );
  }

  /** Monto del botón de cobro: en USD cuando la orden queda en dólares. */
  confirmAmountLabel(sale: Parameters<PaymentComponent['saleTotal']>[0]): string {
    if (this.documentCurrency() !== 'USD') {
      return this.saleTotal(sale);
    }
    const form = this.collectForm();
    const rate =
      form.paymentMethod === 'credit'
        ? this.creditOrderCharge().rate ?? Number(form.usdExchangeRate)
        : Number(form.usdExchangeRate);
    if (!(rate > 0)) {
      return this.saleTotal(sale);
    }
    const usd = Math.round((this.orderTotal() / rate) * 100) / 100;
    return `USD ${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(usd)}`;
  }

  creditConversionNote(): string {
    const charge = this.creditOrderCharge();
    if (charge.amount == null || charge.orderCurrency === this.creditCurrency() || !charge.rate) {
      return '';
    }
    return `Esta orden equivale a ${this.formatCreditMoney(charge.amount)} al tipo de cambio ${charge.rate.toFixed(4)}`;
  }

  formatCreditMoney(amount: number): string {
    const currency = this.creditCurrency();
    return new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'es-MX', {
      style: 'currency',
      currency,
    }).format(amount);
  }

  openCustomerCreditSettings(): void {
    const customerId = this.selectedCustomerId();
    if (!customerId) {
      return;
    }
    void this.router.navigate(['/customers/detail', customerId], { queryParams: { tab: 'credit' } });
  }

  openCreditBadge(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.openCustomerEditModal('credit', true);
  }

  openCustomerEditModal(tab: 'customer' | 'fiscal' | 'registration' | 'credit' = 'customer', onlyCredit = false): void {
    const customer = this.selectedCustomerDetail();
    if (!customer) {
      return;
    }
    this.dialog
      .open(CustomerEditModalComponent, {
        ...CUSTOMER_FORM_DIALOG_CONFIG,
        data: {
          customer,
          initialTab: onlyCredit ? 'credit' : (this.isAdvanceSale() && tab === 'customer' ? 'fiscal' : tab),
          onlyCredit,
        },
      })
      .afterClosed()
      .subscribe(() => {
        this.collectError.set(null);
        if (this.selectedCustomerId()) {
          this.loadRegisteredCustomer(this.selectedCustomerId());
        }
      });
  }

  selectStampEnvironment(environment: 'demo' | 'production'): void {
    if (environment === this.stampEnvironment()) return;
    if (environment === 'production' && isLocalStampHost()) {
      const confirmed = window.confirm(
        'Esto timbrará un CFDI real con Finkok producción. ¿Continuar?',
      );
      if (!confirmed) return;
    }
    this.stampEnvironment.set(environment);
    if (!this.isAdvanceSale() && this.fiscalReadyForInvoice()) {
      this.generateInvoice.set(true);
    }
  }

  editSelectedCustomer(): void {
    if (this.customerMode() === 'walk_in' && !this.isAdvanceSale()) {
      this.walkInTicketOpen.update((open) => !open);
      return;
    }
    this.openCustomerEditModal(this.isAdvanceSale() ? 'fiscal' : 'customer');
  }

  onGenerateInvoiceChange(enabled: boolean): void {
    if (this.invoiceSwitchDisabled()) {
      return;
    }
    this.generateInvoice.set(enabled);
  }

  private loadRegisteredCustomer(customerId: string): void {
    const fiscalId = this.saleFiscalConfigurationId();
    this.customerService
      .getCustomer(customerId, fiscalId ? { fiscal_configuration_id: fiscalId } : undefined)
      .subscribe({
        next: (raw) => {
          const customer = unwrapCustomerPayload(raw);
          this.selectedCustomerDetail.set(customer);
          const name = [customer?.name, customer?.lastname].filter(Boolean).join(' ').trim()
            || customer?.company_name
            || customer?.fiscal_razon_social
            || 'Cliente';
          this.selectedCustomerName.set(name);
          this.collectForm.update((form) => this.applyPayerDefaults(form));
          const ready = customer?.fiscal_ready_for_invoice === true;
          this.generateInvoice.set(ready && !!this.stampEnvironment());
          if (!isCustomerCreditEnabled(customer) && this.collectForm().paymentMethod === 'credit') {
            this.setPaymentMethod('cash');
          } else if (this.collectForm().paymentMethod === 'credit') {
            this.orderCurrencyChoice.set(this.creditCurrency());
          }
        },
        error: () => {
          this.selectedCustomerDetail.set(null);
          this.generateInvoice.set(false);
        },
      });
  }

  saleFiscalConfigurationId(): string | undefined {
    const sale = this.selectedSale();
    return sale?.fiscal_configuration_id || sale?.fiscal_configuration?.id || undefined;
  }

  private onVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible') {
      return;
    }
    this.refreshDailyShift();
    const id = this.selectedCustomerId();
    if (this.customerMode() === 'registered' && id) {
      this.loadRegisteredCustomer(id);
    }
  };

  private openStampAfterCollect(orderId: string, done: (invoiceId: string | null) => void): void {
    this.salesOrderService.getOrderDetailById(orderId).pipe(
      switchMap((payload) => {
        const order = payload?.header;
        if (!order) {
          return of(null);
        }
        const lineItems = payload.line_items || payload.header.line_items || [];
        const fiscalId = order.fiscal_configuration?.id ?? order.fiscal_configuration_id;
        const hasPrefix = !!String(order.fiscal_configuration?.prefix ?? '').trim();
        if (!fiscalId || hasPrefix) {
          return of({ order, lineItems });
        }
        return this.fiscalConfigService.getFiscalConfiguration(String(fiscalId)).pipe(
          map((fiscal) => ({
            order: {
              ...order,
              fiscal_configuration: { ...order.fiscal_configuration, ...fiscal },
            },
            lineItems,
          })),
          catchError(() => of({ order, lineItems }))
        );
      })
    ).subscribe({
      next: (data) => {
        if (!data) {
          done(null);
          return;
        }
        const ref = this.dialog.open(SalesOrderInvoiceStampDialogComponent, {
          width: '860px',
          maxWidth: '95vw',
          panelClass: 'invoice-stamp-dialog-panel',
          data: {
            orderId,
            order: data.order,
            lineItems: data.lineItems,
            finkokConfig: null,
            validationIssues: [],
            canStamp: true,
            initialEnvironment: this.stampEnvironment() ?? undefined,
          },
        });
        ref.afterClosed().subscribe((result: SalesOrderInvoiceStampDialogResult | undefined) => {
          done(result?.stamped ? result.invoiceId ?? null : null);
        });
      },
      error: () => {
        this.toast.info('El cobro pidió factura. Ábrela desde el detalle de la orden.');
        done(null);
      },
    });
  }

  setCustomerMode(mode: CustomerMode): void {
    if (mode === 'walk_in' && this.isAdvanceSale()) {
      this.toast.info('El anticipo necesita un cliente del catálogo.');
      return;
    }
    this.customerMode.set(mode);
    if (mode === 'walk_in') {
      const sale = this.selectedSale();
      this.selectedCustomerName.set('Público en General');
      this.selectedCustomerId.set('');
      this.selectedCollectCustomerId.set(null);
      this.selectedCustomerDetail.set(null);
      this.generateInvoice.set(false);
      if (!this.walkInName().trim()) {
        this.walkInName.set(sale?.walk_in_name ?? '');
      }
      if (!this.walkInRfc().trim()) {
        this.walkInRfc.set(sale?.walk_in_rfc ?? '');
      }
      if (this.collectForm().paymentMethod === 'credit') {
        this.setPaymentMethod('cash');
      }
      this.syncSelectedCustomerToOrder();
      return;
    }
    this.walkInTicketOpen.set(false);
    if (!this.selectedCustomerId()) {
      this.openCustomerPicker();
    }
  }

  onWalkInCardClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).tagName === 'INPUT') {
      return;
    }
    if (this.customerMode() !== 'walk_in') {
      this.walkInTicketOpen.set(false);
      this.setCustomerMode('walk_in');
      return;
    }
    this.walkInTicketOpen.update((open) => !open);
  }

  walkInTicketSummary(): string {
    const name = this.walkInName().trim();
    const rfc = this.walkInRfc().trim();
    if (name && rfc) return `${name} · ${rfc}`;
    if (name) return name;
    if (rfc) return rfc;
    return 'Toca para nombre y RFC';
  }

  openCustomerPicker(): void {
    const dialogRef = this.dialog.open(PosCustomerPickerDialogComponent, {
      width: '520px',
      height: '640px',
      maxWidth: '95vw',
      maxHeight: '85vh',
      autoFocus: false,
      panelClass: 'pos-dialog-panel',
      data: { selectedCustomerId: this.selectedCustomerId() },
    });

    dialogRef.afterClosed().subscribe((result: PosCustomerPickerDialogResult | undefined) => {
      if (!result) {
        return;
      }
      if (!result.customerId) {
        if (this.isAdvanceSale()) {
          this.toast.info('El anticipo necesita un cliente con RFC. Elige uno del catálogo.');
          return;
        }
        this.setCustomerMode('walk_in');
        return;
      }
      this.collectError.set(null);
      this.customerMode.set('registered');
      this.selectedCustomerId.set(result.customerId);
      const customer = result.customer;
      const collectId = customer
        ? resolvePosCollectCustomerId(customer)
        : resolvePosCollectCustomerId({ id: result.customerId });
      this.selectedCollectCustomerId.set(collectId ?? null);
      const name = customer
        ? [customer.name, customer.lastname].filter(Boolean).join(' ').trim() ||
          customer.company_name ||
          customer.email ||
          'Cliente'
        : 'Cliente';
      this.selectedCustomerName.set(name);
      this.loadRegisteredCustomer(result.customerId);
      this.syncSelectedCustomerToOrder();
    });
  }

  returnSelectedToVentas(target?: PendingSale): void {
    const sale = target ?? this.selectedSale();
    if (!sale?.id || !this.canReturnToSales() || this.returningToSales()) {
      return;
    }

    const folio = sale.folio || sale.id;
    const isAdvance = this.isAdvanceSale(sale);
    this.dialog
      .open(PosConfirmDialogComponent, {
        width: '420px',
        maxWidth: '95vw',
        panelClass: 'pos-dialog-panel',
        autoFocus: 'first-tabbable',
        data: {
          title: 'Regresar a ventas',
          message: isAdvance
            ? `El anticipo ${folio} saldrá de caja. No se puede cobrar hasta que Ventas lo reenvíe.`
            : `El folio ${folio} saldrá de caja. No se puede cobrar hasta que Ventas lo reenvíe.`,
          note: 'En POS Ventas se abre en Folios, se corrige y se pulsa Enviar a caja.',
          cancelLabel: 'Cancelar',
          acceptLabel: 'Regresar a ventas',
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.ignoreCajaEject = true;
        this.returningToSales.set(true);
        const request$ = isAdvance
          ? this.posService.returnQuotationToVentas(sale.id)
          : this.posService.returnSaleToVentas(sale.id);
        request$.subscribe({
          next: () => {
            this.returningToSales.set(false);
            this.clearSelectedSale();
            this.ignoreCajaEject = false;
            this.loadPendingSales();
            this.toast.success(
              `${folio} regresó a ventas. En POS Ventas ábrelo en Folios.`,
              { duration: 6000 },
            );
          },
          error: (error) => {
            this.returningToSales.set(false);
            this.ignoreCajaEject = false;
            this.toast.error(mapPosApiErrorMessage(error.error?.message), { duration: 5000 });
          },
        });
      });
  }

  returnSaleFromCard(event: Event, sale: PendingSale): void {
    event.preventDefault();
    event.stopPropagation();
    this.returnSelectedToVentas(sale);
  }

  collectSelected(): void {
    const sale = this.selectedSale();
    if (!sale?.id) {
      return;
    }

    const form = this.collectForm();
    const total = this.orderTotal();
    const validationError = validateCollectForm(form, total);
    if (validationError) {
      this.collectError.set(validationError);
      return;
    }

    if (this.customerMode() === 'registered' && !isValidCollectCustomerId(this.selectedCollectCustomerId())) {
      this.collectError.set('Selecciona un cliente registrado');
      return;
    }

    if ((this.generateInvoice() || this.isAdvanceSale()) && !this.stampEnvironment()) {
      this.collectError.set('Elige Demo o Producción antes de facturar.');
      return;
    }

    if (this.customerMode() === 'walk_in' && !isValidWalkInRfc(this.walkInRfc())) {
      this.walkInTicketOpen.set(true);
      this.collectError.set('El RFC debe tener 12 o 13 caracteres');
      return;
    }

    if (form.paymentMethod === 'credit' && this.creditOrderCharge().error) {
      this.collectError.set(this.creditOrderCharge().error);
      return;
    }

    if (form.paymentMethod === 'credit' && this.creditInsufficient()) {
      this.collectError.set(
        `Crédito insuficiente. Disponible: ${this.formatCreditMoney(this.creditAvailable())}`,
      );
      return;
    }

    const customerId = this.resolveCollectCustomerId();

    const payload = {
      ...buildCollectPayload(form, total, customerId, this.documentCurrency()),
      ...(this.customerMode() === 'walk_in' ? this.walkInTicketPayload(form) : {}),
      ...(this.generateInvoice() && this.stampEnvironment() && this.customerMode() === 'registered' && this.fiscalReadyForInvoice()
        ? { generate_invoice: true }
        : {}),
      ...(this.stampEnvironment() ? { stamp_environment: this.stampEnvironment() } : {}),
      ...(form.paymentMethod === 'cash'
        ? buildCashBreakdownPayload(
            this.cashBillCounts(),
            this.cashManualMxn(),
            this.cashManualUsd()
          )
        : {}),
    };

    this.ensureCashier((cashierId) => this.submitCollect(sale, { ...payload, collected_by_user_id: cashierId }));
  }

  private submitCollect(
    sale: PendingSale,
    payload: ReturnType<typeof buildCollectPayload> & { collected_by_user_id: string },
  ): void {
    this.collecting.set(true);
    this.collectError.set(null);

    if (sale.kind === 'advance') {
      const { generate_invoice: _invoice, ...advancePayload } = payload;
      this.posService.collectQuotationAdvance(sale.id, advancePayload).subscribe({
        next: (response) => {
          this.collecting.set(false);
          const changeShown = displayCashChange(
            Number(response?.change_cash_mxn ?? 0),
            Number(response?.change_cash_usd ?? 0),
            Number(response?.usd_exchange_rate ?? 0),
          );
          const changeParts = [
            changeShown.usd > 0 ? this.formatCurrencyUsd(changeShown.usd) : '',
            changeShown.mxn > 0 ? formatPosMoney(changeShown.mxn) : '',
          ].filter(Boolean);
          const folio = response?.folio || sale.folio || sale.id;
          const who = response?.customer_name ? ` — ${response.customer_name}` : '';
          if (changeParts.length > 0) {
            this.toast.success(`Anticipo ${folio} cobrado. Cambio: ${changeParts.join(' + ')}`, { duration: 5000 });
          } else {
            this.toast.success(`Anticipo ${folio} cobrado${who}`);
          }
          this.selectedSale.set(null);
          this.loadPendingSales();
          this.loadCollectedSales();
          this.refreshDailyShift();
          this.presentCollectPrint({
            folio: String(folio),
            quotationId: sale.id,
            invoiceId: response?.invoice_id ?? null,
          });
        },
        error: (error) => {
          this.collecting.set(false);
          const msg = mapPosApiErrorMessage(error.error?.message);
          this.collectError.set(msg);
          this.toast.error(msg);
          this.noteIfVentasPulled(msg);
        },
      });
      return;
    }

    this.posService.collectSale(sale.id, payload).subscribe({
      next: (response) => {
        this.collecting.set(false);
        const collection = response.collection;
        const changeShown = displayCashChange(
          Number(collection?.change_cash_mxn ?? 0),
          Number(collection?.change_cash_usd ?? 0),
          Number(collection?.usd_exchange_rate ?? 0)
        );
        const changeMxn = changeShown.mxn;
        const changeUsd = changeShown.usd;
        const folio = sale.folio || response.sales_order?.folio || sale.id;
        const customerName =
          collection?.customer?.display_name ||
          collection?.customer?.name ||
          response.sales_order?.customer?.display_name ||
          response.sales_order?.customer?.name;
        const changeParts = [
          changeUsd > 0 ? this.formatCurrencyUsd(changeUsd) : '',
          changeMxn > 0 ? formatPosMoney(changeMxn) : '',
        ].filter(Boolean);
        if (changeParts.length > 0) {
          this.toast.success(
            `Venta ${folio} cobrada. Cambio: ${changeParts.join(' + ')}`,
            { duration: 5000 }
          );
        } else if (customerName) {
          this.toast.success(`Venta ${folio} cobrada — ${customerName}`);
        } else {
          this.toast.success(`Venta ${folio} cobrada`);
        }
        if (payload.payment_method === 'credit') {
          this.toast.info('Orden a crédito: sigue pendiente de cobro', { duration: 5000 });
        }
        this.selectedSale.set(null);
        this.loadPendingSales();
        this.loadCollectedSales();
        this.refreshDailyShift();
        this.presentCollectPrint({
          folio: String(folio),
          salesOrderId: sale.id,
          receipt: response.receipt,
          invoiceRequested: !!response.invoice?.requested,
        });
      },
      error: (error) => {
        this.collecting.set(false);
        const msg = mapPosApiErrorMessage(error.error?.message);
        this.collectError.set(msg);
        this.toast.error(msg);
        this.noteIfVentasPulled(msg);
      },
    });
  }

  private noteIfVentasPulled(message: string): void {
    const text = (message || '').toLowerCase();
    if (!text.includes('regres') || !text.includes('pos ventas')) {
      return;
    }
    const sale = this.selectedSale();
    if (!sale) {
      this.loadPendingSales();
      return;
    }
    this.showRecallWindow(sale, message);
  }

  openPrinterSettings(): void {
    this.dialog.open(PosPrinterSettingsDialogComponent, POS_PRINTER_DIALOG_CONFIG);
  }

  reprintTicket(item: CollectedSaleItem): void {
    this.previewTicket(item);
  }

  previewTicket(item: CollectedSaleItem): void {
    const saleId = item.sales_order?.id;
    if (!saleId) {
      return;
    }
    this.openCollectPrintDialog({
      folio: collectedSaleFolio(item),
      salesOrderId: saleId,
      discoverInvoice: true,
    });
  }

  private presentCollectPrint(options: {
    folio: string;
    salesOrderId?: string;
    quotationId?: string;
    receipt?: PosSaleReceipt | null;
    invoiceId?: string | null;
    invoiceRequested?: boolean;
  }): void {
    this.holdCollectedBadge();
    const open = (invoiceId?: string | null) => {
      if (this.destroyed) return;
      this.openCollectPrintDialog(
        {
          folio: options.folio,
          salesOrderId: options.salesOrderId,
          quotationId: options.quotationId,
          receipt: options.receipt ?? null,
          invoiceId: invoiceId ?? null,
          discoverInvoice: !!options.salesOrderId && !invoiceId,
        },
        true,
      );
    };
    if (options.invoiceRequested && options.salesOrderId) {
      this.openStampAfterCollect(options.salesOrderId, open);
      return;
    }
    open(options.invoiceId ?? null);
  }

  private openCollectPrintDialog(data: PosCollectPrintDialogData, animateCollected = false): void {
    const wide = !!(data.invoiceId?.trim() || data.quotationId?.trim());
    const ref = this.dialog.open(PosCollectPrintDialogComponent, {
      width: wide ? '96vw' : '680px',
      height: wide ? '94vh' : undefined,
      maxWidth: '96vw',
      maxHeight: '94vh',
      panelClass: wide ? ['pos-dialog-panel', 'pos-print-wide'] : 'pos-dialog-panel',
      autoFocus: false,
      data,
    });
    if (!animateCollected) return;
    ref.afterClosed().subscribe(() => {
      if (this.destroyed) return;
      this.collectedBadgeTimer = setTimeout(() => this.finishCollectedBadgeHold(), 80);
    });
  }

  private collectedCountNow(): number {
    const summary = this.collectedSummary()?.count;
    const listed = this.collectedSales().length;
    if (summary == null) return listed;
    return Math.max(summary, listed);
  }

  private holdCollectedBadge(): void {
    this.clearCollectedBadgeTimer();
    this.collectedBadgeDelta.set(0);
    this.collectedBadgePulse.set(false);
    this.collectedBadgePop.set(false);
    this.collectedBadgeHold.set(this.collectedCountNow());
  }

  private finishCollectedBadgeHold(): void {
    const from = this.collectedBadgeHold() ?? this.collectedCountNow();
    const start = () => {
      if (this.destroyed) return;
      const to = this.collectedCountNow();
      if (to <= from) {
        this.collectedBadgeHold.set(null);
        this.collectedBadgeDelta.set(0);
        this.collectedBadgePulse.set(false);
        this.collectedBadgePop.set(false);
        return;
      }
      this.collectedBadgeDelta.set(to - from);
      this.collectedBadgePulse.set(true);
      this.stepCollectedBadge(from, to);
    };
    if (this.loadingCollected()) {
      const started = Date.now();
      const wait = () => {
        if (this.destroyed) return;
        if (!this.loadingCollected() || Date.now() - started > 4000) {
          this.ngZone.run(() => start());
          return;
        }
        this.collectedBadgeTimer = setTimeout(wait, 80);
      };
      wait();
      return;
    }
    start();
  }

  private stepCollectedBadge(current: number, to: number): void {
    if (this.destroyed) return;
    if (current >= to) {
      this.collectedBadgeTimer = setTimeout(() => {
        this.collectedBadgeHold.set(null);
        this.collectedBadgePulse.set(false);
        this.collectedBadgePop.set(false);
        this.collectedBadgeDelta.set(0);
      }, 1100);
      return;
    }
    const next = current + 1;
    this.collectedBadgePop.set(false);
    this.collectedBadgeHold.set(next);
    this.collectedBadgeTimer = setTimeout(() => {
      this.collectedBadgePop.set(true);
      this.collectedBadgeTimer = setTimeout(() => this.stepCollectedBadge(next, to), 420);
    }, 30);
  }

  private clearCollectedBadgeTimer(): void {
    if (this.collectedBadgeTimer != null) {
      clearTimeout(this.collectedBadgeTimer);
      this.collectedBadgeTimer = null;
    }
  }

  async toggleFullscreen(): Promise<void> {
    const root = this.posRootRef?.nativeElement;
    if (!root) {
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await root.requestFullscreen();
      }
    } catch {
      this.toast.error('No se pudo cambiar a pantalla completa');
    }
  }

  private onFullscreenChange = (): void => {
    this.isFullscreen.set(!!document.fullscreenElement);
  };

  private initCustomerFromSale(sale: PendingSale): void {
    const customer = sale.customer;
    if (sale.kind !== 'advance' && (isWalkInCollectCustomer(customer) || !customer?.id)) {
      this.customerMode.set('walk_in');
      this.selectedCustomerId.set('');
      this.selectedCollectCustomerId.set(null);
      this.selectedCustomerName.set('Público en General');
      this.selectedCustomerDetail.set(null);
      this.generateInvoice.set(false);
      this.walkInName.set(sale.walk_in_name ?? '');
      this.walkInRfc.set(sale.walk_in_rfc ?? '');
      this.walkInTicketOpen.set(false);
      this.customerPanelOpen.set(false);
      return;
    }
    this.customerMode.set('registered');
    this.walkInTicketOpen.set(false);
    this.selectedCustomerId.set(customer?.id != null ? String(customer.id) : '');
    this.selectedCollectCustomerId.set(
      resolvePosCollectCustomerId(customer) ?? (customer?.id != null ? customer.id : null)
    );
    this.selectedCustomerName.set(customer?.name || (sale.kind === 'advance' ? 'Elegir cliente' : 'Cliente'));
    this.walkInName.set('');
    this.walkInRfc.set('');
    if (customer?.id) {
      this.loadRegisteredCustomer(String(customer.id));
    } else {
      this.selectedCustomerDetail.set(null);
    }
    this.customerPanelOpen.set(sale.kind === 'advance' && !customer?.id);
  }

  shiftSalesTotal(shift: PosDailyShiftDetail): string {
    return formatPosMoney(dailyShiftSalesTotal(shift));
  }

  formatAdvanceAmount(amount: number): string {
    return formatPosMoney(amount);
  }

  shiftOpeningMxn(shift: PosDailyShiftDetail): string {
    return formatPosMoney(shift.opening_cash_mxn);
  }

  shiftPartialCount(shift: PosDailyShiftDetail): number {
    return dailyShiftPartialCount(shift);
  }

  shiftRemovedTotal(shift: PosDailyShiftDetail): string {
    return formatPosMoney(dailyShiftRemovedTotal(shift));
  }

  partialShifts(shift: PosDailyShiftDetail): PosDailyShiftPartial[] {
    return shift.partial_shifts ?? [];
  }

  partialShiftLabel(partial: PosDailyShiftPartial): string {
    return partialShiftTotalLabel(partial);
  }

  shiftOpenedBy(shift: PosDailyShiftDetail): string {
    return dailyShiftTerminalLabel(shift);
  }

  partialPerformedBy(partial: PosDailyShiftPartial, shift: PosDailyShiftDetail): string {
    return partialPerformedByLabel(partial, shift.terminal_user);
  }

  readonly resolvePartialShiftSequence = partialShiftSequence;

  saleTotal(sale: PendingSale): string {
    return formatPosMoney(this.amountPending(sale));
  }

  saleOrderTotal(sale: PendingSale): string {
    return formatPosMoney(this.orderGrandTotalAmount(sale));
  }

  saleAmountPaid(sale: PendingSale): string {
    return formatPosMoney(this.amountPaid(sale));
  }

  private orderGrandTotalAmount(sale: PendingSale | null | undefined): number {
    return parseOrderTotal(sale?.total);
  }

  private amountPending(sale: PendingSale | null | undefined): number {
    if (!sale) return 0;
    if (sale.amount_pending != null && sale.amount_pending !== '') {
      return parseOrderTotal(sale.amount_pending);
    }
    return this.orderGrandTotalAmount(sale);
  }

  private amountPaid(sale: PendingSale | null | undefined): number {
    if (!sale) return 0;
    if (sale.amount_paid != null && sale.amount_paid !== '') {
      return parseOrderTotal(sale.amount_paid);
    }
    return Math.max(0, this.roundMoney(this.orderGrandTotalAmount(sale) - this.amountPending(sale)));
  }

  private roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
  }

  sellerLabel(sale: PendingSale): string {
    const s = sale.seller_user;
    if (!s) {
      return '—';
    }
    const name = `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim();
    if (name && s.pos_user_code) {
      return `${name} (${s.pos_user_code})`;
    }
    if (name) {
      return name;
    }
    return s.pos_user_code ? `Código ${s.pos_user_code}` : '—';
  }

  customerLabel(sale: PendingSale): string {
    return posRegisteredCustomerLabel(
      sale.customer ? { ...sale.customer, is_walk_in: isWalkInCollectCustomer(sale.customer) } : null,
      sale.walk_in_name,
    );
  }

  customerCompanyLabel(sale: PendingSale): string {
    const rfc = sale.walk_in_rfc?.trim();
    if (rfc && (sale.customer?.is_walk_in || !sale.customer?.id)) {
      return rfc;
    }
    return posCustomerCompanySubtitle(sale.customer);
  }

  onWalkInRfcChange(value: string): void {
    this.walkInRfc.set((value ?? '').toUpperCase().replace(/[\s-]/g, ''));
  }

  formatDate(value?: string): string {
    const date = parseApiDateTime(value);
    if (!date) return '—';
    const month = date
      .toLocaleDateString('es-MX', { month: 'short' })
      .replace(/\./g, '')
      .trim();
    return `${date.getDate()} ${month} ${String(date.getFullYear()).slice(-2)}`;
  }

  /** Fecha corta de las tarjetas móviles: `Aug 3 26` (mes corto, día, año a 2 dígitos). */
  formatCardDate(value?: string): string {
    const date = parseApiDateTime(value);
    if (!date) return '—';
    const month = date.toLocaleDateString('en-US', { month: 'short' });
    return `${month} ${date.getDate()} ${String(date.getFullYear()).slice(-2)}`;
  }

  formatCurrency(amount: number): string {
    return formatPosMoney(amount);
  }

  formatCurrencyUsd(amount: number): string {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  }

  collectionChangeDisplay(pay: {
    change_cash_mxn?: number | string | null;
    change_cash_usd?: number | string | null;
    usd_exchange_rate?: number | string | null;
  } | null | undefined): { mxn: number; usd: number } {
    return displayCashChange(
      Number(pay?.change_cash_mxn ?? 0),
      Number(pay?.change_cash_usd ?? 0),
      Number(pay?.usd_exchange_rate ?? 0)
    );
  }

  readonly paymentMethodLabel = paymentMethodLabel;
  readonly collectedSaleFolio = collectedSaleFolio;
  readonly collectedSaleTotal = collectedSaleTotal;
  readonly collectedSaleCustomerLabel = collectedSaleCustomerLabel;
  readonly collectedSaleCustomerCompany = collectedSaleCustomerCompany;
  readonly collectedSaleSellerLabel = collectedSaleSellerLabel;
  readonly collectedByLabel = collectedByLabel;

  collectionDetailPayment(): Record<string, unknown> | null {
    const detail = this.collectionDetail();
    if (!detail) {
      return null;
    }
    const collection = (detail['collection'] ?? detail) as Record<string, unknown>;
    return collection && typeof collection === 'object' ? collection : null;
  }

  cardPaymentRows(pay: Record<string, unknown> | null | undefined) {
    return posCollectionCardRows(pay);
  }

  transferPaymentRows(pay: Record<string, unknown> | null | undefined) {
    return posCollectionTransferRows(pay);
  }

  moneyLabel(value: unknown): string {
    return formatPosMoney(value as number | string);
  }

  exchangeRateFromConfig(): boolean {
    return this.dailyUsdMxnRate() != null;
  }

  private applyUsdExchangeRateFromShift(rate: number | null | undefined): void {
    if (rate == null || !Number.isFinite(rate) || rate <= 0) {
      return;
    }
    this.dailyUsdMxnRate.set(rate);
    this.applyDailyExchangeRateToForm();
  }

  private loadDailyExchangeRate(): void {
    this.exchangeRateService.getDailyExchangeRate().subscribe({
      next: (rate) => {
        const value = rate?.exchange_rate;
        if (value != null && Number.isFinite(value) && value > 0) {
          this.dailyUsdMxnRate.set(value);
          this.applyDailyExchangeRateToForm();
        }
      },
      error: () => {
        /* Caja no necesita el permiso de Tipo de Cambio: el TC llega en daily-shift/current. */
      },
    });
  }

  private applyDailyExchangeRateToForm(): void {
    const rate = this.dailyUsdMxnRate();
    if (rate == null) {
      return;
    }
    this.collectForm.update((form) => {
      const next = { ...form, usdExchangeRate: rate };
      if (next.paymentMethod === 'check' && next.checkCurrency === 'USD' && next.amountCheckUsd <= 0) {
        next.amountCheckUsd = usdAmountCoveringMxn(this.orderTotal(), rate);
      }
      return next;
    });
  }

  private buildCollectFormForTotal(total: number): PosCollectForm {
    return defaultCollectForm(total, this.dailyUsdMxnRate() ?? undefined);
  }

  private startCajaWatch(sale: PendingSale): void {
    this.stopCajaWatch();
    const tick = () => {
      const current = this.selectedSale();
      if (!current?.id || current.id !== sale.id) {
        return;
      }
      const kind = current.kind === 'advance' ? 'advance' : 'sale';
      this.posService.touchCajaPresence(current.id, kind).subscribe({
        next: (status) => {
          if (this.ignoreCajaEject || this.selectedSale()?.id !== sale.id || status?.in_caja !== false) {
            return;
          }
          this.showRecallWindow(
            current,
            status.message || 'Ventas regresó esta venta a POS Ventas',
          );
        },
      });
    };
    tick();
    this.cajaWatchTimer = setInterval(tick, 4000);
  }

  private startCajaRecallStream(): void {
    this.cajaRecallSub?.unsubscribe();
    this.cajaRecallSub = this.posService.watchCajaRecalls().pipe(
      retry({ delay: () => timer(3000) }),
    ).subscribe((event) => {
      this.ngZone.run(() => {
        if (event.type === 'arrived') {
          this.onRemoteArrived(event);
          return;
        }
        this.onRemoteRecall(event);
      });
    });
  }

  private onRemoteArrived(event: PosCajaRecallNotice): void {
    this.markArrived(event.id);
    this.toast.success(`Llegó ${event.folio || 'una venta'}`, { duration: 5000 });
    this.loadPendingSales({ quiet: true });
  }

  private markArrived(id: string): void {
    this.arrivedIds.update((ids) => (ids.includes(id) ? ids : [id, ...ids]));
    setTimeout(() => {
      if (this.destroyed) return;
      this.arrivedIds.update((ids) => ids.filter((item) => item !== id));
    }, 8000);
  }

  private newestFirst(list: PendingSale[]): PendingSale[] {
    return [...list].sort((a, b) => {
      const left = new Date(b.updated_at || b.created_at || 0).getTime();
      const right = new Date(a.updated_at || a.created_at || 0).getTime();
      return left - right;
    });
  }

  private onRemoteRecall(event: PosCajaRecallNotice): void {
    this.loadPendingSales({ quiet: true });
    const open = this.selectedSale();
    if (!open || open.id !== event.id || this.ignoreCajaEject) {
      if (!this.ignoreCajaEject) {
        const who = event.recalled_by_name || 'Ventas';
        this.toast.info(`${who} regresó ${event.folio || 'un folio'} a ventas`, { duration: 5000 });
      }
      return;
    }
    const who = event.recalled_by_name || 'Ventas';
    const folio = event.folio || open.folio || open.id;
    this.showRecallWindow(open, `${who} regresó ${folio} a POS Ventas`);
  }

  private showRecallWindow(sale: PendingSale, message: string): void {
    if (sale.id && this.shownRecallIds.has(sale.id)) {
      return;
    }
    if (sale.id) {
      this.shownRecallIds.add(sale.id);
    }
    this.stopCajaWatch();
    this.selectedSale.set(null);
    this.collecting.set(false);
    this.collectError.set(null);
    this.loadPendingSales({ quiet: true });
    const folio = sale.folio || sale.id;
    this.dialog.open(PosConfirmDialogComponent, {
      width: '420px',
      maxWidth: '95vw',
      panelClass: 'pos-dialog-panel',
      autoFocus: 'first-tabbable',
      data: {
        title: 'Venta regresada',
        message,
        note: `${folio} ya no está en POS Caja. Si la estabas cobrando, esa captura se canceló.`,
        acceptLabel: 'Entendido',
        hideCancel: true,
      },
    });
  }

  private stopCajaWatch(): void {
    if (this.cajaWatchTimer) {
      clearInterval(this.cajaWatchTimer);
      this.cajaWatchTimer = null;
    }
  }

  private releaseCajaPresence(sale: PendingSale): void {
    if (!sale?.id) {
      return;
    }
    const kind = sale.kind === 'advance' ? 'advance' : 'sale';
    this.posService.releaseCajaPresence(sale.id, kind).subscribe({ error: () => undefined });
  }

  syncSelectedCustomerToOrder(): void {
    const sale = this.selectedSale();
    if (!sale?.id || this.collecting()) {
      return;
    }
    const registered = this.customerMode() === 'registered';
    const customerId = registered ? this.resolveCollectCustomerId() ?? null : null;
    if (sale.kind === 'advance') {
      if (!customerId) {
        return;
      }
      this.posService.updateQuotationCustomer(sale.id, { customer_id: customerId }).subscribe({
        error: (error) => this.toast.error(mapPosApiErrorMessage(error?.error?.message) || 'No se pudo cambiar el cliente'),
      });
      return;
    }
    this.posService.updateSaleCustomer(sale.id, {
      customer_id: customerId,
      walk_in_name: this.walkInName(),
      walk_in_phone: this.walkInPhone(),
      walk_in_rfc: this.walkInRfc(),
    }).subscribe({
      error: (error) => this.toast.error(mapPosApiErrorMessage(error?.error?.message) || 'No se pudo cambiar el cliente'),
    });
  }

  private resolveCollectCustomerId(): number | string | undefined {
    if (this.customerMode() !== 'registered') {
      return undefined;
    }
    const collectId = this.selectedCollectCustomerId();
    if (isValidCollectCustomerId(collectId)) {
      return collectId;
    }
    return resolvePosCollectCustomerId({ id: this.selectedCustomerId() });
  }

  private syncCashFromBillCounts(): void {
    const counts = this.cashBillCounts();
    const receivedCashMxn = roundMoney(
      sumCashDenominations(counts, 'MXN', CASH_MXN_DENOMINATIONS) + this.cashManualMxn()
    );
    const receivedCashUsd = roundMoney(
      sumCashDenominations(counts, 'USD', CASH_USD_DENOMINATIONS) + this.cashManualUsd()
    );
    this.collectForm.update((form) => ({
      ...form,
      ...syncCashFormFromReceived(
        { ...form, receivedCashMxn, receivedCashUsd },
        this.orderTotal()
      ),
    }));
    this.collectError.set(null);
  }

  digitsPhone(value: string): string {
    return collectPhoneDigits(value ?? '');
  }

  private applyPayerDefaults(form: PosCollectForm): PosCollectForm {
    const defaults = this.payerDefaults();
    const next = { ...form };
    const transfer =
      form.paymentMethod === 'transfer' || (form.paymentMethod === 'mixed' && form.mixedUsesTransfer);
    const card = form.paymentMethod === 'card' || (form.paymentMethod === 'mixed' && form.mixedUsesCard);
    const check = form.paymentMethod === 'check' || (form.paymentMethod === 'mixed' && form.mixedUsesCheck);
    if (transfer) {
      if (!next.transferPayerName.trim()) next.transferPayerName = defaults.name;
      if (!next.transferPayerBusinessName.trim()) next.transferPayerBusinessName = defaults.businessName;
    }
    if (card) {
      if (!next.cardPayerName.trim()) next.cardPayerName = defaults.name;
      if (!next.cardPayerPhone.trim()) next.cardPayerPhone = defaults.phone;
    }
    if (check) {
      if (!next.checkPayerName.trim()) next.checkPayerName = defaults.name;
      if (!next.checkPayerPhone.trim()) next.checkPayerPhone = defaults.phone;
    }
    return next;
  }

  private payerDefaults(): { name: string; businessName: string; phone: string } {
    if (this.customerMode() === 'walk_in') {
      return {
        name: this.walkInName().trim(),
        businessName: '',
        phone: collectPhoneDigits(this.walkInPhone()),
      };
    }
    const customer = this.selectedCustomerDetail();
    const person = [customer?.name, customer?.lastname].filter(Boolean).join(' ').trim();
    return {
      name: person || this.selectedCustomerName().trim(),
      businessName: customer?.company_name?.trim() || customer?.fiscal_razon_social?.trim() || '',
      phone: collectPhoneDigits(customer?.phone || customer?.additional_phone || ''),
    };
  }

  private walkInTicketPayload(form: PosCollectForm): {
    walk_in_name: string;
    walk_in_phone: string;
    walk_in_rfc: string;
  } {
    const payerName =
      form.transferPayerName.trim() ||
      form.transferPayerBusinessName.trim() ||
      form.cardPayerName.trim() ||
      form.checkPayerName.trim();
    const payerPhone =
      collectPhoneDigits(form.cardPayerPhone) || collectPhoneDigits(form.checkPayerPhone);
    return {
      walk_in_name: this.walkInName().trim() || payerName,
      walk_in_phone: collectPhoneDigits(this.walkInPhone()) || payerPhone,
      walk_in_rfc: normalizeWalkInRfc(this.walkInRfc()) ?? '',
    };
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeWalkInLabel(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function isWalkInCollectCustomer(
  customer?: {
    is_walk_in?: boolean;
    name?: string;
    company_name?: string;
    fiscal_razon_social?: string;
  } | null
): boolean {
  if (!customer) {
    return true;
  }
  if (customer.is_walk_in === true) {
    return true;
  }
  const labels = [customer.name, customer.company_name, customer.fiscal_razon_social].map(normalizeWalkInLabel);
  return labels.some((label) => label === 'publico en general' || label === 'venta de mostrador');
}
