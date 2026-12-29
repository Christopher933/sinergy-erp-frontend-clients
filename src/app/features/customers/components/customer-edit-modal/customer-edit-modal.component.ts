import { SalesOrderService } from '../../../sales-orders/services/sales-order.service';
import { CustomerBillingClass } from '../../models/customer-billing-class.model';
import { CustomerBillingClassComponent } from '../customer-billing-class/customer-billing-class.component';
import { Component, computed, DestroyRef, Inject, inject, signal, ViewEncapsulation } from '@angular/core';
import { regimenOptionsForPerson } from '../../../sales-orders/models/sales-order-electronic-invoice.model';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { InputComponent } from '../../../../core/components/input/input.component';
import { PhoneCountrySelectComponent } from '../../../../core/components/phone-country-select/phone-country-select.component';
import { PhoneCodeSelectComponent } from '../../../../core/components/phone-code-select/phone-code-select.component';
import { PhoneDigitsDirective } from '../../../../core/directives/phone-digits.directive';
import { LucideAngularModule, X } from 'lucide-angular';
import { CustomerService } from '../../../../core/services/customer.service';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { CustomerGroupDropdownComponent } from '../customer-group-dropdown/customer-group-dropdown.component';
import {
  CheckCustomerDuplicatesDto,
  Customer,
  CustomerDuplicateMatch,
  CustomerRegistrationBranchOption,
  CustomerRegistrationFiscalOption,
  CustomerRegistrationSellerOption,
  CustomerRegistrationUserOption,
  CustomerStatus,
  UpdateCustomerDto,
} from '../../models/customer-group.model';
import { SlimSwitchComponent } from '../../../../core/components/slim-switch/slim-switch.component';
import { CustomerAssignmentHistoryComponent } from '../customer-assignment-history/customer-assignment-history.component';
import { CustomerFiscalCreditsComponent } from '../customer-fiscal-credits/customer-fiscal-credits.component';
import { TabComponent, TabItem } from '../../../../core/components/tab/tab.component';
import { AuthService } from '../../../../core/services/auth.service';
import {
  FISCAL_PERSON_TYPE_OPTIONS,
  inferFiscalPersonTypeFromRfc,
  isValidFiscalPersonType,
  resolveFiscalPersonType,
  sanitizeFiscalPersonTypeForApi,
} from '../../utils/fiscal-person-type.util';
import {
  SAT_COUNTRY_MEX,
  resolveFiscalMunicipio,
  resolveFiscalStreet,
} from '../../utils/fiscal-domicile.util';
import { formatAssignedSellerLabel, formatRegistrationUserOption } from '../../utils/customer-registration.util';
import { CUSTOMER_DUPLICATE_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import {
  CustomerDuplicateWarningDialogComponent,
  CustomerDuplicateWarningResult,
} from '../customer-duplicate-warning-dialog/customer-duplicate-warning-dialog.component';
@Component({
  selector: 'app-customer-edit-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    InputComponent,
    LucideAngularModule,
    CustomerGroupDropdownComponent,
    PhoneCountrySelectComponent,
    PhoneCodeSelectComponent,
    PhoneDigitsDirective,
    TabComponent,
    SlimSwitchComponent,
    CustomerAssignmentHistoryComponent,
    CustomerFiscalCreditsComponent,
    CustomerBillingClassComponent,
  ],
  templateUrl: './customer-edit-modal.html',
  styleUrls: ['./customer-edit-modal.scss'],
  encapsulation: ViewEncapsulation.None
})
export class CustomerEditModalComponent {
  loading = signal(false);
  update = signal(false);
  selectedGroup = signal<any>(null);
  isCreateMode = signal(false);
  /** Leyendo el PDF de la constancia del SAT. */
  satReading = signal(false);
  activeTab = signal<'customer' | 'fiscal' | 'additional' | 'registration' | 'credit'>('customer');

  get tabs(): TabItem[] {
    const items: TabItem[] = [
      { id: 'customer', title: 'Información del Cliente' },
      { id: 'fiscal', title: 'Información Fiscal' },
      ...(this.classifies() ? [{ id: 'additional', title: 'Información adicional' }] : []),
      { id: 'registration', title: 'Registro' },
    ];
    if (!this.isCreateMode() && this.data?.customer?.id) {
      items.push({ id: 'credit', title: 'Crédito' });
    }
    return items;
  }
  /** La organización trabaja con remisiones: el cliente lleva clasificación. */
  readonly classifies = signal(false);
  readonly billingClass = signal<CustomerBillingClass | null>(null);
  registrationFiscals = signal<CustomerRegistrationFiscalOption[]>([]);
  registrationUsers = signal<CustomerRegistrationUserOption[]>([]);
  registrationSellers = signal<CustomerRegistrationSellerOption[]>([]);
  registrationOptionsLoading = signal(false);
  /** Tras “Continuar de todos modos”, no volver a consultar duplicados en este intento. */
  private duplicateWarningAccepted = false;
  readonly fiscalPersonTypeOptions = FISCAL_PERSON_TYPE_OPTIONS;
  /** Tipo de persona para filtrar el catálogo de regímenes. */
  readonly regimenPersonKind = signal<'fisica' | 'moral' | null>(null);
  readonly regimenOptions = computed(() => regimenOptionsForPerson(this.regimenPersonKind()));
  private readonly destroyRef = inject(DestroyRef);
  statuses = signal<CustomerStatus[]>([]);
  statusesLoading = signal(false);
  /** Sección persona adicional: colapsada por defecto en crear; abierta si ya hay datos al editar. */
  additionalPersonExpanded = signal(false);

  readonly X = X;
  form: FormGroup;

  constructor(
    private fb: FormBuilder,
    public dialog: MatDialog,
    public dialog_ref: MatDialogRef<CustomerEditModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: {
      customer: Customer | null;
      initialTab?: 'customer' | 'fiscal' | 'additional' | 'registration' | 'credit';
      onlyCredit?: boolean;
    },
    private customerService: CustomerService,
    private interceptor_service: InterceptorService,
    private authService: AuthService
  ) {
    this.form = this.fb.group({
      name: ['', [Validators.required]],
      lastname: [''],
      email: ['', [Validators.email]],
      phone: ['', [Validators.pattern(/^$|^\d{1,10}$/)]],
      phone_code: ['+52', [Validators.required]],
      phone_country: ['MX', [Validators.required]],
      company_name: [''],
      fiscal_rfc: [''],
      fiscal_razon_social: [''],
      fiscal_person_type: [''],
      fiscal_regimen: [''],
      fiscal_postal_code: ['', [Validators.pattern(/^$|^\d{5}$/)]],
      fiscal_street: [''],
      fiscal_exterior_number: [''],
      fiscal_interior_number: [''],
      fiscal_colonia: [''],
      fiscal_localidad: [''],
      fiscal_municipio: [''],
      fiscal_state: [''],
      fiscal_country: [SAT_COUNTRY_MEX, [Validators.pattern(/^$|^[A-Za-z]{3}$/)]],
      auto_generate_invoice: [false],
      additional_name: [''],
      additional_lastname: [''],
      additional_email: ['', [Validators.email]],
      additional_phone: ['', [Validators.pattern(/^$|^\d{1,10}$/)]],
      additional_phone_code: ['+52'],
      additional_phone_country: ['MX'],
      status_id: [null as number | null],
      registered_fiscal_configuration_id: [''],
      registered_billing_branch_id: [{ value: '', disabled: true }],
      registered_by_user_id: [''],
      assigned_seller_user_id: [''],
    });

    this.billingClass.set(this.data?.customer?.billing_class ?? null);
    if (['sales_orders', 'pos'].some((entity) => this.authService.hasEntityAccess(entity))) {
      inject(SalesOrderService)
        .getCreationSettings()
        .pipe(takeUntilDestroyed())
        .subscribe({ next: ({ rules }) => this.classifies.set(rules.remissions), error: () => undefined });
    }
    if (this.data?.customer) {
      this.isCreateMode.set(false);
      // Clean phone number to remove country code if present
      const cleanPhone = this.data.customer.phone?.replace(/\D/g, '').slice(-10) || '';
      const cleanAdditionalPhone =
        this.data.customer.additional_phone?.replace(/\D/g, '').slice(-10) || '';
      const titularCountry =
        this.data.customer.country || this.data.customer.phone_country || 'MX';
      this.form.patchValue({
        name: this.data.customer.name,
        lastname: this.data.customer.lastname || '',
        email: this.data.customer.email,
        phone: cleanPhone,
        phone_code: this.data.customer.phone_code || '+52',
        phone_country: titularCountry,
        company_name: this.data.customer.company_name || '',
        fiscal_rfc: (this.data.customer.fiscal_rfc || '').toUpperCase(),
        fiscal_razon_social: this.data.customer.fiscal_razon_social || '',
        fiscal_person_type: resolveFiscalPersonType(
          this.data.customer.fiscal_person_type,
          this.data.customer.fiscal_rfc
        ),
        fiscal_regimen: this.data.customer.fiscal_regimen || '',
        fiscal_postal_code: this.data.customer.fiscal_postal_code || '',
        fiscal_street: resolveFiscalStreet(this.data.customer),
        fiscal_exterior_number: this.data.customer.fiscal_exterior_number || '',
        fiscal_interior_number: this.data.customer.fiscal_interior_number || '',
        fiscal_colonia: this.data.customer.fiscal_colonia || '',
        fiscal_localidad: this.data.customer.fiscal_localidad || '',
        fiscal_municipio: resolveFiscalMunicipio(this.data.customer),
        fiscal_state: this.data.customer.fiscal_state || '',
        fiscal_country: (this.data.customer.fiscal_country || SAT_COUNTRY_MEX).trim().toUpperCase(),
        auto_generate_invoice: this.data.customer.auto_generate_invoice === true,
        additional_name: this.data.customer.additional_name || '',
        additional_lastname: this.data.customer.additional_lastname || '',
        additional_email: this.data.customer.additional_email || '',
        additional_phone: cleanAdditionalPhone,
        additional_phone_code: this.data.customer.additional_phone_code || '+52',
        additional_phone_country: this.data.customer.additional_phone_country || 'MX',
        status_id: this.resolveStatusId(this.data.customer),
        registered_fiscal_configuration_id: this.data.customer.registered_fiscal_configuration_id || '',
        registered_billing_branch_id: this.data.customer.registered_billing_branch_id || '',
        registered_by_user_id: this.data.customer.registered_by_user_id || '',
        assigned_seller_user_id: this.data.customer.assigned_seller_user_id || '',
      }, { emitEvent: false });
      if (this.data.customer.registered_fiscal_configuration_id) {
        this.form.get('registered_billing_branch_id')?.enable({ emitEvent: false });
      }
      this.selectedGroup.set(
        this.data.customer.group ??
          (this.data.customer.group_id
            ? { id: this.data.customer.group_id, name: '' }
            : null)
      );
      if (this.customerHasAdditionalPersonData(this.data.customer)) {
        this.additionalPersonExpanded.set(true);
      }
    } else {
      this.isCreateMode.set(true);
      const userId = this.authService.user_info?.sub;
      if (userId) {
        this.form.patchValue({ registered_by_user_id: userId }, { emitEvent: false });
      }
    }
    this.setupRegistrationCascade();
    this.loadStatuses();
    this.loadRegistrationOptions();
    this.setupFiscalRfcAutoPersonType();
    if (this.data?.initialTab) {
      this.setActiveTab(this.data.initialTab);
    }
  }

  private setupFiscalRfcAutoPersonType(): void {
    const control = this.form.get('fiscal_rfc');
    control?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((rfc) => {
      const raw = String(rfc ?? '');
      const upper = raw.toUpperCase();
      if (raw !== upper) {
        control.setValue(upper, { emitEvent: false, emitModelToViewChange: false });
      }
      this.applyInferredFiscalPersonType(upper);
    });
    const personControl = this.form.get('fiscal_person_type');
    const syncKind = () => {
      const rfcKind = inferFiscalPersonTypeFromRfc(this.form.get('fiscal_rfc')?.value);
      const typed = String(personControl?.value ?? '').trim().toLowerCase();
      const kind: 'fisica' | 'moral' | null =
        rfcKind === 'fisica' || rfcKind === 'moral' ? rfcKind : typed === 'fisica' || typed === 'moral' ? typed : null;
      this.regimenPersonKind.set(kind);
      const regimenControl = this.form.get('fiscal_regimen');
      const current = String(regimenControl?.value ?? '');
      if (current && !this.regimenOptions().some((option) => option.id === current)) {
        regimenControl?.setValue('', { emitEvent: false });
      }
    };
    personControl?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(syncKind);
    control?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(syncKind);
    syncKind();
  }

  private applyInferredFiscalPersonType(rfc: string | null | undefined): void {
    const inferred = inferFiscalPersonTypeFromRfc(rfc);
    if (!inferred) return;

    const control = this.form.get('fiscal_person_type');
    const current = (control?.value ?? '').trim().toLowerCase();
    if (!current || !isValidFiscalPersonType(current)) {
      control?.setValue(inferred, { emitEvent: false });
    }
  }

  get canEditStatus(): boolean {
    return this.isCreateMode() || this.authService.hasEntityPermission('customers', 'Update');
  }

  private resolveStatusId(customer: Customer): number | null {
    const raw = customer.status_id ?? customer.status?.id;
    if (raw == null || raw === '') return null;
    const id = Number(raw);
    return Number.isFinite(id) ? id : null;
  }

  private loadStatuses(): void {
    this.statusesLoading.set(true);
    this.customerService.getCustomerStatuses().subscribe({
      next: (list) => {
        this.statuses.set(list);
        this.statusesLoading.set(false);
        if (this.isCreateMode() && this.form.get('status_id')?.value == null) {
          const active = list.find((s) => s.code === 'ACTIVE');
          if (active) {
            this.form.patchValue({ status_id: active.id });
          }
        }
      },
      error: () => this.statusesLoading.set(false),
    });
  }

  private setupRegistrationCascade(): void {
    this.form.get('registered_fiscal_configuration_id')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((fiscalId) => {
        this.form.patchValue({ registered_billing_branch_id: '' }, { emitEvent: false });
        if (fiscalId) {
          this.form.get('registered_billing_branch_id')?.enable({ emitEvent: false });
        } else {
          this.form.get('registered_billing_branch_id')?.disable({ emitEvent: false });
        }
      });
  }

  private loadRegistrationOptions(): void {
    this.registrationOptionsLoading.set(true);
    this.customerService.getRegistrationOptions().subscribe({
      next: (options) => {
        this.registrationFiscals.set(options?.fiscal_configurations ?? []);
        this.registrationUsers.set(options?.users ?? []);
        this.registrationSellers.set(options?.sellers ?? []);
        this.ensureSavedRegistrationOptions();
        if (this.isCreateMode()) {
          this.applyRegistrationPrefill();
        }
        this.registrationOptionsLoading.set(false);
      },
      error: () => {
        if (this.isCreateMode()) {
          this.applyRegistrationPrefill();
        }
        this.registrationOptionsLoading.set(false);
      },
    });
  }

  private ensureSavedRegistrationOptions(): void {
    const customer = this.data?.customer;
    if (!customer) return;

    const fiscalId = customer.registered_fiscal_configuration_id;
    if (fiscalId && !this.registrationFiscals().some((fiscal) => fiscal.id === fiscalId)) {
      this.registrationFiscals.update((fiscals) => [
        {
          id: fiscalId,
          razon_social: customer.registered_fiscal_configuration?.razon_social || fiscalId,
          rfc: customer.registered_fiscal_configuration?.rfc,
          branches: [],
        },
        ...fiscals,
      ]);
    }

    const branchId = customer.registered_billing_branch_id;
    if (branchId) {
      const ownerId = fiscalId || this.findFiscalIdForBranch(branchId);
      if (ownerId) {
        this.registrationFiscals.update((fiscals) =>
          fiscals.map((fiscal) => {
            if (fiscal.id !== ownerId) return fiscal;
            if (fiscal.branches.some((branch) => branch.id === branchId)) return fiscal;
            return {
              ...fiscal,
              branches: [
                {
                  id: branchId,
                  name:
                    customer.registered_billing_branch?.name ||
                    customer.registered_billing_branch?.code ||
                    branchId,
                },
                ...fiscal.branches,
              ],
            };
          })
        );
      }
    }

    const userId = customer.registered_by_user_id;
    if (userId && !this.registrationUsers().some((user) => user.id === userId)) {
      this.registrationUsers.update((users) => [
        customer.registered_by_user ?? { id: userId },
        ...users,
      ]);
    }

    const sellerId = customer.assigned_seller_user_id;
    if (sellerId && !this.registrationSellers().some((seller) => seller.id === sellerId)) {
      this.registrationSellers.update((sellers) => [
        customer.assigned_seller_user ?? { id: sellerId },
        ...sellers,
      ]);
    }
  }

  private findFiscalIdForBranch(branchId: string): string | null {
    const owner = this.registrationFiscals().find((fiscal) =>
      fiscal.branches.some((branch) => branch.id === branchId)
    );
    return owner?.id ?? null;
  }

  private applyRegistrationPrefill(): void {
    const branchId = this.authService.getBillingBranchId();
    const sessionFiscalId = this.authService.getFiscalConfigurationId();
    const fiscals = this.registrationFiscals();

    let fiscalId =
      sessionFiscalId && fiscals.some((fiscal) => fiscal.id === sessionFiscalId)
        ? sessionFiscalId
        : '';
    if (!fiscalId && branchId) {
      fiscalId = this.findFiscalIdForBranch(branchId) ?? '';
    }

    if (fiscalId) {
      this.form.patchValue({ registered_fiscal_configuration_id: fiscalId }, { emitEvent: false });
      this.form.get('registered_billing_branch_id')?.enable({ emitEvent: false });
      const branches = this.branchesForFiscal(fiscalId);
      if (branchId && branches.some((branch) => branch.id === branchId)) {
        this.form.patchValue({ registered_billing_branch_id: branchId }, { emitEvent: false });
      }
    }

    const userId = this.authService.user_info?.sub;
    if (userId) {
      this.form.patchValue({ registered_by_user_id: userId }, { emitEvent: false });
    }
  }

  branchesForFiscal(fiscalId: string | null | undefined): CustomerRegistrationBranchOption[] {
    if (!fiscalId) return [];
    return this.registrationFiscals().find((fiscal) => fiscal.id === fiscalId)?.branches ?? [];
  }

  selectedRegistrationBranches(): CustomerRegistrationBranchOption[] {
    return this.branchesForFiscal(this.form.get('registered_fiscal_configuration_id')?.value);
  }

  assignmentHistory() {
    return this.data?.customer?.assignment_history ?? [];
  }

  private emptyToNull(value: unknown): string | null {
    if (value == null) return null;
    const trimmed = String(value).trim();
    return trimmed === '' ? null : trimmed;
  }

  /** Campos CSF. No envía `fiscal_address` ni `fiscal_city`. */
  private buildFiscalApiFields(mode: 'create' | 'update'): Pick<
    UpdateCustomerDto,
    | 'fiscal_rfc'
    | 'fiscal_razon_social'
    | 'fiscal_person_type'
    | 'fiscal_regimen'
    | 'fiscal_postal_code'
    | 'fiscal_street'
    | 'fiscal_exterior_number'
    | 'fiscal_interior_number'
    | 'fiscal_colonia'
    | 'fiscal_localidad'
    | 'fiscal_municipio'
    | 'fiscal_state'
    | 'fiscal_country'
  > {
    const v = this.form.getRawValue();
    const postal = this.emptyToNull(v.fiscal_postal_code);
    const street = this.emptyToNull(v.fiscal_street);
    const exterior = this.emptyToNull(v.fiscal_exterior_number);
    const interior = this.emptyToNull(v.fiscal_interior_number);
    const colonia = this.emptyToNull(v.fiscal_colonia);
    const localidad = this.emptyToNull(v.fiscal_localidad);
    const municipio = this.emptyToNull(v.fiscal_municipio);
    const state = this.emptyToNull(v.fiscal_state);
    const country = this.emptyToNull(v.fiscal_country)?.toUpperCase() ?? null;
    const hasDomicilio = !!(postal || street || exterior || interior || colonia || localidad || municipio || state);
    const razonSocial = this.emptyToNull(v.fiscal_razon_social)?.toUpperCase() ?? null;

    return {
      fiscal_rfc: this.emptyToNull(v.fiscal_rfc)?.toUpperCase() ?? undefined,
      fiscal_razon_social: razonSocial ?? (mode === 'update' ? null : undefined),
      fiscal_person_type: sanitizeFiscalPersonTypeForApi(v.fiscal_person_type),
      fiscal_regimen: this.emptyToNull(v.fiscal_regimen),
      fiscal_postal_code: postal,
      fiscal_street: street,
      fiscal_exterior_number: exterior,
      fiscal_interior_number: interior,
      fiscal_colonia: colonia,
      fiscal_localidad: localidad,
      fiscal_municipio: municipio,
      fiscal_state: state,
      fiscal_country: hasDomicilio ? country || SAT_COUNTRY_MEX : country,
    };
  }

  setActiveTab(tab: string): void {
    if (tab === 'customer' || tab === 'fiscal' || tab === 'additional' || tab === 'registration' || tab === 'credit') {
      this.activeTab.set(tab);
    }
  }

  registrationUserLabel(user: CustomerRegistrationUserOption): string {
    return formatRegistrationUserOption(user);
  }

  registrationSellerLabel(user: CustomerRegistrationSellerOption): string {
    return formatAssignedSellerLabel(user, user.id);
  }

  fiscalLabel(fiscal: CustomerRegistrationFiscalOption): string {
    return (fiscal.razon_social || fiscal.rfc || fiscal.id).trim();
  }

  private customerHasAdditionalPersonData(c: Customer): boolean {
    const t = (s: string | null | undefined) => (s ?? '').trim();
    return !!(
      t(c.additional_name) ||
      t(c.additional_lastname) ||
      t(c.additional_email) ||
      t(c.additional_phone)
    );
  }

  toggleAdditionalPerson(): void {
    this.additionalPersonExpanded.update((v) => !v);
  }

  /** Borde rojo / mensaje para inputs nativos (teléfono con appPhoneDigits). */
  controlShowError(controlName: string): boolean {
    const c = this.form.get(controlName);
    return !!(c?.invalid && c.touched);
  }

  controlErrorMessage(controlName: string): string {
    const c = this.form.get(controlName);
    if (!c?.errors || !c.touched) return '';
    const e = c.errors;
    if (e['required']) return 'Este campo es obligatorio';
    if (e['email']) return 'Ingresa un email válido';
    if (e['pattern'] && controlName === 'fiscal_postal_code') {
      return 'El código postal debe ser de 5 dígitos';
    }
    if (e['pattern'] && controlName === 'fiscal_country') {
      return 'El país fiscal debe ser clave SAT de 3 letras (ej. MEX)';
    }
    if (e['pattern']) return 'Solo números, hasta 10 dígitos';
    return 'Este campo tiene un error';
  }

  private trimTextControls(): void {
    const keys = [
      'name',
      'lastname',
      'email',
      'phone',
      'company_name',
      'fiscal_rfc',
      'fiscal_razon_social',
      'fiscal_postal_code',
      'fiscal_street',
      'fiscal_exterior_number',
      'fiscal_interior_number',
      'fiscal_colonia',
      'fiscal_localidad',
      'fiscal_municipio',
      'fiscal_state',
      'fiscal_country',
      'additional_name',
      'additional_lastname',
      'additional_email',
      'additional_phone',
    ];
    for (const key of keys) {
      const control = this.form.get(key);
      const value = control?.value;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed !== value) {
          control?.setValue(trimmed, { emitEvent: false });
        }
      }
    }
  }

  private validateFormBeforeSubmit(): boolean {
    this.trimTextControls();
    if (this.form.valid) return true;
    this.form.markAllAsTouched();

    const invalid = this.collectInvalidFieldLabels();
    const tab = this.firstTabWithInvalidControl();
    if (tab) {
      this.activeTab.set(tab);
    }
    if (!this.additionalPersonExpanded()) {
      const keys = ['additional_email', 'additional_phone', 'additional_name', 'additional_lastname'];
      if (keys.some((key) => !!this.form.get(key)?.invalid)) {
        this.additionalPersonExpanded.set(true);
      }
    }

    this.interceptor_service.openSnackbar({
      type: 'error',
      title: 'Faltan datos',
      message: invalid.length
        ? `Revisa: ${invalid.join(', ')}.`
        : 'Revisa los campos marcados en rojo.',
    });
    return false;
  }

  private collectInvalidFieldLabels(): string[] {
    const labels = this.fieldLabels();
    const names: string[] = [];
    for (const key of Object.keys(this.form.controls)) {
      if (this.form.get(key)?.invalid) {
        names.push(labels[key] ?? key);
      }
    }
    return names;
  }

  private firstTabWithInvalidControl(): 'customer' | 'fiscal' | 'registration' | null {
    const customerKeys = [
      'name',
      'lastname',
      'email',
      'phone',
      'phone_code',
      'phone_country',
      'company_name',
      'fiscal_razon_social',
      'status_id',
      'additional_name',
      'additional_lastname',
      'additional_email',
      'additional_phone',
    ];
    const fiscalKeys = [
      'fiscal_rfc',
      'fiscal_person_type',
      'fiscal_regimen',
      'fiscal_postal_code',
      'fiscal_country',
      'fiscal_street',
      'fiscal_exterior_number',
      'fiscal_interior_number',
      'fiscal_colonia',
      'fiscal_localidad',
      'fiscal_municipio',
      'fiscal_state',
    ];
    const registrationKeys = [
      'registered_fiscal_configuration_id',
      'registered_billing_branch_id',
      'registered_by_user_id',
      'assigned_seller_user_id',
    ];
    if (customerKeys.some((key) => !!this.form.get(key)?.invalid)) {
      return 'customer';
    }
    if (fiscalKeys.some((key) => !!this.form.get(key)?.invalid)) {
      return 'fiscal';
    }
    if (registrationKeys.some((key) => !!this.form.get(key)?.invalid)) {
      return 'registration';
    }
    return null;
  }

  private fieldLabels(): Record<string, string> {
    return {
      name: 'Nombre',
      lastname: 'Apellido',
      email: 'Email',
      phone: 'Teléfono',
      phone_code: 'Código de teléfono',
      phone_country: 'País',
      company_name: 'Empresa',
      fiscal_rfc: 'RFC',
      fiscal_razon_social: 'Razón social',
      fiscal_person_type: 'Tipo de persona',
      fiscal_regimen: 'Régimen fiscal',
      fiscal_postal_code: 'Código postal',
      fiscal_country: 'País fiscal',
      fiscal_street: 'Calle / vialidad',
      additional_email: 'Email adicional',
      additional_phone: 'Teléfono adicional',
      status_id: 'Estatus',
    };
  }

  onGroupSelected(event: { groupId: string | null; groupName: string | null }): void {
    // Find the group object from the event
    this.selectedGroup.set(event.groupId ? { id: event.groupId, name: event.groupName } : null);
  }

  get phoneCodeControl() {
    return this.form.get('phone_code');
  }

  get phoneCountryControl() {
    return this.form.get('phone_country');
  }

  getPhoneCodeControl() {
    return this.form.get('phone_code');
  }

  getPhoneCountryControl() {
    return this.form.get('phone_country');
  }

  getAdditionalPhoneCodeControl() {
    return this.form.get('additional_phone_code');
  }

  getAdditionalPhoneCountryControl() {
    return this.form.get('additional_phone_country');
  }

  closeDialog() {
    if (!this.loading()) {
      this.dialog_ref.close(this.update());
    }
  }

  private resolveApiErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.error?.message != null) {
      const msg = error.error.message;
      const raw = Array.isArray(msg) ? msg.join(', ') : String(msg);
      return this.translateApiFieldMessage(raw) || fallback;
    }
    return fallback;
  }

  private translateApiFieldMessage(raw: string): string {
    const labels = this.fieldLabels();
    const mapped = raw
      .split(',')
      .map((part) => part.trim())
      .map((part) => {
        const field = Object.keys(labels).find((key) => part.startsWith(key));
        if (!field) return part;
        if (/must be an email/i.test(part)) return `${labels[field]} no es un email válido`;
        if (/must be one of the following/i.test(part)) return `${labels[field]} no es válido`;
        if (/must match/i.test(part)) return `${labels[field]} no tiene el formato correcto`;
        if (/should not be empty/i.test(part)) return `${labels[field]} es obligatorio`;
        return `${labels[field]}: ${part}`;
      })
      .filter(Boolean);
    return mapped.join('. ');
  }

  /**
   * PUT /tenant/customers/:id — solo campos del DTO de update (sin `phone_country` del titular).
   * El país del titular va como `country` (valor del control interno `phone_country`).
   * Opcionales vacíos se omiten (`undefined`) para no pisar datos en el servidor.
   */
  private buildUpdatePayload(): UpdateCustomerDto {
    const v = this.form.getRawValue();
    const trim = (s: string | null | undefined) => (typeof s === 'string' ? s.trim() : '');
    const dto: UpdateCustomerDto = {
      name: v.name,
      lastname: trim(v.lastname) || undefined,
      email: v.email,
      phone: trim(v.phone) || undefined,
      phone_code: v.phone_code,
      country: v.phone_country,
      company_name: trim(v.company_name) || undefined,
      auto_generate_invoice: !!v.auto_generate_invoice,
      ...(this.classifies() ? { billing_class: this.billingClass() } : {}),
      ...this.buildFiscalApiFields('update'),
      group_id: this.selectedGroup()?.id ?? null,
      registered_fiscal_configuration_id: this.emptyToNull(v.registered_fiscal_configuration_id),
      registered_billing_branch_id: this.emptyToNull(v.registered_billing_branch_id),
      registered_by_user_id: this.emptyToNull(v.registered_by_user_id),
      assigned_seller_user_id: this.emptyToNull(v.assigned_seller_user_id),
    };
    if (trim(v.additional_name)) dto.additional_name = trim(v.additional_name);
    if (trim(v.additional_lastname)) dto.additional_lastname = trim(v.additional_lastname);
    if (trim(v.additional_email)) dto.additional_email = trim(v.additional_email);
    if (trim(v.additional_phone)) {
      dto.additional_phone = trim(v.additional_phone);
      dto.additional_phone_code = v.additional_phone_code;
      dto.additional_phone_country = v.additional_phone_country;
    }
    if (this.canEditStatus && v.status_id != null && v.status_id !== '') {
      dto.status_id = Number(v.status_id);
    }
    return dto;
  }

  submit() {
    if (this.isCreateMode()) {
      this.createCustomer();
    } else {
      this.updateCustomer();
    }
  }

  createCustomer(): void {
    if (!this.validateFormBeforeSubmit()) {
      return;
    }

    if (this.duplicateWarningAccepted) {
      this.postCreateCustomer();
      return;
    }

    const duplicatesPayload = this.buildDuplicatesPayload();
    if (!duplicatesPayload) {
      this.postCreateCustomer();
      return;
    }

    this.loading.set(true);
    this.customerService.checkCustomerDuplicates(duplicatesPayload).subscribe({
      next: (response) => {
        if (response?.found && response.matches?.length) {
          this.loading.set(false);
          this.openDuplicateWarning(response.matches);
          return;
        }
        this.postCreateCustomer();
      },
      error: () => {
        this.postCreateCustomer();
      },
    });
  }

  private buildDuplicatesPayload(): CheckCustomerDuplicatesDto | null {
    const v = this.form.getRawValue();
    const trim = (s: string | null | undefined) => (typeof s === 'string' ? s.trim() : '');
    const payload: CheckCustomerDuplicatesDto = {};

    if (trim(v.email)) payload.email = trim(v.email);
    if (trim(v.phone)) {
      payload.phone = trim(v.phone);
      if (trim(v.phone_code)) payload.phone_code = trim(v.phone_code);
    }
    if (trim(v.name) && trim(v.lastname)) {
      payload.name = trim(v.name);
      payload.lastname = trim(v.lastname);
    }
    if (trim(v.fiscal_rfc)) payload.fiscal_rfc = trim(v.fiscal_rfc).toUpperCase();

    return Object.keys(payload).length > 0 ? payload : null;
  }

  private openDuplicateWarning(matches: CustomerDuplicateMatch[]): void {
    this.dialog
      .open(CustomerDuplicateWarningDialogComponent, {
        ...CUSTOMER_DUPLICATE_DIALOG_CONFIG,
        data: { matches },
      })
      .afterClosed()
      .subscribe((result: CustomerDuplicateWarningResult | undefined) => {
        if (result?.action === 'continue') {
          this.duplicateWarningAccepted = true;
          this.postCreateCustomer();
        }
      });
  }

  private postCreateCustomer(): void {
    this.loading.set(true);

    const v = this.form.getRawValue();
    const trim = (s: string | null | undefined) => (typeof s === 'string' ? s.trim() : '');
    const payload: Record<string, unknown> = {
      name: trim(v.name),
      lastname: trim(v.lastname) || undefined,
      email: trim(v.email) || undefined,
      phone: trim(v.phone) || undefined,
      phone_code: v.phone_code,
      phone_country: v.phone_country,
      company_name: trim(v.company_name) || undefined,
      auto_generate_invoice: !!v.auto_generate_invoice,
      ...(this.classifies() ? { billing_class: this.billingClass() } : {}),
      ...this.buildFiscalApiFields('create'),
      group_id: this.selectedGroup()?.id ?? undefined,
      registered_fiscal_configuration_id: this.emptyToNull(v.registered_fiscal_configuration_id),
      registered_billing_branch_id: this.emptyToNull(v.registered_billing_branch_id),
      registered_by_user_id: this.emptyToNull(v.registered_by_user_id),
      assigned_seller_user_id: this.emptyToNull(v.assigned_seller_user_id),
    };
    if (trim(v.additional_name)) payload.additional_name = trim(v.additional_name);
    if (trim(v.additional_lastname)) payload.additional_lastname = trim(v.additional_lastname);
    if (trim(v.additional_email)) payload.additional_email = trim(v.additional_email);
    if (trim(v.additional_phone)) payload.additional_phone = trim(v.additional_phone);
    if (trim(v.additional_phone_code)) payload.additional_phone_code = trim(v.additional_phone_code);
    if (trim(v.additional_phone_country)) {
      payload.additional_phone_country = trim(v.additional_phone_country);
    }
    if (v.status_id != null && v.status_id !== '') {
      payload.status_id = Number(v.status_id);
    }

    this.customerService.createCustomer(payload).subscribe({
      next: () => {
        this.update.set(true);
        this.loading.set(false);

        this.interceptor_service.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Cliente creado correctamente.'
        });

        this.closeDialog();
      },
      error: (err: unknown) => {
        this.loading.set(false);

        this.interceptor_service.openSnackbar({
          type: 'error',
          title: 'Error',
          message: this.resolveApiErrorMessage(
            err,
            'No pudimos crear el cliente. Por favor intenta de nuevo.'
          )
        });
      }
    });
  }

  updateCustomer(): void {
    if (!this.authService.hasEntityPermission('customers', 'Update')) {
      return;
    }
    if (!this.validateFormBeforeSubmit()) {
      return;
    }

    this.loading.set(true);

    const payload = this.buildUpdatePayload();
    const customerId = String(this.data.customer!.id);

    this.customerService.updateCustomer(customerId, payload).subscribe({
      next: () => {
        this.update.set(true);
        this.loading.set(false);

        this.interceptor_service.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Cliente actualizado correctamente.'
        });

        this.closeDialog();
      },
      error: (err: unknown) => {
        this.loading.set(false);

        this.interceptor_service.openSnackbar({
          type: 'error',
          title: 'Error',
          message: this.resolveApiErrorMessage(
            err,
            'No pudimos actualizar el cliente. Por favor intenta de nuevo.'
          )
        });
      }
    });
  }

  /** Abre el selector del PDF de la constancia del SAT (alta o edición). */
  openSatConstanciaPicker(): void {
    if (this.satReading()) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) this.readSatConstancia(file);
    };
    input.click();
  }

  /** Lee la constancia y llena la información fiscal del formulario; se guarda al crear o guardar. */
  private readSatConstancia(file: File): void {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf || file.size > 10 * 1024 * 1024) {
      this.interceptor_service.openSnackbar({
        type: 'error',
        title: 'Archivo',
        message: isPdf ? 'El PDF no puede superar 10 MB' : 'Selecciona el PDF de la constancia del SAT',
      });
      return;
    }
    this.satReading.set(true);
    this.customerService.readSatConstancia(file).subscribe({
      next: (data) => {
        this.satReading.set(false);
        const text = (value: string | undefined) => (value ?? '').trim();
        const rfc = text(data['fiscal_rfc']).toUpperCase();
        const patch: Record<string, string> = {
          fiscal_rfc: rfc,
          fiscal_razon_social: text(data['fiscal_razon_social']),
          fiscal_person_type: resolveFiscalPersonType(data['fiscal_person_type'], rfc),
          fiscal_regimen: text(data['fiscal_regimen']),
          fiscal_postal_code: text(data['fiscal_postal_code']),
          fiscal_country: text(data['fiscal_country']).toUpperCase() || SAT_COUNTRY_MEX,
        };
        for (const key of [
          'fiscal_street',
          'fiscal_exterior_number',
          'fiscal_interior_number',
          'fiscal_colonia',
          'fiscal_localidad',
          'fiscal_municipio',
          'fiscal_state',
        ]) {
          if (data[key] !== undefined) patch[key] = text(data[key]);
        }
        this.form.patchValue(patch);
        this.form.markAsDirty();
        this.interceptor_service.openSnackbar({
          type: 'success',
          title: 'Listo',
          message: 'Se llenó la información fiscal con la constancia del SAT',
        });
      },
      error: (error: HttpErrorResponse) => {
        this.satReading.set(false);
        const message = error?.error?.message;
        this.interceptor_service.openSnackbar({
          type: 'error',
          title: 'Error',
          message: (Array.isArray(message) ? message[0] : message) || 'No se pudo leer la constancia del SAT',
        });
      },
    });
  }
}
