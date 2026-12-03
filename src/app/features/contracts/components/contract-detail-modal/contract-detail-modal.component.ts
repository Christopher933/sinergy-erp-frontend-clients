import { Component, Inject, signal, computed, OnInit, ViewChild, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { Router } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { InputComponent } from '../../../../core/components/input/input.component';
import { SelectComponent, ISelect } from '../../../../core/components/select/select.component';
import { Download, LucideAngularModule, X } from 'lucide-angular';
import { Contract, ContractProperty, ContractStatus, UpdateContractDto, getDownPaymentTarget } from '../../models/contract.model';
import { ContractService } from '../../services/contract.service';
import { PaymentService } from '../../services/payment.service';
import { PaymentStats } from '../../models/payment.model';
import { ContractDocumentsComponent } from '../contract-documents/contract-documents.component';
import { ContractPaymentsComponent } from '../contract-payments/contract-payments.component';
import { ContractHoaPaymentsComponent } from '../contract-hoa-payments/contract-hoa-payments.component';
import { ContractDownpaymentPaymentsComponent } from '../contract-downpayment-payments/contract-downpayment-payments.component';
import { ContractLotSectionComponent } from '../contract-lot-section/contract-lot-section.component';
import { ContractSaleBadgeComponent } from '../contract-sale-badge/contract-sale-badge.component';
import { isCashContract } from '../../utils/contract-sale-type';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { LocalDatePipe } from '../../../../core/pipes/local-date.pipe';
import { UserService } from '../../../rbac-tenant-ui/services/user.service';
import { LeadService } from '../../../../core/services/leads.service';
import { Property } from '../../../properties/models/property.model';
import { buildPendingBalanceTooltip } from '../../utils/pending-balance-tooltip.util';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { ContractFiscalOption, emptyFiscalSelectConfig, toFiscalSelectData } from '../../utils/contract-fiscal-select.util';
import { ContractWhatsappService } from '../../services/contract-whatsapp.service';

type ContractDetailTab = 'edit' | 'payments' | 'down_payments' | 'hoa' | 'documents' | 'statement';

@Component({
  selector: 'app-contract-detail-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    InputComponent,
    SelectComponent,
    LucideAngularModule,
    MatTooltipModule,
    MatAutocompleteModule,
    ContractDocumentsComponent,
    ContractPaymentsComponent,
    ContractHoaPaymentsComponent,
    ContractDownpaymentPaymentsComponent,
    ContractLotSectionComponent,
    ContractSaleBadgeComponent,
    LocalDatePipe,
  ],
  providers: [DatePipe, ContractWhatsappService],
  templateUrl: './contract-detail-modal.component.html',
  styleUrls: ['./contract-detail-modal.component.scss']
})
export class ContractDetailModalComponent implements OnInit {
  readonly X = X;
  readonly Download = Download;
  readonly getDownPaymentTarget = getDownPaymentTarget;
  readonly isCashContract = isCashContract;

  @ViewChild('vendorAutocompleteTrigger', { read: MatAutocompleteTrigger }) vendorAutocompleteTrigger: MatAutocompleteTrigger;

  form: FormGroup;
  saving = signal(false);
  deleting = signal(false);
  /** Si hubo guardado exitoso, al cerrar se notifica a la lista para recargar. */
  private contractListNeedsRefresh = false;
  activeTab = signal<ContractDetailTab>('edit');
  // Pestañas del modal (subrayadas bajo el header).
  readonly tabs: { id: ContractDetailTab; title: string }[] = [
    { id: 'edit', title: 'Editar' },
    { id: 'payments', title: 'Pagos' },
    { id: 'down_payments', title: 'Enganche en pagos' },
    { id: 'hoa', title: 'HOA' },
    { id: 'documents', title: 'Documentos' },
    { id: 'statement', title: 'Estado de cuenta' },
  ];
  // Pestañas con tablas de pagos: el modal se ensancha.
  readonly isTableTab = computed(() => ['payments', 'down_payments', 'hoa'].includes(this.activeTab()));
  paymentStats = signal<PaymentStats | null>(null);

  // Vendor signals
  vendors = signal<any[]>([]);
  filteredVendors = signal<any[]>([]);
  filteredLeads = signal<any[]>([]);
  selectedLead = signal<any | null>(null);
  leadListOpen = signal(false);
  propertyListPrice = signal<number | null>(null);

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
  private fiscalRows: ContractFiscalOption[] = [];

  constructor(
    public dialog_ref: MatDialogRef<ContractDetailModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { contract: Contract },
    private router: Router,
    private contractService: ContractService,
    private paymentService: PaymentService,
    private userService: UserService,
    private interceptorService: InterceptorService,
    private fb: FormBuilder,
    private cdr: ChangeDetectorRef,
    private leadService: LeadService,
    private fiscalConfigService: FiscalConfigurationService,
    private dialog: MatDialog,
  ) {
    this.form = this.fb.group({
      contract_date: [this.data.contract.contract_date, Validators.required],
      total_price: [this.data.contract.total_price, [Validators.required, Validators.min(0)]],
      down_payment: [this.data.contract.down_payment, [Validators.required, Validators.min(0)]],
      remaining_balance: [{value: this.data.contract.remaining_balance, disabled: true}, [Validators.required, Validators.min(0)]],
      payment_months: [this.data.contract.payment_months, [Validators.required, Validators.min(0)]],
      monthly_payment: [{value: this.data.contract.monthly_payment, disabled: true}, [Validators.required, Validators.min(0)]],
      first_payment_date: [this.data.contract.first_payment_date, Validators.required],
      currency: [this.data.contract.currency || 'USD', Validators.required],
      status: [this.normalizeStatus(this.data.contract.status), Validators.required],
      fiscal_configuration_id: [this.data.contract.fiscal_configuration_id || null, Validators.required],
      notes: [this.data.contract.notes || ''],
      seller_search: [''],
      seller_id: [this.data.contract.seller_id || null],
      lead_search: [''],
      lead_id: [this.data.contract.lead_id ?? null],
      list_price: [this.data.contract.list_price ?? null],
    });

    // Link form control to select
    this.statusSelectConfig.form_control = this.form.get('status');
    this.fiscalSelectConfig.form_control = this.form.get('fiscal_configuration_id');
  }

  ngOnInit() {
    console.log('🔍 Contract Detail Modal - Contract ID:', this.data.contract.id);
    this.loadSellers();
    this.loadFiscalConfigurations();
    this.initializeSellerSearch();
    this.initializeLeadSearch();
    this.loadContractDetails();
  }

  loadContractDetails(): void {
    this.contractService.getContract(this.data.contract.id).subscribe({
      next: (contract) => {
        console.log('📋 Contract loaded:', contract);
        console.log('🧑 Seller data:', contract.seller);
        
        // Actualizar data del contrato (estado siempre en minúsculas para UI y PUT)
        const normalizedStatus = this.normalizeStatus(contract.status as unknown);
        this.data.contract = { ...contract, status: normalizedStatus };
        
        // Si hay un vendedor asignado, agregarlo a la lista de vendedores
        if (contract.seller) {
          console.log('✅ Adding seller to vendors list');
          // Agregar el vendedor a la lista si no está ya
          const sellerExists = this.vendors().some(v => v.id === contract.seller.id);
          if (!sellerExists) {
            this.vendors.set([contract.seller, ...this.vendors()]);
            this.filteredVendors.set([contract.seller, ...this.filteredVendors()]);
          }
          console.log('✅ Setting seller display:', this.displaySeller(contract.seller));
        } else {
          console.log('❌ No seller data found');
        }
        
        // Actualizar form con nuevos valores
        const propListPrice = contract.property?.list_price ?? contract.property?.total_price ?? null;
        this.propertyListPrice.set(propListPrice);

        this.form.patchValue({
          contract_date: contract.contract_date,
          total_price: contract.total_price,
          down_payment: contract.down_payment,
          remaining_balance: contract.remaining_balance,
          payment_months: contract.payment_months,
          monthly_payment: contract.monthly_payment,
          first_payment_date: contract.first_payment_date,
          currency: contract.currency || 'USD',
          status: normalizedStatus,
          fiscal_configuration_id: contract.fiscal_configuration_id || null,
          notes: contract.notes || '',
          seller_id: contract.seller_id || null,
          seller_search: contract.seller ? this.displaySeller(contract.seller) : '',
          list_price: contract.list_price ?? propListPrice,
        });
        this.applyLoadedLead(contract);
        this.refreshFiscalSelect();

        this.loadPaymentStats();
        
        // Forzar detección de cambios inmediatamente
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error loading contract details:', err);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudieron cargar los detalles del contrato'
        });
      }
    });
  }

  loadPaymentStats() {
    this.paymentService.getPaymentStats(this.data.contract.id).subscribe({
      next: (stats) => {
        this.paymentStats.set(stats);
      },
      error: () => {
        // Stats are optional
      }
    });
  }

  refreshContractData(): void {
    console.log('🔄 Refreshing contract data...');
    this.contractListNeedsRefresh = true;
    this.loadContractDetails();
  }

  loadSellers(): void {
    this.userService.getUsers().subscribe({
      next: (response: any) => {
        const userData = Array.isArray(response) ? response : [];
        this.vendors.set(userData);
        this.filteredVendors.set(userData);
      },
      error: (err) => {
        console.error('Error loading sellers:', err);
      }
    });
  }

  private loadFiscalConfigurations(): void {
    this.fiscalConfigService.listFiscalConfigurations({ status: 'active', limit: 100 }).subscribe({
      next: (res) => {
        this.fiscalRows = res?.data ?? [];
        this.refreshFiscalSelect();
        this.fiscalSelectConfig = { ...this.fiscalSelectConfig, loading: false };
      },
      error: () => {
        this.fiscalSelectConfig = { ...this.fiscalSelectConfig, loading: false };
      },
    });
  }

  private refreshFiscalSelect(): void {
    this.fiscalSelectConfig = {
      ...this.fiscalSelectConfig,
      data: toFiscalSelectData(this.fiscalRows, this.data.contract?.fiscal_configuration),
    };
  }

  initializeSellerSearch(): void {
    this.form.get('seller_search')!.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged()
      )
      .subscribe(searchTerm => {
        this.filterSellers(searchTerm || '');
      });
  }

  filterSellers(searchTerm: string): void {
    if (!searchTerm || searchTerm.trim().length === 0) {
      this.userService.getUsers().subscribe({
        next: (response: any) => {
          const userData = Array.isArray(response) ? response : [];
          this.filteredVendors.set(userData);
        },
        error: (err) => {
          console.error('Error loading sellers:', err);
        }
      });
      return;
    }

    // Filter locally by name or email
    const term = searchTerm.toLowerCase();
    const filtered = this.vendors().filter(user =>
      (user.first_name?.toLowerCase().includes(term) || '') ||
      (user.last_name?.toLowerCase().includes(term) || '') ||
      (user.email?.toLowerCase().includes(term) || '')
    );
    this.filteredVendors.set(filtered);
  }

  onSellerSelected(seller: any): void {
    console.log('🧑 Seller selected:', seller);
    // Prevent the autocomplete from setting the value
    this.form.patchValue({
      seller_id: seller.id,
      seller_search: this.displaySeller(seller)
    }, { emitEvent: false });
    // Close the autocomplete panel
    this.vendorAutocompleteTrigger?.closePanel();
    // Force change detection
    this.cdr.markForCheck();
  }

  clearSeller(): void {
    this.form.patchValue({
      seller_id: null,
      seller_search: ''
    });
  }

  onSellerSearchFocus(): void {
    // Cuando hace focus, limpiar el campo para que pueda buscar
    this.form.patchValue({
      seller_search: ''
    }, { emitEvent: true });
    // Abrir el dropdown del autocomplete
    setTimeout(() => {
      this.vendorAutocompleteTrigger?.openPanel();
    }, 100);
  }

  onSellerSearchBlur(): void {
    // Cuando pierde focus sin seleccionar nada, restaurar el vendedor actual
    const searchValue = this.form.get('seller_search')?.value;
    const sellerId = this.form.get('seller_id')?.value;
    
    // Si no hay búsqueda y hay un vendedor seleccionado, restaurar su nombre
    if (!searchValue && sellerId) {
      const selectedSeller = this.vendors().find(v => v.id === sellerId);
      if (selectedSeller) {
        this.form.patchValue({
          seller_search: this.displaySeller(selectedSeller)
        }, { emitEvent: false });
      }
    }
  }

  initializeLeadSearch(): void {
    this.form.get('lead_search')!.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe(value => this.onLeadSearch(value));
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
    const name = [lead?.name, lead?.lastname].filter(Boolean).join(' ').trim();
    return name || lead?.email || 'Lead';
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

  private applyLoadedLead(contract: Contract & { lead?: any }): void {
    const embedded = contract.lead;
    if (embedded) {
      this.selectedLead.set(embedded);
      this.form.patchValue({
        lead_id: embedded.id,
        lead_search: this.leadLabel(embedded),
      }, { emitEvent: false });
      return;
    }
    if (!contract.lead_id) return;
    this.leadService.getDetail(contract.lead_id).subscribe({
      next: (lead) => {
        this.selectedLead.set(lead);
        this.form.patchValue({
          lead_id: lead.id,
          lead_search: this.leadLabel(lead),
        }, { emitEvent: false });
      },
    });
  }

  get formattedPropertyListPrice(): string {
    const v = this.propertyListPrice();
    if (v == null) return '—';
    return new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  }

  displaySeller(seller: any): string {
    if (!seller) return '';
    if (typeof seller === 'string') return seller;
    return seller ? `${seller.first_name} ${seller.last_name} (${seller.email})` : '';
  }

  getPendingBreakdown(): string {
    return buildPendingBalanceTooltip(this.data.contract, this.paymentStats());
  }

  setActiveTab(tab: ContractDetailTab) {
    this.activeTab.set(tab);
  }

  /** Estado normalizado para badge del encabezado y comparaciones en plantilla. */
  get badgeStatus(): ContractStatus {
    return this.normalizeStatus(this.data?.contract?.status);
  }

  /**
   * Alinea el estado con el contrato del API y el PUT (minúsculas: activo | completado | cancelado | suspendido).
   */
  normalizeStatus(raw: unknown): ContractStatus {
    if (raw == null || raw === '') return 'activo';
    let s: string;
    if (typeof raw === 'object' && raw !== null && 'code' in (raw as Record<string, unknown>)) {
      s = String((raw as { code: string }).code);
    } else {
      s = String(raw);
    }
    const key = s.trim().toLowerCase();
    const direct: ContractStatus[] = ['activo', 'completado', 'cancelado', 'suspendido'];
    if (direct.includes(key as ContractStatus)) {
      return key as ContractStatus;
    }
    const map: Record<string, ContractStatus> = {
      active: 'activo',
      completed: 'completado',
      cancelled: 'cancelado',
      canceled: 'cancelado',
      suspended: 'suspendido'
    };
    return map[key] ?? 'activo';
  }

  downloadStatement(): void {
    this.contractService.getContractStatement(this.data.contract.id).subscribe({
      next: (blob: Blob) => {
        openInvoicePdfViewer(this.dialog, window.URL.createObjectURL(blob), 'Estado de cuenta');
      },
      error: (err) => {
        console.error('Error downloading statement:', err);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudo descargar el estado de cuenta'
        });
      }
    });
  }

  saveContract() {
    if (this.form.invalid) {
      this.interceptorService.openSnackbar({
        type: 'warning',
        title: 'Advertencia',
        message: 'Por favor completa todos los campos requeridos'
      });
      return;
    }

    this.saving.set(true);

    const cash = isCashContract(this.data.contract);
    const payload: UpdateContractDto = {
      contract_date: this.form.get('contract_date')?.value,
      total_price: this.form.get('total_price')?.value,
      currency: this.form.get('currency')?.value,
      status: this.normalizeStatus(this.form.get('status')?.value),
      fiscal_configuration_id: this.form.get('fiscal_configuration_id')?.value || null,
      notes: this.form.get('notes')?.value,
      seller_id: this.form.get('seller_id')?.value || null,
      lead_id: this.form.get('lead_id')?.value || null,
      list_price: this.form.get('list_price')?.value ?? null,
      ...(cash
        ? {}
        : {
            down_payment: this.form.get('down_payment')?.value,
            payment_months: this.form.get('payment_months')?.value,
            first_payment_date: this.form.get('first_payment_date')?.value,
          }),
    };

    this.contractService.updateContract(this.data.contract.id, payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.contractListNeedsRefresh = true;
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Contrato actualizado correctamente'
        });
        // Refrescar data después de actualizar
        this.loadContractDetails();
      },
      error: (error) => {
        this.saving.set(false);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: error.error?.message || 'Error al actualizar el contrato'
        });
      }
    });
  }

  closeDialog() {
    this.dialog_ref.close(this.contractListNeedsRefresh ? true : undefined);
  }

  navigateToCustomer() {
    if (this.data.contract.customer) {
      this.dialog_ref.close(this.contractListNeedsRefresh ? true : undefined);
      this.router.navigate(['/customers/detail', this.data.contract.customer.id]);
    }
  }

  onLotUpdated(property: Property): void {
    this.data.contract = {
      ...this.data.contract,
      property: this.toContractProperty(property, this.data.contract.property)
    };
    this.cdr.detectChanges();
  }

  private toContractProperty(property: Property, previous?: Contract['property']): ContractProperty {
    return {
      id: property.id,
      code: property.code,
      name: property.name,
      block: property.block ?? '',
      lot_number: property.lot_number ?? null,
      cadastral_key: property.cadastral_key ?? null,
      total_area: property.total_area,
      total_price: property.total_price,
      list_price: previous?.list_price ?? null,
      status: property.status
    };
  }

  getStatusClass(status: string): string {
    const statusMap: Record<string, string> = {
      'activo': 'bg-green-100 text-green-800',
      'completado': 'bg-blue-100 text-blue-800',
      'cancelado': 'bg-red-100 text-red-800',
      'suspendido': 'bg-yellow-100 text-yellow-800'
    };
    return `inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${statusMap[status] || 'bg-gray-100 text-gray-800'}`;
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      'activo': 'Activo',
      'completado': 'Completado',
      'cancelado': 'Cancelado',
      'suspendido': 'Suspendido'
    };
    return labels[status] || status;
  }

  getCustomerName(): string {
    if (!this.data.contract.customer) return '—';
    return `${this.data.contract.customer.name} ${this.data.contract.customer.lastname}`;
  }

  deleteContract() {
    const contractNumber = this.data.contract.contract_number;
    const customerName = this.getCustomerName();
    
    const confirmMessage = `¿Estás seguro de que deseas eliminar el contrato ${contractNumber}${customerName !== '—' ? ` de ${customerName}` : ''}?\n\nEsta acción no se puede deshacer y eliminará:\n• El contrato y todos sus datos\n• Todos los pagos asociados\n• Todos los documentos asociados`;
    
    if (!confirm(confirmMessage)) return;

    this.deleting.set(true);

    this.contractService.deleteContract(this.data.contract.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Contrato eliminado correctamente'
        });
        this.dialog_ref.close('deleted');
      },
      error: (error) => {
        this.deleting.set(false);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: error.error?.message || 'Error al eliminar el contrato'
        });
      }
    });
  }
}
