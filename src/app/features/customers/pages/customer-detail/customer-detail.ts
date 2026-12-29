import { Component, ElementRef, OnInit, OnDestroy, effect, signal, untracked, viewChild, NO_ERRORS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiDatePipe } from '../../../../core/pipes/api-date.pipe';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TagModule } from 'primeng/tag';
import { MatCardModule } from '@angular/material/card';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { PolluxErrorStateComponent } from '../../../../core/components/pollux-error-state/pollux-error-state.component';
import { MatDialog } from '@angular/material/dialog';
import { CustomerService, CustomerSalesStats } from '../../../../core/services/customer.service';
import { PropertyService } from '../../../properties/services/property.service';
import { CustomerBillingClassComponent } from '../../components/customer-billing-class/customer-billing-class.component';
import { CustomerBillingClass } from '../../models/customer-billing-class.model';
import { CustomerEditModalComponent } from '../../components/customer-edit-modal/customer-edit-modal.component';
import { CustomerDocumentsComponent } from '../../components/customer-documents/customer-documents.component';
import { CustomerScheduleComponent } from '../../../accounting/components/customer-schedule/customer-schedule.component';
import { ACCOUNTING_PERMISSIONS } from '../../../accounting/config/permissions.config';
import { CustomerSalesOrdersComponent } from '../../components/customer-sales-orders/customer-sales-orders.component';
import { CustomerPurchaseTrendComponent } from '../../components/customer-purchase-trend/customer-purchase-trend.component';
import { CustomerProductInsightsComponent } from '../../components/customer-product-insights/customer-product-insights.component';
import { CustomerConsumptionComponent } from '../../components/customer-consumption/customer-consumption.component';
import { CustomerActivitiesComponent } from '../../components/customer-activities/customer-activities.component';
import { PropertyEditModalComponent } from '../../../properties/components/property-edit-modal/property-edit-modal.component';
import { CUSTOMER_ADDRESS_DIALOG_CONFIG, CUSTOMER_FORM_DIALOG_CONFIG, PROPERTY_FORM_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { ContractDetailModalComponent } from '../../../contracts/components/contract-detail-modal/contract-detail-modal.component';
import { contractSaleBadge } from '../../../contracts/utils/contract-sale-type';
import { Customer, CustomerAddress, CustomerContract, CustomerStatus } from '../../models/customer-group.model';
import { forkJoin, of, Subject } from 'rxjs';
import { catchError, takeUntil } from 'rxjs/operators';
import { PhoneComponent } from '../../../../core/components/phone/phone.component';
import { ButtonComponent } from '../../../../core/components/button/button.component';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { HasEntityDirective } from '../../../../core/directives/has-entity.directive';
import { ArrowLeft, Building2, Mail, MessageCircle, Phone, Receipt, Pencil, MapPin, FileUp, Info, ChevronRight, Plus, LucideAngularModule } from 'lucide-angular';
import { TabItem } from '../../../../core/components/tab/tab.component';
import { AuthService } from '../../../../core/services/auth.service';
import { SalesOrderService } from '../../../sales-orders/services/sales-order.service';
import { defaultSalesOrderRules, LogisticsRouteOption, SalesOrderRules } from '../../../sales-orders/models/sales-order-creation-settings.model';
import { AssignClientRouteModalComponent } from '../../components/assign-client-route-modal/assign-client-route-modal.component';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import {
  getCustomerFullName,
  getCustomerStatusLabel,
  getCustomerStatusPillClass,
} from '../../utils/customer-status.util';
import { getFiscalPersonTypeLabel } from '../../utils/fiscal-person-type.util';
import {
  resolveFiscalCountryLabel,
  resolveFiscalMunicipio,
  resolveFiscalStreet,
} from '../../utils/fiscal-domicile.util';
import { formatAssignedSellerLabel, formatRegisteredByUserLabel } from '../../utils/customer-registration.util';
import { CustomerAddressDialogComponent } from '../../components/customer-address-dialog/customer-address-dialog.component';
import { SlimSwitchComponent } from '../../../../core/components/slim-switch/slim-switch.component';
import { CustomerFiscalCreditsComponent } from '../../components/customer-fiscal-credits/customer-fiscal-credits.component';
import { CustomerProductsComponent } from '../../components/customer-products/customer-products.component';
import { CustomerPriceListsComponent } from '../../components/customer-price-lists/customer-price-lists.component';
import { CustomerAssignmentHistoryComponent } from '../../components/customer-assignment-history/customer-assignment-history.component';
import { unwrapCustomerPayload } from '../../utils/customer-credit.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { FormsModule } from '@angular/forms';
import { CUSTOMER_PERMISSIONS } from '../../config/permissions.config';
import { isMadereriaZonaNorte } from '../../../../core/config/organizations.constants';
import { CustomerSubscriptionsComponent } from '../../components/customer-subscriptions/customer-subscriptions.component';

@Component({
  selector: 'app-customer-detail',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  imports: [
    CommonModule,
    CustomerScheduleComponent,
    CustomerBillingClassComponent,
    RouterLink,
    ApiDatePipe,
    FormsModule,
    TagModule,
    MatCardModule,
    PhoneComponent,
    CustomerDocumentsComponent,
    CustomerSalesOrdersComponent,
    CustomerPurchaseTrendComponent,
    CustomerProductInsightsComponent,
    CustomerConsumptionComponent,
    CustomerActivitiesComponent,
    ButtonComponent,
    LucideAngularModule,
    MatTooltipModule,
    HasPermissionDirective,
    HasEntityDirective,
    SlimSwitchComponent,
    CustomerFiscalCreditsComponent,
    CustomerPriceListsComponent,
    CustomerProductsComponent,
    SpinnerComponent,
    PolluxErrorStateComponent,
    CustomerAssignmentHistoryComponent,
    CustomerSubscriptionsComponent,
  ],
  templateUrl: 'customer-detail.html',
  styleUrl: 'customer-detail.scss'
})
export class CustomerDetail implements OnInit, OnDestroy {
  customer = signal<Customer | null>(null);
  salesStats = signal<CustomerSalesStats | null>(null);
  isLoading = signal(true);
  error = signal<any>(null);
  /** Persona adicional en detalle: colapsable (mismo criterio que el modal). */
  additionalPersonExpanded = signal(false);
  activeInfoTab = signal<'customer' | 'credit' | 'price-lists' | 'products' | 'fiscal' | 'additional' | 'route' | 'registration'>('customer');
  statuses = signal<CustomerStatus[]>([]);
  statusUpdating = signal(false);
  private readonly infoTabs: TabItem[] = [
    { id: 'customer', title: 'Información del Cliente' },
    { id: 'credit', title: 'Crédito' },
    { id: 'price-lists', title: 'Listas de precio' },
    { id: 'products', title: 'Productos' },
    { id: 'fiscal', title: 'Información Fiscal' },
    { id: 'additional', title: 'Información adicional' },
    { id: 'route', title: 'Ruta' },
    { id: 'registration', title: 'Registro' }
  ];
  invoicePrefSaving = signal(false);
  /** Reglas de la organización: productos de interés y remisiones. */
  readonly orderRules = signal<SalesOrderRules>(defaultSalesOrderRules());
  routeSaving = signal(false);
  satConstanciaUploading = signal(false);
  customerId: number | null = null;
  routesEnabled = signal(false);
  routeOptions = signal<LogisticsRouteOption[]>([]);
  private destroy$ = new Subject<void>();

  /** Celular (<768px): la información va en tarjetas deslizables en lugar de tabs. */
  readonly isPhone = signal(false);
  /** Tarjeta visible en el carrusel del celular. */
  readonly infoSlideIndex = signal(0);
  /** Tarjetas ya pintadas: se cargan al acercarse (actual ±1) para no pedir todo de golpe. */
  private readonly renderedInfoSlides = signal<ReadonlySet<string>>(new Set());
  private readonly infoTrack = viewChild<ElementRef<HTMLElement>>('infoTrack');
  private phoneQuery: MediaQueryList | null = null;
  private reducedMotionQuery: MediaQueryList | null = null;
  private infoScrollFrame = 0;
  /** Destino al tocar un punto: evita vibrar en cada tarjeta intermedia del recorrido. */
  private infoSlideTarget: number | null = null;
  private readonly onPhoneQueryChange = (event: MediaQueryListEvent) => this.isPhone.set(event.matches);

  readonly PencilIcon = Pencil;
  readonly ArrowLeftIcon = ArrowLeft;
  readonly BuildingIcon = Building2;
  readonly MailIcon = Mail;
  readonly PhoneIcon = Phone;
  readonly MessageCircleIcon = MessageCircle;

  /** Teléfono en formato internacional (+52…) para llamar o abrir WhatsApp; null si no hay. */
  contactPhoneLink(customer: { phone?: string | null; phone_code?: string | null }): string | null {
    const digits = String(customer?.phone ?? '').replace(/\D/g, '');
    if (digits.length < 7) return null;
    const code = String(customer?.phone_code ?? '').replace(/\D/g, '') || '52';
    return digits.startsWith(code) && digits.length > 10 ? `+${digits}` : `+${code}${digits}`;
  }
  readonly ReceiptIcon = Receipt;
  readonly MapPinIcon = MapPin;
  readonly FileUpIcon = FileUp;
  readonly InfoIcon = Info;
  readonly ChevronRightIcon = ChevronRight;
  readonly PlusIcon = Plus;
  readonly permissions = CUSTOMER_PERMISSIONS;

  routeLabel(): string {
    const id = this.customer()?.default_route_id;
    if (!id) return 'Sin ruta';
    const route = this.routeOptions().find((row) => row.id === id);
    return route ? `${route.name} · ${route.code}` : 'Ruta asignada';
  }

  assignRoute(): void {
    const customer = this.customer();
    if (!customer) return;
    this.dialog
      .open(AssignClientRouteModalComponent, {
        width: '460px',
        maxWidth: '95vw',
        data: {
          customerId: customer.id,
          customerName: customer.name,
          routes: this.routeOptions(),
          selectedRouteId: customer.default_route_id,
          saveAsDefault: true,
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result?.route_id) return;
        if (!this.routeOptions().some((row) => row.id === result.route_id)) {
          this.routeOptions.set([
            ...this.routeOptions(),
            { id: result.route_id, name: result.route_name, code: result.route_code },
          ]);
        }
        this.customer.update((current) =>
          current ? { ...current, default_route_id: result.route_id } : current,
        );
      });
  }

  saveRoute(routeId: string): void {
    const customer = this.customer();
    if (!customer || this.routeSaving()) return;
    const next = routeId || null;
    this.routeSaving.set(true);
    this.customerService.setDefaultRoute(customer.id, next).subscribe({
      next: () => {
        this.customer.update((current) => (current ? { ...current, default_route_id: next } : current));
        this.routeSaving.set(false);
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Se guardó la ruta del cliente',
        });
      },
      error: () => {
        this.routeSaving.set(false);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudo guardar la ruta',
        });
      },
    });
  }

  get showRealEstateSection(): boolean {
    return !isMadereriaZonaNorte(this.authService.user_info?.tenant_id);
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private customerService: CustomerService,
    private propertyService: PropertyService,
    private dialog: MatDialog,
    private authService: AuthService,
    private interceptorService: InterceptorService,
    private salesOrderService: SalesOrderService,
  ) {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.phoneQuery = window.matchMedia('(max-width: 767px)');
      this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.isPhone.set(this.phoneQuery.matches);
      this.phoneQuery.addEventListener('change', this.onPhoneQueryChange);
    }

    // Cuando aparece el carrusel (carga del cliente o cambio a celular) se coloca en
    // la tab activa, sin animación, para respetar ?tab= y lo elegido en escritorio.
    effect(() => {
      const track = this.infoTrack()?.nativeElement;
      if (!track) return;
      untracked(() => {
        const index = Math.max(0, this.visibleInfoTabs().findIndex((tab) => tab.id === this.activeInfoTab()));
        this.infoSlideIndex.set(index);
        this.markInfoSlidesAround(index);
        requestAnimationFrame(() => this.scrollToInfoSlide(index, false));
      });
    });
  }

  visibleInfoTabs(): TabItem[] {
    return this.infoTabs.filter((tab) => {
      if (tab.id === 'additional') return this.orderRules().remissions;
      if (tab.id === 'products') return this.orderRules().customer_products;
      if (tab.id === 'credit') return this.authService.hasPermission(this.permissions.viewCredit);
      if (tab.id === 'route') return this.authService.hasPermission(this.permissions.viewRoute);
      // Listas de precio solo aplican si la organización vende productos.
      if (tab.id === 'price-lists') {
        return ['products', 'sales_orders', 'pos'].some((entity) => this.authService.hasEntityAccess(entity));
      }
      return true;
    });
  }

  ngOnInit() {
    if (['sales_orders', 'pos'].some((entity) => this.authService.hasEntityAccess(entity)) || this.authService.hasPermission(this.permissions.viewRoute)) {
      this.salesOrderService.getCreationSettings().subscribe((settings) => {
        this.orderRules.set(settings.rules);
        this.routesEnabled.set(settings.routes_enabled);
        this.routeOptions.set(settings.routes || []);
      });
    }
    this.loadStatuses();
    this.route.params.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.customerId = Number(params['id']);
      if (this.customerId) {
        this.loadCustomer();
      }
    });
    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe((query) => {
      const tab = query.get('tab');
      if (tab && this.visibleInfoTabs().some((item) => item.id === tab)) {
        this.activeInfoTab.set(tab as 'customer' | 'credit' | 'price-lists' | 'products' | 'fiscal' | 'additional' | 'route' | 'registration');
      }
    });
  }

  ngOnDestroy() {
    this.phoneQuery?.removeEventListener('change', this.onPhoneQueryChange);
    if (this.infoScrollFrame) cancelAnimationFrame(this.infoScrollFrame);
    this.destroy$.next();
    this.destroy$.complete();
  }

  get canUpdateCustomer(): boolean {
    return this.authService.hasEntityPermission('customers', 'Update');
  }

  /** Cada cuándo se le envía su estado de cuenta: solo cobranza. */
  get canSeeCollection(): boolean {
    return this.authService.hasPermission(ACCOUNTING_PERMISSIONS.manageReceivables);
  }

  get canEditStatus(): boolean {
    return this.canUpdateCustomer;
  }

  loadStatuses(): void {
    this.customerService.getCustomerStatuses().pipe(takeUntil(this.destroy$)).subscribe({
      next: (list) => this.statuses.set(list),
    });
  }

  getStatusLabel(customer: Customer): string {
    return getCustomerStatusLabel(customer);
  }

  getStatusPillClass(customer: Customer): string {
    return getCustomerStatusPillClass(customer);
  }

  currentStatusId(customer: Customer): number | null {
    const raw = customer.status_id ?? customer.status?.id;
    if (raw == null || raw === '') return null;
    const id = Number(raw);
    return Number.isFinite(id) ? id : null;
  }

  onStatusChange(nextId: number | string): void {
    const customer = this.customer();
    if (!customer || !this.canEditStatus) return;

    const statusId = Number(nextId);
    if (!Number.isFinite(statusId) || statusId === this.currentStatusId(customer)) {
      return;
    }

    this.statusUpdating.set(true);
    this.customerService
      .updateCustomer(String(customer.id), { status_id: statusId })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          const selected = this.statuses().find((s) => s.id === statusId);
          this.customer.set({
            ...customer,
            status_id: statusId,
            status: selected ?? customer.status,
          });
          this.statusUpdating.set(false);
          this.interceptorService.openSnackbar({
            type: 'success',
            title: 'Éxito',
            message: 'Estatus actualizado',
          });
        },
        error: () => {
          this.statusUpdating.set(false);
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: 'No se pudo actualizar el estatus',
          });
        },
      });
  }

  /**
   * Load customer details + addresses (addresses come from a separate endpoint).
   */
  loadCustomer() {
    if (!this.customerId) return;

    const id = String(this.customerId);
    this.isLoading.set(true);
    this.error.set(null);

    forkJoin({
      customer: this.customerService.getCustomer(id),
      addresses: this.customerService.getCustomerAddresses(id).pipe(
        catchError(() => of([] as CustomerAddress[]))
      ),
      stats: this.authService.hasPermission(this.permissions.viewSales)
        ? this.customerService.getCustomerSalesStats(id).pipe(
            catchError(() => of(null as CustomerSalesStats | null))
          )
        : of(null as CustomerSalesStats | null),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ customer, addresses, stats }) => {
          const unwrapped = unwrapCustomerPayload(customer) ?? (customer as Customer);
          this.customer.set({
            ...unwrapped,
            addresses: this.normalizeAddresses(addresses),
          });
          this.salesStats.set(stats);
          this.additionalPersonExpanded.set(false);
          this.isLoading.set(false);
        },
        error: (error) => {
          this.error.set(error);
          this.isLoading.set(false);
        },
      });
  }

  private normalizeAddresses(payload: unknown): CustomerAddress[] {
    if (Array.isArray(payload)) {
      return payload as CustomerAddress[];
    }
    if (payload && typeof payload === 'object') {
      const data = (payload as { data?: unknown }).data;
      if (Array.isArray(data)) {
        return data as CustomerAddress[];
      }
    }
    return [];
  }

  /**
   * Edit customer
   */
  editCustomer() {
    if (!this.customer() || !this.canUpdateCustomer) return;

    const dialogRef = this.dialog.open(CustomerEditModalComponent, {
      ...CUSTOMER_FORM_DIALOG_CONFIG,
      data: { customer: this.customer() }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadCustomer();
      }
    });
  }

  /**
   * Go back to customers list
   */
  goBack() {
    this.router.navigate(['/customers']);
  }

  /**
   * Navigate to property detail
   */
  navigateToProperty(propertyId: string) {
    this.router.navigate(['/properties/detail', propertyId]);
  }

  /**
   * Open property modal
   */
  openPropertyModal(propertyId: string) {
    this.propertyService.getProperty(propertyId).subscribe({
      next: (property) => {
        this.dialog.open(PropertyEditModalComponent, {
          ...PROPERTY_FORM_DIALOG_CONFIG,
          data: { property }
        });
      },
      error: (error) => {
        console.error('Error loading property:', error);
      }
    });
  }

  /**
   * Open contract modal
   */
  openContractModal(contract: any) {
    this.dialog
      .open(ContractDetailModalComponent, {
        maxWidth: '96vw',
        data: { contract }
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === true || result === 'deleted') {
          this.loadCustomer();
        }
      });
  }

  openAddressDialog(address?: CustomerAddress): void {
    const customer = this.customer();
    if (!customer?.id || !this.canUpdateCustomer) return;

    this.dialog
      .open(CustomerAddressDialogComponent, {
        ...CUSTOMER_ADDRESS_DIALOG_CONFIG,
        data: {
          customerId: String(customer.id),
          address: address ?? null,
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result) {
          this.loadCustomer();
        }
      });
  }

  toggleAdditionalPerson(): void {
    this.additionalPersonExpanded.update((v) => !v);
  }

  setActiveInfoTab(tab: string): void {
    if (this.visibleInfoTabs().some((item) => item.id === tab)) {
      this.activeInfoTab.set(tab as 'customer' | 'credit' | 'price-lists' | 'products' | 'fiscal' | 'additional' | 'route' | 'registration');
    }
  }

  // ---------- Carrusel de información (celular) ----------

  infoSlideLabel(): string {
    return this.visibleInfoTabs()[this.infoSlideIndex()]?.title ?? '';
  }

  isInfoSlideRendered(tabId: string): boolean {
    return this.renderedInfoSlides().has(tabId);
  }

  /** Calcula la tarjeta activa por la posición del scroll (una vez por frame). */
  onInfoTrackScroll(): void {
    if (this.infoScrollFrame) return;
    this.infoScrollFrame = requestAnimationFrame(() => {
      this.infoScrollFrame = 0;
      const track = this.infoTrack()?.nativeElement;
      const step = track ? this.infoSlideStep(track) : 0;
      if (!track || step <= 0) return;
      const count = this.visibleInfoTabs().length;
      const index = Math.min(count - 1, Math.max(0, Math.round(track.scrollLeft / step)));
      this.setInfoSlide(index);
    });
  }

  goToInfoSlide(index: number): void {
    if (index === this.infoSlideIndex()) return;
    this.infoSlideTarget = index;
    // Si el usuario interrumpe el recorrido, se libera el destino.
    setTimeout(() => (this.infoSlideTarget = null), 700);
    this.markInfoSlidesAround(index);
    this.scrollToInfoSlide(index, true);
  }

  private setInfoSlide(index: number): void {
    if (index === this.infoSlideIndex()) return;
    this.infoSlideIndex.set(index);
    this.markInfoSlidesAround(index);
    const tab = this.visibleInfoTabs()[index];
    if (tab) {
      // Mantiene la misma tab si la pantalla vuelve a tablet/escritorio.
      this.activeInfoTab.set(tab.id as 'customer' | 'credit' | 'price-lists' | 'products' | 'fiscal' | 'additional' | 'route' | 'registration');
    }
    if (this.infoSlideTarget !== null) {
      if (index !== this.infoSlideTarget) return;
      this.infoSlideTarget = null;
    }
    // Vibración ligera al cambiar de tarjeta (Android). iOS Safari no la soporta: se omite.
    try {
      navigator.vibrate?.(8);
    } catch {
      /* sin vibración */
    }
  }

  private scrollToInfoSlide(index: number, animate: boolean): void {
    const track = this.infoTrack()?.nativeElement;
    const step = track ? this.infoSlideStep(track) : 0;
    if (!track || step <= 0) return;
    const smooth = animate && !this.reducedMotionQuery?.matches;
    track.scrollTo({ left: index * step, behavior: smooth ? 'smooth' : 'instant' });
  }

  /** Ancho de una tarjeta + separación: distancia entre dos puntos de snap. */
  private infoSlideStep(track: HTMLElement): number {
    const first = track.firstElementChild as HTMLElement | null;
    if (!first) return 0;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return first.getBoundingClientRect().width + gap;
  }

  private markInfoSlidesAround(index: number): void {
    const tabs = this.visibleInfoTabs();
    const ids = [tabs[index - 1], tabs[index], tabs[index + 1]].filter(Boolean).map((tab) => tab.id);
    const current = this.renderedInfoSlides();
    if (ids.every((id) => current.has(id))) return;
    this.renderedInfoSlides.set(new Set([...current, ...ids]));
  }

  /** Pago de contado, Contado en parcialidades o Financiamiento. */
  contractSaleName(contract: CustomerContract): string {
    return contractSaleBadge(contract).name;
  }

  contractSummary() {
    const rows = this.customer()?.contracts ?? [];
    const open = rows.filter((row) => (row.status || '').toLowerCase() !== 'cancelado');
    const completed = rows.filter((row) => (row.status || '').toLowerCase() === 'completado');
    const active = rows.filter((row) => (row.status || '').toLowerCase() === 'activo');
    const latest = [...open].sort((a, b) => String(b.contract_date || '').localeCompare(String(a.contract_date || '')))[0];
    const total = open.reduce((sum, row) => sum + Number(row.total_price || 0), 0);
    const balance = active.reduce((sum, row) => sum + Number(row.remaining_balance || 0), 0);
    return {
      count: open.length,
      cancelled: rows.length - open.length,
      completed: completed.length,
      active: active.length,
      total,
      balance,
      average: open.length ? total / open.length : 0,
      lastDate: latest?.contract_date || null,
      lastNumber: latest?.contract_number || null,
      currency: latest?.currency || 'MXN',
    };
  }

  isWalkInCustomer(customer: Customer): boolean {
    return customer.is_walk_in === true;
  }

  openSatConstanciaPicker(): void {
    if (!this.canEditStatus || this.satConstanciaUploading()) {
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) {
        this.uploadSatConstancia(file);
      }
    };
    input.click();
  }

  uploadSatConstancia(file: File): void {
    const customer = this.customer();
    if (!customer || !this.canEditStatus || this.satConstanciaUploading()) {
      return;
    }
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      this.interceptorService.openSnackbar({
        type: 'error',
        title: 'Archivo',
        message: 'Selecciona el PDF de la constancia del SAT',
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.interceptorService.openSnackbar({
        type: 'error',
        title: 'Archivo',
        message: 'El PDF no puede superar 10 MB',
      });
      return;
    }

    this.satConstanciaUploading.set(true);
    this.customerService
      .applySatConstancia(String(customer.id), file)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const updated = unwrapCustomerPayload(response);
          this.satConstanciaUploading.set(false);
          if (updated) {
            this.customer.set({
              ...customer,
              ...updated,
              addresses: customer.addresses,
            });
          } else {
            this.loadCustomer();
          }
          this.interceptorService.openSnackbar({
            type: 'success',
            title: 'Listo',
            message: 'Se actualizó la información fiscal con la constancia del SAT',
          });
        },
        error: (error) => {
          this.satConstanciaUploading.set(false);
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: resolveHttpErrorMessage(error, 'No se pudo leer la constancia del SAT'),
          });
        },
      });
  }

  onAutoGenerateInvoiceChange(enabled: boolean): void {
    const customer = this.customer();
    if (!customer || !this.canEditStatus || this.invoicePrefSaving()) {
      return;
    }
    this.invoicePrefSaving.set(true);
    this.customerService
      .updateCustomer(String(customer.id), { auto_generate_invoice: enabled })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.invoicePrefSaving.set(false);
          this.customer.set({ ...customer, auto_generate_invoice: enabled });
        },
        error: () => {
          this.invoicePrefSaving.set(false);
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: 'No se pudo guardar la preferencia de factura',
          });
        },
      });
  }

  onBillingClassChange(billingClass: CustomerBillingClass | null): void {
    const customer = this.customer();
    if (!customer || !this.canEditStatus || this.invoicePrefSaving()) return;
    this.invoicePrefSaving.set(true);
    this.customerService
      .updateCustomer(String(customer.id), { billing_class: billingClass })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.invoicePrefSaving.set(false);
          this.customer.set({ ...customer, billing_class: billingClass });
        },
        error: (error) => {
          this.invoicePrefSaving.set(false);
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: resolveHttpErrorMessage(error, 'No se pudo guardar el cambio'),
          });
        },
      });
  }

  registeredFiscalLabel(customer: Customer): string {
    return customer.registered_fiscal_configuration?.razon_social?.trim() || '—';
  }

  registeredBranchLabel(customer: Customer): string {
    return customer.registered_billing_branch?.code?.trim() || '—';
  }

  registeredByLabel(customer: Customer): string {
    return formatRegisteredByUserLabel(customer.registered_by_user);
  }

  customerDisplayName(customer: Customer): string {
    const full = getCustomerFullName(customer);
    if (full !== '—') return full;
    return this.customerCompany(customer) || 'Cliente';
  }

  customerCompany(customer: Customer): string {
    return customer.company_name?.trim() || customer.fiscal_razon_social?.trim() || '';
  }

  customerInitials(customer: Customer): string {
    const first = (customer.name || '').trim().charAt(0);
    const last = (customer.lastname || '').trim().charAt(0);
    const letters = `${first}${last}`.toUpperCase();
    if (letters) return letters;
    const company = this.customerCompany(customer);
    return company.slice(0, 2).toUpperCase() || 'CL';
  }

  formatMoney(value: number | null | undefined, currency = 'MXN'): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value ?? 0));
  }

  assignedSellerLabel(customer: Customer): string {
    return formatAssignedSellerLabel(customer.assigned_seller_user, 'Sin vendedor');
  }

  assignmentHistory(customer: Customer) {
    return customer.assignment_history ?? [];
  }

  /** True si el API devolvió algún dato de contacto adicional. */
  hasAdditionalContact(c: Customer): boolean {
    const t = (s: string | null | undefined) => (s ?? '').trim();
    return !!(
      t(c.additional_name) ||
      t(c.additional_lastname) ||
      t(c.additional_email) ||
      t(c.additional_phone)
    );
  }

  getSeverity(s: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' | null {
    const map: Record<string, 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast'> = {
      'Validado': 'success',
      'Al corriente': 'success',
      'Pagado': 'success',
      'Pendiente': 'warn',
      'Atrasado': 'danger',
      'active': 'success',
      'inactive': 'danger'
    };
    return map[s] ?? 'secondary';
  }

  getFiscalPersonTypeLabel = getFiscalPersonTypeLabel;

  fiscalStreetLabel(customer: Customer): string {
    return resolveFiscalStreet(customer) || '—';
  }

  fiscalMunicipioLabel(customer: Customer): string {
    return resolveFiscalMunicipio(customer) || '—';
  }

  fiscalCountryLabel(customer: Customer): string {
    return resolveFiscalCountryLabel(customer);
  }

  getAddressTypeLabel(type: string | null | undefined): string {
    const map: Record<string, string> = {
      shipping: 'Entrega',
      delivery: 'Entrega',
      billing: 'Facturación',
      other: 'Otra',
    };
    const key = (type ?? '').toLowerCase();
    return map[key] ?? (type ? type.charAt(0).toUpperCase() + type.slice(1) : '—');
  }

  formatAddressLocation(address: CustomerAddress): string {
    return [address.city, address.state, address.postal_code, address.country]
      .map((part) => (part ?? '').trim())
      .filter(Boolean)
      .join(', ');
  }
}
