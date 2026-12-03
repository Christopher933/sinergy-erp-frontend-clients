import { Component, OnInit, signal, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { MatDialogRef, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { LucideAngularModule, X } from 'lucide-angular';
import { combineLatest, startWith, debounceTime, distinctUntilChanged, forkJoin, fromEvent, map, Observable, of, switchMap } from 'rxjs';
import { ButtonComponent } from '../../../../core/components/button/button.component';
import { InputComponent } from '../../../../core/components/input/input.component';
import { SelectComponent, ISelect } from '../../../../core/components/select/select.component';
import { ContractService } from '../../services/contract.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { PropertyService } from '../../../properties/services/property.service';
import { UserService } from '../../../rbac-tenant-ui/services/user.service';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { CreateContractDto } from '../../models/contract.model';
import {
  CONTRACT_SALE_KIND_HINTS,
  CONTRACT_SALE_KIND_NAMES,
  CONTRACT_SALE_KIND_ORDER,
  ContractSaleKind,
} from '../../utils/contract-sale-type';
import { CustomerEditModalComponent } from '../../../customers/components/customer-edit-modal/customer-edit-modal.component';
import { CUSTOMER_FORM_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { LeadService } from '../../../../core/services/leads.service';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { emptyFiscalSelectConfig, toFiscalSelectData } from '../../utils/contract-fiscal-select.util';
import {
  DEFAULT_LATE_INTEREST_GRACE_DAYS,
  DEFAULT_LATE_INTEREST_RATE_PERCENT,
} from '../../utils/late-interest';

/**
 * Convierte montos del formulario a número.
 * Evita parseFloat('36,000') === 36; acepta miles con coma (36,000), decimal (36000,50), EU (1.234,56).
 */
function parseContractAmount(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const raw = String(value).trim().replace(/\s/g, '').replace(/\u00a0/g, '');
  if (!raw) return 0;

  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)) {
    return parseFloat(raw.replace(/,/g, '')) || 0;
  }
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw)) {
    const withoutThousands = raw.replace(/\./g, '');
    return parseFloat(withoutThousands.replace(',', '.')) || 0;
  }
  if (/^\d+,\d{1,2}$/.test(raw)) {
    return parseFloat(raw.replace(',', '.')) || 0;
  }
  const fallback = raw.replace(/,/g, '');
  const n = parseFloat(fallback);
  return Number.isFinite(n) ? n : 0;
}

function contractMoneyValidator(control: AbstractControl): ValidationErrors | null {
  const raw = control.value;
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
    return { required: true };
  }
  const n = parseContractAmount(raw);
  if (!Number.isFinite(n) || n < 0) {
    return { min: true };
  }
  return null;
}

/** Permite vacío o 0 (meta de enganche desconocida al crear). */
function contractMoneyOptionalValidator(control: AbstractControl): ValidationErrors | null {
  const raw = control.value;
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
    return null;
  }
  const n = parseContractAmount(raw);
  if (!Number.isFinite(n) || n < 0) {
    return { min: true };
  }
  return null;
}

@Component({
  selector: 'app-contract-create-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatAutocompleteModule,
    LucideAngularModule,
    ButtonComponent,
    InputComponent,
    SelectComponent,
  ],
  templateUrl: './contract-create-modal.component.html',
  styleUrls: ['./contract-create-modal.component.scss']
})
export class ContractCreateModalComponent implements OnInit, AfterViewInit {
  readonly X = X;

  @ViewChild('customerAutocompleteTrigger', { read: MatAutocompleteTrigger }) customerAutocompleteTrigger: MatAutocompleteTrigger;
  @ViewChild('propertyAutocompleteTrigger', { read: MatAutocompleteTrigger }) propertyAutocompleteTrigger: MatAutocompleteTrigger;
  @ViewChild('sellerAutocompleteTrigger', { read: MatAutocompleteTrigger }) sellerAutocompleteTrigger: MatAutocompleteTrigger;
  @ViewChild('modalBody') modalBody: ElementRef;

  // Signals para estado reactivo
  loading = signal(false);
  step = signal(0);
  /** Tipo de venta elegido: Pago de contado, Contado en parcialidades o Financiamiento. */
  readonly saleKind = signal<ContractSaleKind | null>(null);
  readonly saleKindOptions = CONTRACT_SALE_KIND_ORDER.map((kind) => ({
    kind,
    name: CONTRACT_SALE_KIND_NAMES[kind],
    hint: CONTRACT_SALE_KIND_HINTS[kind],
  }));
  readonly steps = [
    { id: 'parties', label: 'Partes' },
    { id: 'price', label: 'Precio' },
    { id: 'terms', label: 'Pago' },
    { id: 'close', label: 'Cierre' },
  ];
  customers = signal<any[]>([]);
  filteredCustomers = signal<any[]>([]);
  properties = signal<any[]>([]);
  filteredProperties = signal<any[]>([]);
  sellers = signal<any[]>([]);
  filteredSellers = signal<any[]>([]);
  filteredLeads = signal<any[]>([]);
  selectedLead = signal<any | null>(null);
  leadListOpen = signal(false);
  propertyListPrice = signal<number | null>(null);
  /** El API entrega máximo 100 lotes por página; manzana 5 queda después de ese corte. */
  private readonly disponiblePageSize = 100;
  private readonly disponibleMaxPages = 10;
  private propertyLookupRequest = 0;
  
  // Signals para valores formateados
  formattedRemainingBalance = signal<string>('0.00');
  formattedMonthlyPayment = signal<string>('0.00');

  // Formulario reactivo
  form: FormGroup;

  // Configuraciones para selects
  currencySelectConfig: ISelect = {
    placeholder: 'Selecciona una moneda',
    data: [
      { value: 'USD', label: 'USD - Dólar' },
      { value: 'MXN', label: 'MXN - Peso Mexicano' },
      { value: 'EUR', label: 'EUR - Euro' }
    ],
    value: 'value',
    option: 'label',
    form_control: null
  };

  statusSelectConfig: ISelect = {
    placeholder: 'Selecciona un estado',
    data: [
      { value: 'activo', label: 'Activo' },
      { value: 'completado', label: 'Completado' },
      { value: 'cancelado', label: 'Cancelado' },
      { value: 'suspendido', label: 'Suspendido' }
    ],
    value: 'value',
    option: 'label',
    form_control: null
  };

  fiscalSelectConfig: ISelect = emptyFiscalSelectConfig();

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<ContractCreateModalComponent>,
    private contractService: ContractService,
    private customerService: CustomerService,
    private propertyService: PropertyService,
    private userService: UserService,
    private interceptorService: InterceptorService,
    private dialog: MatDialog,
    private leadService: LeadService,
    private fiscalConfigService: FiscalConfigurationService
  ) {
    this.form = this.fb.group({
      // Búsqueda y selección
      customer_search: [''],
      customer_id: [null, Validators.required],
      property_search: [''],
      property_id: ['', Validators.required],
      seller_search: [''],
      seller_id: [null],
      lead_search: [''],
      lead_id: [null],
      list_price: [null, [contractMoneyOptionalValidator]],

      // Datos del contrato
      contract_date: [this.getTodayDate(), Validators.required],
      total_price: [0, [contractMoneyValidator]],
      down_payment: [0, [contractMoneyValidator]],
      sale_type: [null, Validators.required],
      cash_paid_in_full: [false],
      payment_months: [null],
      first_payment_date: [''],
      interest_rate: [DEFAULT_LATE_INTEREST_RATE_PERCENT, [Validators.required, Validators.min(0), Validators.max(100)]],
      payment_due_day: [DEFAULT_LATE_INTEREST_GRACE_DAYS, [Validators.required, Validators.min(0), Validators.max(365)]],
      currency: ['USD', Validators.required], // Dólar por defecto; si el lote trae otra moneda, se toma la del lote.
      status: ['activo', Validators.required],
      fiscal_configuration_id: [null, Validators.required],
      notes: [''],

      // Campos calculados (readonly en UI)
      remaining_balance: [{ value: 0, disabled: true }],
      monthly_payment: [{ value: 0, disabled: true }],

      // Enganche financiado: solo habilita la pestaña; cuotas se generan en detalle
      down_payment_financed: [false]
    });

    // Vincular form controls a las configuraciones de select
    this.currencySelectConfig.form_control = this.form.get('currency');
    this.statusSelectConfig.form_control = this.form.get('status');
    this.fiscalSelectConfig.form_control = this.form.get('fiscal_configuration_id');
  }

  ngOnInit(): void {
    this.initializeForm();
    this.setupCalculations();
    this.setupDownPaymentFinancingRules();
    this.setupSaleTypeRules();
    this.loadInitialData();
    this.loadFiscalConfigurations();
  }

  /** Al financiar enganche: meta opcional (puede ser 0); sin meses/fechas en el alta. */
  private setupDownPaymentFinancingRules(): void {
    const financed = this.form.get('down_payment_financed')!;
    const downPayment = this.form.get('down_payment')!;

    const apply = (isFinanced: boolean) => {
      if (this.form.get('sale_type')?.value === 'cash') {
        downPayment.clearValidators();
      } else if (isFinanced) {
        downPayment.setValidators([contractMoneyOptionalValidator]);
      } else {
        downPayment.setValidators([contractMoneyValidator]);
      }
      downPayment.updateValueAndValidity({ emitEvent: false });
    };

    apply(!!financed.value);
    financed.valueChanges.subscribe((v) => apply(!!v));
  }

  private setupSaleTypeRules(): void {
    const saleType = this.form.get('sale_type')!;
    const apply = (value: string | null) => {
      const months = this.form.get('payment_months')!;
      const first = this.form.get('first_payment_date')!;
      const down = this.form.get('down_payment')!;
      const interest = this.form.get('interest_rate')!;
      const due = this.form.get('payment_due_day')!;
      if (value === 'cash') {
        months.clearValidators();
        first.clearValidators();
        down.clearValidators();
        interest.clearValidators();
        due.clearValidators();
      } else if (value === 'financed') {
        months.setValidators([Validators.required, Validators.min(1)]);
        first.setValidators([Validators.required]);
        interest.setValidators([Validators.required, Validators.min(0), Validators.max(100)]);
        due.setValidators([Validators.required, Validators.min(0), Validators.max(365)]);
        down.setValidators(
          this.form.get('down_payment_financed')?.value
            ? [contractMoneyOptionalValidator]
            : [contractMoneyValidator],
        );
      }
      for (const control of [months, first, down, interest, due]) {
        control.updateValueAndValidity({ emitEvent: false });
      }
      this.calculateRemainingBalance();
      this.calculateMonthlyPayment();
    };
    apply(saleType.value);
    saleType.valueChanges.subscribe((value) => apply(value));
  }

  /**
   * Pago de contado: cash sin enganche en pagos.
   * Contado en parcialidades: cash con enganche en pagos (meta = precio total).
   * Financiamiento: financed; el enganche en pagos queda como opción.
   */
  setSaleKind(kind: ContractSaleKind): void {
    const previous = this.saleKind();
    this.saleKind.set(kind);
    if (kind === 'financing') {
      this.form.patchValue({ sale_type: 'financed' });
      if (previous !== 'financing') {
        this.form.patchValue({ down_payment_financed: false });
      }
      if (!this.form.get('payment_months')?.value) {
        this.form.patchValue({ payment_months: null });
      }
      return;
    }
    this.form.patchValue({ sale_type: 'cash' });
    this.form.patchValue({
      down_payment_financed: kind === 'cash_installments',
      ...(kind === 'cash_installments' ? { cash_paid_in_full: false } : {}),
    });
  }

  get saleKindName(): string {
    const kind = this.saleKind();
    return kind ? CONTRACT_SALE_KIND_NAMES[kind] : '—';
  }

  goBack(): void {
    this.step.update((current) => Math.max(0, current - 1));
    this.scrollBody();
  }

  goNext(): void {
    if (!this.validateStep(this.step())) {
      return;
    }
    this.step.update((current) => Math.min(this.steps.length - 1, current + 1));
    this.scrollBody();
  }

  goTo(index: number): void {
    if (index < 0 || index >= this.steps.length || index === this.step()) {
      return;
    }
    if (index < this.step()) {
      this.step.set(index);
      this.scrollBody();
      return;
    }
    for (let i = this.step(); i < index; i++) {
      if (!this.validateStep(i)) {
        this.step.set(i);
        this.scrollBody();
        return;
      }
    }
    this.step.set(index);
    this.scrollBody();
  }

  private scrollBody(): void {
    this.modalBody?.nativeElement?.scrollTo?.({ top: 0 });
  }

  private validateStep(index: number): boolean {
    const fieldsByStep = [
      ['customer_id', 'property_id', 'fiscal_configuration_id'],
      ['contract_date', 'total_price', 'currency'],
      ['sale_type'],
      [],
    ];
    const fields = [...(fieldsByStep[index] ?? [])];
    if (index === 2 && this.form.get('sale_type')?.value === 'financed') {
      fields.push('payment_months', 'first_payment_date', 'down_payment', 'interest_rate', 'payment_due_day');
    }
    let valid = true;
    for (const name of fields) {
      const control = this.form.get(name);
      control?.markAsTouched();
      control?.updateValueAndValidity();
      if (control?.invalid) {
        valid = false;
      }
    }
    if (index === 1) {
      const total = parseContractAmount(this.form.get('total_price')?.value);
      if (!(total > 0)) {
        this.form.get('total_price')?.setErrors({ min: true });
        this.form.get('total_price')?.markAsTouched();
        valid = false;
      }
    }
    if (index === 2 && this.form.get('sale_type')?.value === 'financed') {
      const total = parseContractAmount(this.form.get('total_price')?.value);
      const down = parseContractAmount(this.form.get('down_payment')?.value);
      if (down > total) {
        valid = false;
      }
    }
    if (!valid) {
      this.interceptorService.openSnackbar({
        type: 'warning',
        title: 'Falta un dato',
        message: index === 2 && !this.form.get('sale_type')?.value
          ? 'Elige el tipo de venta'
          : 'Completa los campos de este paso',
      });
    }
    return valid;
  }

  get isCashSale(): boolean {
    return this.form.get('sale_type')?.value === 'cash';
  }

  get isFinancedSale(): boolean {
    return this.form.get('sale_type')?.value === 'financed';
  }

  get cashAlreadyPaid(): boolean {
    return !!this.form.get('cash_paid_in_full')?.value;
  }

  reviewAmount(value: unknown): string {
    return this.formatNumber(parseContractAmount(value));
  }

  reviewText(value: unknown, display?: (item: any) => string): string {
    if (value == null || value === '') return '—';
    if (typeof value === 'string') return value;
    return display ? display(value) || '—' : '—';
  }

  ngAfterViewInit(): void {
    // Cerrar autocompletados cuando se hace scroll en el modal
    if (this.modalBody) {
      fromEvent(this.modalBody.nativeElement, 'scroll').subscribe(() => {
        if (this.customerAutocompleteTrigger?.panelOpen) {
          this.customerAutocompleteTrigger.closePanel();
        }
        if (this.propertyAutocompleteTrigger?.panelOpen) {
          this.propertyAutocompleteTrigger.closePanel();
        }
      });
    }
  }

  private getTodayDate(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  initializeForm(): void {
    // Configurar debouncing para búsqueda de clientes
    this.form.get('customer_search')!.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged()
      )
      .subscribe(searchTerm => {
        this.filterCustomers(searchTerm || '');
      });

    // Configurar debouncing para búsqueda de propiedades
    this.form.get('property_search')!.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged()
      )
      .subscribe(searchTerm => {
        this.filterProperties(searchTerm || '');
      });

    // Configurar debouncing para búsqueda de vendedores
    this.form.get('seller_search')!.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged()
      )
      .subscribe(searchTerm => {
        this.filterSellers(searchTerm || '');
      });

    this.form.get('lead_search')!.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(value => this.onLeadSearch(value));
  }

  setupCalculations(): void {
    combineLatest([
      this.form.get('total_price')!.valueChanges.pipe(startWith(this.form.get('total_price')!.value)),
      this.form.get('down_payment')!.valueChanges.pipe(startWith(this.form.get('down_payment')!.value)),
      this.form.get('down_payment_financed')!.valueChanges.pipe(startWith(this.form.get('down_payment_financed')!.value)),
      this.form.get('sale_type')!.valueChanges.pipe(startWith(this.form.get('sale_type')!.value)),
      this.form.get('cash_paid_in_full')!.valueChanges.pipe(startWith(this.form.get('cash_paid_in_full')!.value)),
    ]).subscribe(() => {
      this.calculateRemainingBalance();
    });

    combineLatest([
      this.form.get('remaining_balance')!.valueChanges.pipe(startWith(this.form.get('remaining_balance')!.value)),
      this.form.get('payment_months')!.valueChanges.pipe(startWith(this.form.get('payment_months')!.value)),
      this.form.get('down_payment')!.valueChanges.pipe(startWith(this.form.get('down_payment')!.value)),
      this.form.get('down_payment_financed')!.valueChanges.pipe(startWith(this.form.get('down_payment_financed')!.value)),
      this.form.get('sale_type')!.valueChanges.pipe(startWith(this.form.get('sale_type')!.value)),
    ]).subscribe(() => {
      this.calculateMonthlyPayment();
    });
  }

  loadInitialData(): void {
    // Cargar datos en paralelo usando forkJoin
    // Usar limit máximo permitido por el API
    const propertyRequest = ++this.propertyLookupRequest;
    forkJoin({
      customers: this.customerService.getCustomers({ limit: 100 }),
      properties: this.fetchDisponibleProperties(),
      sellers: this.userService.getUsers()
    }).subscribe({
      next: ({ customers, properties, sellers }) => {
        // Procesar clientes - manejar tanto respuestas paginadas como arrays directos
        let customerData = [];
        if (customers.data) {
          customerData = customers.data;
        } else if (Array.isArray(customers)) {
          customerData = customers;
        } else if (customers.results) {
          customerData = customers.results;
        }
        
        this.customers.set(customerData);
        this.filteredCustomers.set(customerData);

        if (propertyRequest === this.propertyLookupRequest) {
          this.properties.set(properties);
          this.filteredProperties.set(properties);
        }

        // Procesar vendedores
        let sellerData = [];
        if (sellers && Array.isArray(sellers)) {
          sellerData = sellers;
        }
        
        this.sellers.set(sellerData);
        this.filteredSellers.set(sellerData);
      },
      error: (err) => {
        // Manejar errores globales
        console.error('Error loading initial data:', err);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudieron cargar los datos iniciales'
        });
      }
    });
  }

  private loadFiscalConfigurations(): void {
    this.fiscalConfigService.listFiscalConfigurations({ status: 'active', limit: 100 }).subscribe({
      next: (res) => {
        const rows = res?.data ?? [];
        this.fiscalSelectConfig = {
          ...this.fiscalSelectConfig,
          data: toFiscalSelectData(rows),
          loading: false,
        };
        if (!this.form.get('fiscal_configuration_id')?.value && rows.length === 1) {
          this.form.patchValue({ fiscal_configuration_id: rows[0].id });
        }
      },
      error: () => {
        this.fiscalSelectConfig = { ...this.fiscalSelectConfig, loading: false };
      },
    });
  }

  loadCustomers(): void {
      this.customerService.getCustomers({ limit: 100 }).subscribe({
        next: (response) => {
          // Manejar diferentes formatos de respuesta
          let customerData = [];
          if (response.data) {
            customerData = response.data;
          } else if (Array.isArray(response)) {
            customerData = response;
          } else if (response.results) {
            customerData = response.results;
          }
          
          this.customers.set(customerData);
          this.filteredCustomers.set(customerData);
        },
        error: (err) => {
          console.error('Error loading customers:', err);
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: 'No se pudieron cargar los clientes'
          });
        }
      });
    }


  loadAvailableProperties(): void {
    this.filterProperties('');
  }

  /**
   * Lotes disponibles para el alta.
   * Sin texto: todas las páginas (el tope de 100 deja fuera manzana 5).
   * Con texto: búsqueda en servidor, una página.
   */
  private fetchDisponibleProperties(search = ''): Observable<any[]> {
    const term = search.trim();
    return this.propertyService.getProperties({
      status: 'disponible',
      limit: this.disponiblePageSize,
      page: 1,
      ...(term ? { search: term } : {}),
    }).pipe(
      switchMap((first) => {
        const firstRows = this.readPropertyRows(first);
        const totalPages = Math.min(Number(first?.totalPages) || 1, this.disponibleMaxPages);
        if (term || totalPages <= 1) {
          return of(firstRows);
        }
        const rest = [];
        for (let page = 2; page <= totalPages; page++) {
          rest.push(
            this.propertyService.getProperties({
              status: 'disponible',
              limit: this.disponiblePageSize,
              page,
            }),
          );
        }
        return forkJoin(rest).pipe(
          map((pages) => firstRows.concat(...pages.map((page) => this.readPropertyRows(page)))),
        );
      }),
    );
  }

  private readPropertyRows(response: any): any[] {
    if (Array.isArray(response?.data)) {
      return response.data;
    }
    if (Array.isArray(response)) {
      return response;
    }
    if (Array.isArray(response?.results)) {
      return response.results;
    }
    return [];
  }

  filterCustomers(searchTerm: string): void {
    if (!searchTerm || searchTerm.trim().length === 0) {
      // Si no hay término de búsqueda, cargar los primeros 100 clientes
      this.customerService.getCustomers({ limit: 100 }).subscribe({
        next: (response) => {
          let customerData = [];
          if (response.data) {
            customerData = response.data;
          } else if (Array.isArray(response)) {
            customerData = response;
          } else if (response.results) {
            customerData = response.results;
          }
          this.filteredCustomers.set(customerData);
        },
        error: (err) => {
          console.error('Error loading customers:', err);
        }
      });
      return;
    }

    // Búsqueda en el servidor usando el parámetro search
    this.customerService.getCustomers({ search: searchTerm.trim(), limit: 100 }).subscribe({
      next: (response) => {
        let customerData = [];
        if (response.data) {
          customerData = response.data;
        } else if (Array.isArray(response)) {
          customerData = response;
        } else if (response.results) {
          customerData = response.results;
        }
        this.filteredCustomers.set(customerData);
      },
      error: (err) => {
        console.error('Error searching customers:', err);
        this.filteredCustomers.set([]);
      }
    });
  }

  filterProperties(searchTerm: unknown): void {
    if (typeof searchTerm !== 'string') {
      return;
    }

    const requestId = ++this.propertyLookupRequest;
    this.fetchDisponibleProperties(searchTerm).subscribe({
      next: (rows) => {
        if (requestId !== this.propertyLookupRequest) {
          return;
        }
        this.properties.set(rows);
        this.filteredProperties.set(rows);
      },
      error: () => {
        if (requestId !== this.propertyLookupRequest) {
          return;
        }
        this.filteredProperties.set([]);
      },
    });
  }

  filterSellers(searchTerm: string): void {
    if (!searchTerm || searchTerm.trim().length === 0) {
      this.filteredSellers.set(this.sellers());
      return;
    }

    // Filtrar localmente por nombre o email
    const term = searchTerm.toLowerCase();
    const filtered = this.sellers().filter(seller =>
      (seller.first_name?.toLowerCase().includes(term) || '') ||
      (seller.last_name?.toLowerCase().includes(term) || '') ||
      (seller.email?.toLowerCase().includes(term) || '')
    );

    this.filteredSellers.set(filtered);
  }

  onCustomerSelected(customer: any): void {
    this.form.patchValue({
      customer_id: customer.id
    });
  }

  onPropertySelected(property: any): void {
    const listPrice = property.list_price ?? property.total_price ?? null;
    this.propertyListPrice.set(listPrice);
    this.form.patchValue({
      property_id: property.id,
      total_price: property.total_price,
      list_price: listPrice,
      // La moneda sale del lote (como dice el formulario); sin moneda, dólar.
      currency: String(property.currency || 'USD').toUpperCase() === 'MXN' ? 'MXN' : 'USD',
    });
  }

  onLeadFocus(): void {
    this.leadListOpen.set(true);
    this.filterLeads(this.leadSearchTerm());
  }

  onLeadSearch(value: unknown): void {
    if (value && typeof value !== 'string') return;
    const term = typeof value === 'string' ? value : '';
    const selected = this.selectedLead();
    if (selected && term === this.leadLabel(selected)) return;
    if (selected && term !== this.leadLabel(selected)) {
      this.selectedLead.set(null);
      this.form.patchValue({ lead_id: null }, { emitEvent: false });
    }
    this.leadListOpen.set(true);
    this.filterLeads(term);
  }

  onLeadSelected(lead: any): void {
    this.selectedLead.set(lead);
    this.leadListOpen.set(false);
    this.form.patchValue({
      lead_id: lead.id,
      lead_search: this.leadLabel(lead),
    }, { emitEvent: false });
  }

  leadLabel(lead: any): string {
    if (!lead) return '';
    const name = [lead.name, lead.lastname].filter(Boolean).join(' ').trim();
    return name || lead.email || 'Lead';
  }

  leadOrigin(lead: any): string {
    const group = lead?.group?.name;
    const source = typeof lead?.source === 'string' ? lead.source.trim() : '';
    return [group, source].filter(Boolean).join(' · ') || 'Sin origen';
  }

  leadHint(): string {
    const lead = this.selectedLead();
    if (!lead) return '';
    if (lead.customer_id) {
      return `Ya está ligado a un cliente. Origen: ${this.leadOrigin(lead)}.`;
    }
    return 'Al guardar se relaciona este cliente al lead.';
  }

  leadSearchTerm(): string {
    const value = this.form.get('lead_search')?.value;
    return typeof value === 'string' ? value.trim() : '';
  }

  filterLeads(searchTerm: string): void {
    const term = (searchTerm || '').trim();
    const params = term ? { search: term, limit: 12 } : { limit: 12 };
    this.leadService.getLeads(params).subscribe({
      next: (response) => {
        const data = response.data ?? response.results ?? (Array.isArray(response) ? response : []);
        this.filteredLeads.set(data);
      },
      error: () => this.filteredLeads.set([]),
    });
  }

  get formattedPropertyListPrice(): string {
    const v = this.propertyListPrice();
    return v != null ? this.formatNumber(v) : '—';
  }

  onSellerSelected(seller: any): void {
    this.form.patchValue({
      seller_id: seller.id
    });
  }

  displaySeller(seller: any): string {
    return seller ? `${seller.first_name} ${seller.last_name} (${seller.email})` : '';
  }

  openCreateCustomerModal(): void {
    const dialogRef = this.dialog.open(CustomerEditModalComponent, {
      ...CUSTOMER_FORM_DIALOG_CONFIG,
      data: { customer: null }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        // Recargar clientes cuando se crea uno nuevo
        this.loadCustomers();
      }
    });
  }

  calculateRemainingBalance(): void {
    const totalPrice = parseContractAmount(this.form.get('total_price')!.value);
    const downPayment = parseContractAmount(this.form.get('down_payment')!.value);
    const isFinanced = !!this.form.get('down_payment_financed')!.value;
    const isCash = this.form.get('sale_type')!.value === 'cash';
    const paidInFull = !!this.form.get('cash_paid_in_full')!.value;
    const remainingBalance = isCash
      ? (paidInFull ? 0 : totalPrice)
      : isFinanced
        ? totalPrice
        : totalPrice - downPayment;

    this.form.get('remaining_balance')!.setValue(remainingBalance, { emitEvent: true });
    this.formattedRemainingBalance.set(this.formatNumber(remainingBalance));
  }

  get isDownPaymentFinanced(): boolean {
    return !!this.form.get('down_payment_financed')?.value;
  }

  calculateMonthlyPayment(): void {
    if (this.form.get('sale_type')!.value === 'cash') {
      this.form.get('monthly_payment')!.setValue(0, { emitEvent: false });
      this.formattedMonthlyPayment.set(this.formatNumber(0));
      return;
    }
    const totalPrice = parseContractAmount(this.form.get('total_price')!.value);
    const remainingBalance = parseContractAmount(this.form.get('remaining_balance')!.value);
    const paymentMonths = Math.round(parseContractAmount(this.form.get('payment_months')!.value));
    const isFinanced = !!this.form.get('down_payment_financed')!.value;
    const target = parseContractAmount(this.form.get('down_payment')!.value);
    const balanceAfterDownPayment = isFinanced
      ? (target > 0 ? Math.max(0, totalPrice - target) : 0)
      : remainingBalance;

    const monthlyPayment = !paymentMonths ? 0 : balanceAfterDownPayment / paymentMonths;

    this.form.get('monthly_payment')!.setValue(monthlyPayment, { emitEvent: false });
    this.formattedMonthlyPayment.set(this.formatNumber(monthlyPayment));
  }

  displayCustomer(customer: any): string {
    return customer ? `${customer.name} ${customer.lastname} (${customer.email})` : '';
  }

  displayProperty(property: any): string {
    if (!property || typeof property !== 'object') {
      return '';
    }
    const price = Number(property.total_price);
    const priceLabel = Number.isFinite(price) ? price.toLocaleString('es-MX') : '';
    return `${property.code} - ${property.name} (Mz: ${property.block ?? '—'}, ${priceLabel})`;
  }

  formatNumber(value: number | null | undefined): string {
    if (value === null || value === undefined || isNaN(value)) {
      return '0';
    }
    return value.toLocaleString('es-MX', { 
      minimumFractionDigits: 2, 
      maximumFractionDigits: 2 
    });
  }

  submit(): void {
    if (this.step() < this.steps.length - 1) {
      this.goNext();
      return;
    }
    for (let i = 0; i < this.steps.length; i++) {
      if (!this.validateStep(i)) {
        this.step.set(i);
        this.scrollBody();
        return;
      }
    }

    const totalPrice = parseContractAmount(this.form.get('total_price')!.value);
    const downPayment = parseContractAmount(this.form.get('down_payment')!.value);
    const isCash = this.isCashSale;
    const cashInstallments = isCash && this.saleKind() === 'cash_installments';
    const downPaymentFinanced = !!this.form.get('down_payment_financed')!.value && (!isCash || cashInstallments);

    if (!isCash && downPayment > totalPrice) {
      this.interceptorService.openSnackbar({
        type: 'error',
        title: 'Error',
        message: 'El enganche no puede ser mayor al precio total'
      });
      this.step.set(2);
      return;
    }

    const contractDate = this.form.get('contract_date')!.value;
    const payload: CreateContractDto = {
      customer_id: this.form.get('customer_id')!.value,
      property_id: this.form.get('property_id')!.value,
      seller_id: this.form.get('seller_id')!.value || undefined,
      contract_date: contractDate,
      total_price: totalPrice,
      sale_type: isCash ? 'cash' : 'financed',
      down_payment: isCash || downPaymentFinanced ? 0 : downPayment,
      payment_months: isCash
        ? 0
        : Math.max(1, Math.round(parseContractAmount(this.form.get('payment_months')!.value) || 1)),
      first_payment_date: isCash ? contractDate : this.form.get('first_payment_date')!.value,
      currency: this.form.get('currency')!.value,
      status: isCash
        ? (this.cashAlreadyPaid && !cashInstallments ? 'completado' : 'activo')
        : this.form.get('status')!.value,
      fiscal_configuration_id: this.form.get('fiscal_configuration_id')!.value,
      notes: this.form.get('notes')!.value || undefined
    };

    if (isCash) {
      payload.cash_paid_in_full = cashInstallments ? false : this.cashAlreadyPaid;
      payload.interest_rate = null;
      payload.payment_due_day = null;
    } else {
      payload.interest_rate = Number(this.form.get('interest_rate')!.value ?? DEFAULT_LATE_INTEREST_RATE_PERCENT);
      payload.payment_due_day = Number(this.form.get('payment_due_day')!.value ?? DEFAULT_LATE_INTEREST_GRACE_DAYS);
    }

    if (downPaymentFinanced) {
      payload.down_payment_financed = true;
      // Contado en parcialidades: la meta es el precio total.
      const target = cashInstallments
        ? totalPrice
        : parseContractAmount(this.form.get('down_payment')!.value);
      if (target > 0) {
        payload.down_payment_target = target;
      }
    }

    const listPrice = parseContractAmount(this.form.get('list_price')!.value);
    if (listPrice > 0) {
      payload.list_price = listPrice;
    }
    const leadId = this.form.get('lead_id')!.value;
    if (leadId) {
      payload.lead_id = leadId;
    }

    // Establecer loading signal en true
    this.loading.set(true);

    // Llamar a contractService.createContract(payload)
    this.contractService.createContract(payload).subscribe({
      next: () => {
        // En éxito: establecer loading en false
        this.loading.set(false);
        // Mostrar snackbar de éxito
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Contrato creado correctamente'
        });
        // Cerrar modal con dialogRef.close(true)
        this.dialogRef.close(true);
      },
      error: (err) => {
        // En error: establecer loading en false
        this.loading.set(false);
        // Mostrar snackbar de error con mensaje del servidor
        const message = err.error?.message || 'No se pudo crear el contrato';
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message
        });
        // Mantener modal abierto (no cerrar)
      }
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
