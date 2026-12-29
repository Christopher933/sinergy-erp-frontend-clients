import { Component, computed, inject, DestroyRef, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { TabItem } from '../../../../core/components/tab/tab.component';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { ReportPeriod, ReportPeriodSelectorComponent } from '../../../../core/components/report-period-selector/report-period-selector.component';
import { AuthService } from '../../../../core/services/auth.service';
import { BranchService } from '../../../settings/services/branch.service';
import { Branch } from '../../../settings/models/branch.model';
import { InventoryService } from '../../../inventory/services/inventory.service';
import { InventoryLocationFiscal } from '../../../inventory/models/inventory-location.model';
import { AccountingPeriod, PosDaySummary } from '../../models/accounting.model';
import { PosSummaryTabComponent } from '../../components/pos-summary-tab/pos-summary-tab.component';
import { PosCollectionsTabComponent } from '../../components/pos-collections-tab/pos-collections-tab.component';
import { AccountsPayableTabComponent } from '../../components/accounts-payable-tab/accounts-payable-tab.component';
import { isMadereriaZonaNorte } from '../../../../core/config/organizations.constants';
import { ReceivablesTabComponent } from '../../components/receivables/receivables-tab/receivables-tab.component';
import { AverageCostReportTabComponent } from '../../components/average-cost-report-tab/average-cost-report-tab.component';
import { PaymentApplicationComponent } from '../../components/payment-application/payment-application.component';
import { PaymentComplementsComponent } from '../../components/payment-complements/payment-complements.component';
import { RemissionBillingComponent } from '../../components/remission-billing/remission-billing.component';
import { CreditApprovalsComponent } from '../../components/credit-approvals/credit-approvals.component';
import { CreditApprovalService } from '../../services/credit-approval.service';
import { ELECTRONIC_INVOICING_PERMISSIONS } from '../../../sales-orders/config/electronic-invoicing-permissions.config';
import { SalesOrderService } from '../../../sales-orders/services/sales-order.service';
import { GlobalInvoicesTabComponent } from '../../components/global-invoices-tab/global-invoices-tab.component';
import { branchQueryFromId, isAllBranchesQuery, sharedBranchIdFromParams } from '../../utils/branch-query.util';
import {
  accountingPeriodFromQuery,
  accountingTabFromQuery,
  replaceQuery,
} from '../../utils/accounting-view-query.util';

export type AccountingTab =
  | 'pos'
  | 'pos-collections'
  | 'payable'
  | 'receivable'
  | 'average-cost'
  | 'global-invoices'
  | 'apply-payments'
  | 'remissions'
  | 'credit-approvals'
  | 'complements';

@Component({
  selector: 'app-accounting-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PageHeaderComponent,
    StatStripComponent,
    ReportPeriodSelectorComponent,
    PosSummaryTabComponent,
    PosCollectionsTabComponent,
    AccountsPayableTabComponent,
    ReceivablesTabComponent,
    AverageCostReportTabComponent,
    GlobalInvoicesTabComponent,
    PaymentApplicationComponent,
    PaymentComplementsComponent,
    RemissionBillingComponent,
    CreditApprovalsComponent,
  ],
  templateUrl: './accounting-page.component.html',
  styleUrl: './accounting-page.component.scss',
})
export class AccountingPageComponent implements OnInit, OnDestroy {
  @ViewChild(PosSummaryTabComponent) posTab?: PosSummaryTabComponent;
  @ViewChild(AccountsPayableTabComponent) payableTab?: AccountsPayableTabComponent;

  activeTab = signal<AccountingTab>('pos');
  period = signal<AccountingPeriod>('today');
  dateFrom = signal('');
  dateTo = signal('');
  billingBranchId = signal('');
  fiscalConfigurationId = signal('');
  reloadToken = signal(0);

  branches = signal<Branch[]>([]);
  fiscalOptions = signal<InventoryLocationFiscal[]>([]);
  posSummary = signal<PosDaySummary>(this.emptyPosSummary());
  private queryReady = false;

  /** «Rep. Vent. Cost. Prom» se hizo para Maderería; las demás organizaciones no lo ven. */
  private readonly showAverageCost = isMadereriaZonaNorte(inject(AuthService).user_info?.tenant_id);

  readonly menuTabs: TabItem[] = ([
    {
      id: 'pos',
      title: 'Caja del día',
      hint: {
        summary: 'El corte y las ventas de un solo día.',
        points: [
          'Órdenes que entraron, cobradas o pendientes.',
          'El dinero es del corte de ese día.',
          'Un cobro de madrugada sigue en el corte de ayer.',
        ],
      },
    },
    {
      id: 'pos-collections',
      title: 'Ventas cobradas',
      hint: {
        summary: 'Las ventas que ya se cobraron en el periodo.',
        points: [
          'Cuenta la fecha de cobro, no la del corte.',
          'Efectivo, transferencia, tarjeta, cheque y abonos.',
          'El crédito que sigue pendiente no entra.',
        ],
      },
    },
    {
      id: 'payable',
      title: 'Cuentas por pagar',
      hint: {
        summary: 'Lo que la empresa debe a proveedores.',
        points: [
          'Saldo de órdenes de compra.',
          'Por razón social y por moneda.',
          'Al abrir se ve todo el saldo; el mes lo acota.',
        ],
      },
    },
    {
      id: 'receivable',
      title: 'Cuentas por cobrar',
      hint: {
        summary: 'Lo que los clientes todavía deben.',
        points: [
          'Vencido y por vencer, por razón social.',
          'El clic en un cliente abre su estado de cuenta.',
          'Ahí se marcan las ventas y se registra el pago.',
        ],
      },
    },
    {
      id: 'average-cost',
      title: 'Rep. Vent. Cost. Prom',
      hint: {
        summary: 'Ventas contra su costo promedio.',
        points: [
          'Cada fila es un documento de venta.',
          'El costo sale del lote o del producto.',
          'El margen es el precio sin impuesto menos el costo.',
        ],
      },
    },
    {
      id: 'global-invoices',
      title: 'Factura público en general',
      hint: {
        summary: 'Órdenes que el cliente no facturó.',
        points: [
          'Se timbran juntas en un solo CFDI.',
          'Una factura vigente por sucursal y mes.',
        ],
      },
    },
  ] satisfies TabItem[]).filter((tab) => this.showAverageCost || tab.id !== 'average-cost');

  private readonly applyPaymentsTab: TabItem = {
    id: 'apply-payments',
    title: 'Aplicar pagos',
    hint: {
      summary: 'Un pago del cliente para varias facturas.',
      points: ['Junta todas las sucursales de la razón social.', 'Solo las PPD generan complemento de pago.'],
    },
  };
  private readonly remissionsTab: TabItem = {
    id: 'remissions',
    title: 'Facturar remisiones',
    hint: { summary: 'Remisiones sin factura de todos los clientes y a quién le toca.', points: [] },
  };
  /** Regla «Crédito con autorización» y cuántas esperan. */
  readonly creditHoldEnabled = signal(false);
  readonly creditPending = signal(0);
  private readonly creditTab = computed<TabItem>(() => ({
    id: 'credit-approvals',
    title: `Autorizar crédito${this.creditPending() ? ` (${this.creditPending()})` : ''}`,
    hint: { summary: 'Órdenes a crédito con saldo vencido o sobre el límite, y acuerdos de pago.', points: [] },
  }));
  private readonly complementsTab: TabItem = {
    id: 'complements',
    title: 'Complementos (CEP)',
    hint: {
      summary: 'Todos los complementos de pago timbrados.',
      points: ['De cobranza, de caja y de la orden.', 'Se descargan en ZIP por periodo.'],
    },
  };
  /** Se activa por organización en Configuración › Órdenes de venta. */
  readonly applyPaymentsEnabled = signal(false);
  readonly visibleTabs = computed(() =>
    this.menuTabs.flatMap((tab) =>
      tab.id === 'receivable'
        ? [tab, ...(this.applyPaymentsEnabled() ? [this.applyPaymentsTab, this.remissionsTab] : []), ...(this.creditHoldEnabled() ? [this.creditTab()] : []), ...(this.canSeeComplements() ? [this.complementsTab] : [])]
        : [tab],
    ),
  );

  constructor(
    private branchService: BranchService,
    private inventoryService: InventoryService,
    private authService: AuthService,
    private salesOrders: SalesOrderService,
    private creditApprovals: CreditApprovalService,
    private route: ActivatedRoute,
    private router: Router,
    private destroyRef: DestroyRef,
  ) {}

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const branchChanged = this.applyBranchFromParams(params);
      const fiscalChanged = this.applyFiscalFromParams(params);
      const viewChanged = this.applyViewFromParams(params);
      if (!this.queryReady) {
        this.queryReady = true;
        this.syncSharedQuery();
        return;
      }
      if (branchChanged || fiscalChanged || viewChanged) this.reloadActiveTab();
    });

    this.loadBranches();
    this.loadFiscalOptions();
    this.salesOrders.getCreationSettings().subscribe((settings) => {
      this.applyPaymentsEnabled.set(settings.rules.remissions);
      this.creditHoldEnabled.set(settings.credit_hold === true);
      const hidden = [...(settings.rules.remissions ? [] : ['apply-payments', 'remissions']), ...(settings.credit_hold ? [] : ['credit-approvals'])];
      if (hidden.includes(this.activeTab())) this.onTabChange('pos');
      if (settings.credit_hold) this.creditApprovals.count().subscribe({ next: ({ pending }) => this.creditPending.set(pending), error: () => undefined });
    });
  }

  ngOnDestroy(): void {
  }

  /** Los CEP son CFDI: piden el permiso de ver facturas electrónicas. */
  private canSeeComplements(): boolean {
    return this.authService.hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.read);
  }

  refreshView(): void {
    this.reloadActiveTab();
  }

  showPeriodFilters(): boolean {
    const tab = this.activeTab();
    return !['receivable', 'global-invoices', 'apply-payments', 'remissions', 'credit-approvals', 'complements'].includes(tab);
  }

  posDayOnlyFilters(): boolean {
    return this.activeTab() === 'pos';
  }

  /** Cuentas por pagar: solo Mes y Rango. */
  monthAndRangeFilters(): boolean {
    return this.activeTab() === 'payable';
  }

  branchRequired(): boolean {
    return (
      this.activeTab() === 'pos' ||
      this.activeTab() === 'pos-collections' ||
      this.activeTab() === 'average-cost'
    );
  }

  branchOptional(): boolean {
    return false;
  }

  showRazonFilter(): boolean {
    return this.activeTab() === 'payable';
  }

  onTabChange(tabId: string): void {
    if (!this.isAccountingTab(tabId)) return;
    const tab = tabId;
    const previousTab = this.activeTab();
    if (tab === previousTab) return;
    if (tab === 'pos' && this.period() !== 'today' && this.period() !== 'range') {
      this.period.set('today');
      this.dateFrom.set('');
      this.dateTo.set('');
    }
    // El rango del mes no aplica al corte diario de POS.
    if (
      tab === 'pos' &&
      (previousTab === 'average-cost' || previousTab === 'pos-collections' || previousTab === 'payable')
    ) {
      this.period.set('today');
      this.dateFrom.set('');
      this.dateTo.set('');
    }
    // Rep. Vent. Cost. Prom. y Ventas cobradas abren en el mes actual.
    if (tab === 'average-cost' || (tab === 'pos-collections' && previousTab !== 'pos-collections')) {
      this.applyCurrentMonth();
    }
    this.activeTab.set(tab);
    this.restoreBranchFromUrl();
    if (this.branchRequired() && !this.billingBranchId()) {
      this.applyDefaultBranch();
    }
    this.syncSharedQuery();
    this.reloadActiveTab();
  }

  onBranchModelChange(value: string): void {
    if (value === this.billingBranchId()) return;
    // Vacío solo es "Todas" en cuentas por cobrar. En las demás, o al ocultar el combo, se conserva la URL.
    if (!value && (!this.showPeriodFilters() || !this.branchOptional())) return;
    this.billingBranchId.set(value);
    this.onBranchChange();
  }

  onFiscalModelChange(value: string): void {
    if (value === this.fiscalConfigurationId()) return;
    this.fiscalConfigurationId.set(value);
    this.persistFiscalQuery();
    this.reloadActiveTab();
  }

  onPeriodChange(preset: ReportPeriod): void {
    if (preset === 'year') {
      // Cuentas por pagar: «Año» = rango del 1 de enero al 31 de diciembre del año en curso.
      if (this.activeTab() === 'payable') {
        const year = new Date().getFullYear();
        this.onRangeChange({ dateFrom: `${year}-01-01`, dateTo: `${year}-12-31` });
      }
      return;
    }
    this.period.set(preset);
    if (preset === 'range') {
      return;
    }
    if (preset !== 'month') {
      this.dateFrom.set('');
      this.dateTo.set('');
    }
    this.syncSharedQuery();
    this.reloadActiveTab();
  }

  /** Cuentas por pagar vuelve al saldo completo, sin mes ni rango. */
  clearPayablePeriod(): void {
    this.period.set('today');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.syncSharedQuery();
    this.reloadActiveTab();
  }

  onRangeChange(range: { dateFrom: string; dateTo: string }): void {
    this.dateFrom.set(range.dateFrom);
    this.dateTo.set(range.dateTo);
    this.period.set('range');
    this.syncSharedQuery();
    this.reloadActiveTab();
  }

  onBranchChange(): void {
    this.persistBranchQuery();
    this.reloadActiveTab();
  }

  onGlobalBranch(id: string): void {
    if (!id && this.activeTab() !== 'global-invoices') return;
    if (id === this.billingBranchId()) return;
    this.billingBranchId.set(id);
    this.persistBranchQuery();
  }

  branchLabel(b: Branch): string {
    return b.display_name?.trim() || `${b.city} (${b.code})`;
  }

  showPosSummary(): boolean {
    return this.activeTab() === 'pos';
  }

  onPosSummary(summary: PosDaySummary): void {
    this.posSummary.set(summary);
  }

  /** Resumen del día de caja en la tira de números (compacta). */
  readonly posStats = computed<StatStripItem[]>(() => {
    const s = this.posSummary();
    return [
      { key: 'entered', label: 'Entraron', count: s.orders_entered, meta: this.formatMoney(s.amount_entered), clickable: false },
      { key: 'collected', label: 'Cobrado', amount: this.formatMoney(s.amount_collected), meta: `${s.orders_collected} órdenes`, tone: 'good', clickable: false },
      {
        key: 'pending',
        label: 'Por cobrar',
        amount: this.formatMoney(s.amount_pending),
        meta: `${s.orders_pending} órdenes`,
        tone: s.orders_pending > 0 ? 'late' : 'default',
        clickable: false,
      },
      {
        key: 'shipping',
        label: 'Para envío',
        count: s.orders_for_shipping,
        meta: this.formatMoney(s.amount_for_shipping)
          + (s.orders_for_shipping_pending ? ` · ${s.orders_for_shipping_pending} por cobrar` : ''),
        clickable: false,
      },
    ];
  });

  formatMoney(value: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
    }).format(Number.isFinite(value) ? value : 0);
  }

  private loadFiscalOptions(): void {
    this.inventoryService.getLocations().subscribe({
      next: (rows) => this.fiscalOptions.set(rows ?? []),
      error: () => this.fiscalOptions.set([]),
    });
  }

  private persistFiscalQuery(): void {
    const next = this.fiscalConfigurationId().trim();
    const current = this.route.snapshot.queryParamMap.get('fiscal_configuration_id') ?? '';
    if (current === next) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { fiscal_configuration_id: next || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private loadBranches(): void {
    this.branchService.getAllBranches().subscribe({
      next: (branches) => {
        const list = branches ?? [];
        this.branches.set(list);
        const current = this.billingBranchId();
        const currentOk = !!current && list.some((branch) => branch.id === current);
        if (currentOk) {
          this.persistBranchQuery();
          return;
        }
        // Sin sucursal en la URL, cuentas por cobrar y "Todas" no heredan la de la sesión.
        const raw = this.route.snapshot.queryParamMap.get('billing_branch_id');
        if (this.activeTab() === 'receivable' || (isAllBranchesQuery(raw) && !this.branchRequired())) {
          if (current) {
            this.billingBranchId.set('');
            if (!isAllBranchesQuery(raw)) this.persistBranchQuery();
          }
          return;
        }
        const applied = this.applyDefaultBranch();
        if (applied) {
          this.reloadActiveTab();
          return;
        }
        if (current) {
          this.billingBranchId.set('');
          this.persistBranchQuery();
          this.reloadActiveTab();
        }
      },
      error: () => {
        this.branches.set([]);
      },
    });
  }

  /** Sucursal de la sesión, o la única sucursal si no hay sesión. */
  private applyDefaultBranch(): boolean {
    const list = this.branches();
    if (!list.length) return false;
    const sessionBranchId = this.authService.getBillingBranchId();
    const sessionBranch = list.find((branch) => branch.id === sessionBranchId);
    const selected = sessionBranch ?? (list.length === 1 ? list[0] : null);
    if (!selected || selected.id === this.billingBranchId()) return false;
    this.billingBranchId.set(selected.id);
    this.persistBranchQuery();
    return true;
  }

  /** Si el signal se vació y la URL aún trae sucursal, esa gana sobre la de la sesión. */
  private restoreBranchFromUrl(): void {
    if (this.billingBranchId()) return;
    const fromUrl = sharedBranchIdFromParams(this.route.snapshot.queryParamMap);
    if (fromUrl) this.billingBranchId.set(fromUrl);
  }

  private persistBranchQuery(): void {
    const next = branchQueryFromId(this.billingBranchId());
    const params = this.route.snapshot.queryParamMap;
    const current = params.get('billing_branch_id') ?? '';
    const dropLegacy = params.has('debt_branch_id');
    if (current === next && !dropLegacy) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        billing_branch_id: next,
        ...(dropLegacy ? { debt_branch_id: null } : {}),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Mes actual como rango explícito (día 1 → hoy), igual que el botón "Mes" del selector. */
  private applyCurrentMonth(): void {
    const today = new Date();
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    this.period.set('range');
    this.dateFrom.set(this.toInputDate(first));
    this.dateTo.set(this.toInputDate(today));
  }

  private toInputDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private applyBranchFromParams(params: ParamMap): boolean {
    const next = sharedBranchIdFromParams(params);
    if (next === this.billingBranchId()) return false;
    this.billingBranchId.set(next);
    if (!next && this.branchRequired()) this.applyDefaultBranch();
    return this.showPeriodFilters() && !this.showRazonFilter();
  }

  private applyFiscalFromParams(params: ParamMap): boolean {
    const fiscal = params.get('fiscal_configuration_id')?.trim() || '';
    if (fiscal === this.fiscalConfigurationId()) return false;
    this.fiscalConfigurationId.set(fiscal);
    return this.showRazonFilter();
  }

  /** Restaura pestaña, periodo y búsqueda. Devuelve true si hay que volver a cargar. */
  private applyViewFromParams(params: ParamMap): boolean {
    let changed = false;
    const routeTab = this.route.snapshot.data['tab'];
    const nextTab =
      accountingTabFromQuery(params.get('tab')) ??
      (typeof routeTab === 'string' && this.isAccountingTab(routeTab) ? routeTab : null);
    if (nextTab && nextTab !== this.activeTab() && this.isAccountingTab(nextTab)) {
      this.activeTab.set(nextTab);
      changed = true;
    }
    if (!this.showPeriodFilters()) return changed;

    const period = accountingPeriodFromQuery(params.get('period'));
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    if (period) {
      const nextFrom = period === 'range' ? from : '';
      const nextTo = period === 'range' ? to : '';
      if (period !== this.period()) {
        this.period.set(period);
        changed = true;
      }
      if (nextFrom !== this.dateFrom()) {
        this.dateFrom.set(nextFrom);
        changed = true;
      }
      if (nextTo !== this.dateTo()) {
        this.dateTo.set(nextTo);
        changed = true;
      }
    }

    if (period) return changed;

    if (
      (this.activeTab() === 'average-cost' || this.activeTab() === 'pos-collections') &&
      !this.dateFrom() &&
      !this.dateTo()
    ) {
      this.applyCurrentMonth();
      return true;
    }
    return changed;
  }

  private sharedQueryPatch(): Record<string, string | null> {
    const withPeriod = this.showPeriodFilters();
    const ranged = withPeriod && this.period() === 'range';
    return {
      tab: this.activeTab(),
      period: withPeriod ? this.period() : null,
      from: ranged ? this.dateFrom() || null : null,
      to: ranged ? this.dateTo() || null : null,
      // El cliente abierto se conserva entre Cuentas por cobrar, Aplicar pagos y Facturar remisiones.
      ...(['receivable', 'apply-payments', 'remissions'].includes(this.activeTab()) ? {} : { cliente: null, cobranza: null }),
    };
  }

  private syncSharedQuery(): void {
    void replaceQuery(this.router, this.route, this.sharedQueryPatch());
  }

  private reloadActiveTab(): void {
    this.reloadToken.update((v) => v + 1);
  }

  private isAccountingTab(tabId: string): tabId is AccountingTab {
    if (tabId === this.complementsTab.id) return this.canSeeComplements();
    return [this.applyPaymentsTab.id, this.remissionsTab.id, 'credit-approvals'].includes(tabId) || this.menuTabs.some((tab) => tab.id === tabId);
  }

  private emptyPosSummary(): PosDaySummary {
    return {
      orders_entered: 0,
      amount_entered: 0,
      orders_collected: 0,
      amount_collected: 0,
      orders_pending: 0,
      amount_pending: 0,
      orders_for_shipping: 0,
      amount_for_shipping: 0,
      orders_for_shipping_pending: 0,
    };
  }
}
