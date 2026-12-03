import { Component, Input, OnChanges, OnInit, SimpleChanges, signal, Output, EventEmitter, computed, inject } from '@angular/core';
import { confirmPaymentAction } from '../../utils/confirm-payment-action';
import { CommonModule, DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PaymentService } from '../../services/payment.service';
import { Payment, PaymentStats } from '../../models/payment.model';
import { Contract } from '../../models/contract.model';
import { DownPaymentStats } from '../../models/downpayment-payment.model';
import { DownpaymentPaymentService } from '../../services/downpayment-payment.service';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { LucideAngularModule, Ban, Plus, Edit, Trash2, X, DollarSign, RotateCcw, Mail, Check, FileDown, Info, Files, CircleCheck, Clock, Hourglass, AlertCircle, Percent, Wallet, MessageCircle, BellRing } from 'lucide-angular';
import { AuthService } from '../../../../core/services/auth.service';
import { NOTIFICATIONS_PERMISSIONS } from '../../../notifications/config/permissions.config';
import { SendPaymentReminderDialogComponent } from '../../../notifications/components/send-payment-reminder-dialog/send-payment-reminder-dialog.component';
import { PartialPaymentModalComponent } from '../partial-payment-modal/partial-payment-modal.component';
import { EditPaymentModalComponent } from '../edit-payment-modal/edit-payment-modal.component';
import { SendPaymentEmailModalComponent } from '../send-payment-email-modal/send-payment-email-modal.component';
import { SendPaymentWhatsappDialogComponent } from '../send-payment-whatsapp-dialog/send-payment-whatsapp-dialog.component';
import { ContractWhatsappService } from '../../services/contract-whatsapp.service';
import { GeneratePaymentsDialogComponent } from '../generate-payments-dialog/generate-payments-dialog.component';
import { LocalDatePipe } from '../../../../core/pipes/local-date.pipe';

@Component({
  selector: 'app-contract-payments',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    LocalDatePipe,
    MatTooltipModule
  ],
  providers: [DatePipe],
  templateUrl: './contract-payments.component.html',
  styleUrls: ['./contract-payments.component.scss']
})
export class ContractPaymentsComponent implements OnInit, OnChanges {
  @Input() contractId!: string;
  @Input() currency: string = 'USD';
  @Input() contractStatus: string | null = null;
  @Input() contract: Contract | null = null;
  @Output() dataChanged = new EventEmitter<void>();

  payments = signal<Payment[]>([]);
  stats = signal<PaymentStats | null>(null);
  downpaymentStats = signal<DownPaymentStats | null>(null);
  loading = signal(false);
  currentPage = signal(1);
  editingInterestId = signal<string | null>(null);
  interestDraft = signal('');
  readonly pageSize = 20;

  readonly Plus = Plus;
  readonly Edit = Edit;
  readonly Trash2 = Trash2;
  readonly X = X;
  readonly DollarSign = DollarSign;
  readonly RotateCcw = RotateCcw;
  readonly Ban = Ban;
  readonly Mail = Mail;
  readonly FileDown = FileDown;
  readonly Math = Math;
  readonly Check = Check;
  readonly Info = Info;
  readonly FilesIcon = Files;
  readonly CircleCheckIcon = CircleCheck;
  readonly ClockIcon = Clock;
  readonly HourglassIcon = Hourglass;
  readonly AlertCircleIcon = AlertCircle;
  readonly PercentIcon = Percent;
  readonly WalletIcon = Wallet;
  readonly MessageCircle = MessageCircle;

  // WhatsApp: visible solo con permiso y sesión conectada (estado compartido del detalle).
  private readonly contractWhatsapp = inject(ContractWhatsappService, { optional: true });
  readonly canSendWhatsapp = computed(() => this.contractWhatsapp?.canSend() ?? false);

  // Recordatorio de pago: solo con el módulo Notificaciones y permiso de envío.
  readonly BellRing = BellRing;
  readonly canSendReminder = inject(AuthService).hasPermission(NOTIFICATIONS_PERMISSIONS.send);

  constructor(
    private paymentService: PaymentService,
    private downpaymentService: DownpaymentPaymentService,
    private interceptorService: InterceptorService,
    private dialog: MatDialog
  ) {}

  ngOnInit() {
    this.contractWhatsapp?.ensureLoaded();
    this.loadPayments();
    this.loadStats();
    this.refreshDownpaymentStats();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['contractId'] && !changes['contractId'].firstChange) {
      this.loadPayments();
      this.loadStats();
      this.refreshDownpaymentStats();
      return;
    }

    if (changes['contract'] && !changes['contract'].firstChange) {
      this.refreshDownpaymentStats();
    }
  }

  private refreshDownpaymentStats(): void {
    if (this.contract?.down_payment_financed) {
      this.loadDownpaymentStats();
    } else {
      this.downpaymentStats.set(null);
    }
  }

  loadPayments() {
    this.loading.set(true);
    this.paymentService.getPayments(this.contractId).subscribe({
      next: (payments) => {
        this.payments.set(payments);
        this.autoSelectProgressPage(payments);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudieron cargar los pagos'
        });
      }
    });
  }

  loadStats() {
    this.paymentService.getPaymentStats(this.contractId).subscribe({
      next: (stats) => {
        this.stats.set(stats);
      },
      error: () => {}
    });
  }

  loadDownpaymentStats(): void {
    this.downpaymentService.getStats(this.contractId).subscribe({
      next: (stats) => this.downpaymentStats.set(stats),
      error: () => {}
    });
  }

  openScheduleDialog(): void {
    if (!this.showScheduleForm) return;

    if (this.hasExistingSchedule && !this.canRegenerate) {
      const count = this.stats()?.paid_or_partial_count ?? 0;
      const reason = this.stats()?.cannot_regenerate_reason
        || `Hay ${count} pago(s) pagado(s) o parcial(es). Debes revertirlos antes de regenerar.`;
      this.dialog.open(AlertDialogComponent, {
        data: {
          type: 'warning',
          title: 'No se puede regenerar',
          message: `${reason} Usa Revertir en cada cuota cobrada y vuelve a intentarlo.`,
          text_cancel: 'Cerrar',
          text_accept: 'Entendido'
        }
      });
      return;
    }

    const dialogRef = this.dialog.open(GeneratePaymentsDialogComponent, {
      width: '520px',
      data: {
        contractId: this.contractId,
        contract: this.contract,
        mode: this.canRegenerate ? 'regenerate' : 'generate',
        defaultStartDate: this.stats()?.schedule?.start_date || this.contract?.first_payment_date,
        paymentMonths: this.paymentMonths,
        paymentsCount: this.stats()?.total_payments || this.payments().length,
        currency: this.currency
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;
      this.loadPayments();
      this.loadStats();
      this.dataChanged.emit();
    });
  }

  editPayment(payment: Payment) {
    const dialogRef = this.dialog.open(EditPaymentModalComponent, {
      data: { payment, contractId: this.contractId, currency: this.currency }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        console.log('✏️ Payment edited, emitting dataChanged event');
        this.loadPayments();
        this.loadStats();
        this.dataChanged.emit();
      }
    });
  }

  cancelPayment(payment: Payment) {
    confirmPaymentAction(this.dialog, 'cancel', `el pago #${payment.payment_number}`).subscribe((ok) => {
      if (!ok) return;

      this.paymentService.cancelPayment(this.contractId, payment.id).subscribe({
        next: () => {
          this.loadPayments();
          this.loadStats();
          this.dataChanged.emit();
          this.interceptorService.openSnackbar({
            type: 'success',
            title: 'Éxito',
            message: 'Pago cancelado'
          });
        },
        error: (err) => {
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: err.error?.message || 'No se pudo cancelar el pago'
          });
        }
      });
    });
  }

  deletePayment(payment: Payment) {
    confirmPaymentAction(this.dialog, 'delete', `el pago #${payment.payment_number}`).subscribe((ok) => {
      if (!ok) return;

      this.paymentService.deletePayment(this.contractId, payment.id).subscribe({
        next: () => {
          this.loadPayments();
          this.loadStats();
          this.dataChanged.emit();
          this.interceptorService.openSnackbar({
            type: 'success',
            title: 'Éxito',
            message: 'Pago eliminado'
          });
        },
        error: (err) => {
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: err.error?.message || 'No se pudo eliminar el pago'
          });
        }
      });
    });
  }

  getStatusClass(status: string, isOverdue: boolean = false): string {
    if (isOverdue && (status === 'pendiente' || status === 'parcial')) {
      return 'status-pill status-pill--overdue';
    }

    const statusMap: Record<string, string> = {
      pendiente: 'status-pill status-pill--pending',
      pagado: 'status-pill status-pill--paid',
      parcial: 'status-pill status-pill--partial',
      cancelado: 'status-pill status-pill--cancelled'
    };

    return statusMap[status] || 'status-pill status-pill--cancelled';
  }

  getStatusLabel(status: string, isOverdue: boolean = false): string {
    if (status === 'parcial' && isOverdue) {
      return 'Parcial Vencido';
    } else if (status === 'pendiente' && isOverdue) {
      return 'Pendiente Vencido';
    } else if (status === 'parcial') {
      return 'Parcial';
    } else if (status === 'pendiente') {
      return 'Pendiente';
    } else if (status === 'pagado') {
      return 'Pagado';
    } else if (status === 'cancelado') {
      return 'Cancelado';
    } else {
      return status;
    }
  }

  canEdit(payment: Payment): boolean {
    return payment.status === 'pendiente' || payment.status === 'pagado' || payment.status === 'parcial';
  }

  canDelete(payment: Payment): boolean {
    return payment.status !== 'pagado';
  }

  canCancel(payment: Payment): boolean {
    return payment.status === 'pendiente';
  }

  canRegisterPayment(payment: Payment): boolean {
    return payment.status === 'pendiente' || payment.status === 'parcial';
  }

  canResetPayment(payment: Payment): boolean {
    return payment.status === 'pagado' || payment.status === 'parcial';
  }

  resetPayment(payment: Payment) {
    confirmPaymentAction(this.dialog, 'reset', `el pago #${payment.payment_number}`).subscribe((ok) => {
      if (!ok) return;

      this.paymentService.resetPayment(this.contractId, payment.id).subscribe({
        next: () => {
          this.loadPayments();
          this.loadStats();
          this.dataChanged.emit();
          this.interceptorService.openSnackbar({
            type: 'success',
            title: 'Éxito',
            message: 'Pago revertido correctamente'
          });
        },
        error: (err) => {
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: err.error?.message || 'No se pudo revertir el pago'
          });
        }
      });
    });
  }

  downloadReceipt(payment: Payment) {
    this.paymentService.downloadReceipt(this.contractId, payment.id).subscribe({
      next: ({ blob, filename }) => {
        openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), `Recibo ${payment.payment_number}`, filename);
      },
      error: () => {
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudo descargar el recibo'
        });
      }
    });
  }

  sendPaymentEmail(payment: Payment) {
    const dialogRef = this.dialog.open(SendPaymentEmailModalComponent, {
      width: '960px',
      maxWidth: '96vw',
      disableClose: false,
      data: { payment, contractId: this.contractId }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        console.log('Payment email sent:', result);
      }
    });
  }

  /** Cuota vencida y abierta (misma regla que la línea roja de la fila). */
  isOverdueRow(payment: Payment): boolean {
    return !!payment.is_overdue && (payment.status === 'pendiente' || payment.status === 'parcial');
  }

  /** Recordatorio de pago (módulo Notificaciones): todas las cuotas vencidas del contrato. */
  sendPaymentReminder() {
    this.dialog.open(SendPaymentReminderDialogComponent, {
      width: '460px',
      maxWidth: '96vw',
      autoFocus: false,
      data: { contractId: this.contractId, contractNumber: this.contract?.contract_number ?? null },
    });
  }

  sendPaymentWhatsapp(payment: Payment) {
    this.dialog.open(SendPaymentWhatsappDialogComponent, {
      width: '440px',
      maxWidth: '96vw',
      autoFocus: 'first-tabbable',
      data: {
        contractId: this.contractId,
        paymentId: payment.id,
        paymentNumber: payment.payment_number,
        kind: 'payment',
      },
    });
  }

  get isCashSale(): boolean {
    return this.contract?.sale_type === 'cash';
  }

  get isContractCompleted(): boolean {
    const status = (this.contractStatus || '').toLowerCase().trim();
    return status === 'completado' || status === 'completed';
  }

  get isDownpaymentFinancingBlocking(): boolean {
    if (!this.contract?.down_payment_financed) return false;
    const stats = this.downpaymentStats();
    if (!stats) return true;
    if (stats.downpayment_financing_complete) return false;
    const remaining = Number(stats.down_payment_remaining);
    return !(
      stats.down_payment_target_defined &&
      Number.isFinite(remaining) &&
      remaining <= 0
    );
  }

  get downpaymentBlockingMessage(): string {
    const stats = this.downpaymentStats();
    if (!stats?.down_payment_target_defined) {
      return 'Define y liquida el enganche financiado antes de generar los pagos del contrato.';
    }
    return 'Completa todos los pagos de enganche antes de generar los pagos del contrato.';
  }

  /** Monto pendiente solo de pagos vencidos (no todo total_pending). */
  get hasLateInterestConfig(): boolean {
    const stats = this.stats();
    const rate = stats?.late_interest_rate_percent ?? Number(this.contract?.interest_rate || 0);
    return rate > 0;
  }

  statShare(count: number): number {
    const total = Number(this.stats()?.total_payments ?? 0);
    if (!total) return 0;
    return Math.round((Number(count || 0) / total) * 100);
  }

  get partialCount(): number {
    const stats = this.stats();
    return Number(stats?.partial_count || 0) + Number(stats?.partial_overdue_count || 0);
  }

  get pendingCount(): number {
    const stats = this.stats();
    return Number(stats?.pending_count || 0) + Number(stats?.pending_overdue_count || 0);
  }

  private sumPayments(field: 'amount' | 'amount_paid' | 'amount_pending'): number {
    return this.payments().reduce((total, payment) => total + Number(payment[field] || 0), 0);
  }

  get amountTotal(): number {
    return this.sumPayments('amount');
  }

  get paidTotal(): number {
    return this.sumPayments('amount_paid');
  }

  get pendingTotal(): number {
    return this.sumPayments('amount_pending');
  }

  get lateInterestPaymentsLabel(): string {
    const rows = this.stats()?.late_interest_payments || [];
    if (!rows.length) return 'Sin cuotas con interés';
    return rows.map((row) => `#${row.payment_number}`).join(' · ');
  }

  interestTooltip(payment: Payment): string {
    const rate = payment.late_interest_rate_percent
      ?? this.stats()?.late_interest_rate_percent
      ?? Number(this.contract?.interest_rate || 0);
    const days = payment.late_interest_grace_days
      ?? this.stats()?.late_interest_grace_days
      ?? Number(this.contract?.payment_due_day || 0);
    const suggested = payment.late_interest_suggested ?? 0;

    if (!rate) {
      return 'Configura el interés de morosos en Editar.';
    }

    const rule = `A partir de ${days} día(s) después del vencimiento se cobra ${rate}%`;
    if (payment.late_interest_waived) {
      return `${rule}. Este pago está omitido.`;
    }
    if ((payment.late_interest_amount || 0) > 0) {
      return `${rule} ($${suggested.toFixed(2)} sobre la cuota).`;
    }
    return `${rule} sobre la cuota.`;
  }

  startEditInterest(payment: Payment): void {
    this.editingInterestId.set(payment.id);
    this.interestDraft.set(String(payment.late_interest_amount ?? payment.late_interest_suggested ?? ''));
  }

  cancelEditInterest(): void {
    this.editingInterestId.set(null);
    this.interestDraft.set('');
  }

  saveInterest(payment: Payment): void {
    const raw = this.interestDraft().trim();
    if (raw === '') {
      this.restoreInterest(payment);
      return;
    }

    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount < 0) {
      this.interceptorService.openSnackbar({
        type: 'warning',
        title: 'Advertencia',
        message: 'El interés debe ser un monto válido'
      });
      return;
    }

    this.persistLateInterest(payment, { amount });
  }

  waiveInterest(payment: Payment): void {
    this.persistLateInterest(payment, { waived: true, amount: 0 });
  }

  restoreInterest(payment: Payment): void {
    this.persistLateInterest(payment, { waived: false, amount: null });
  }

  private persistLateInterest(payment: Payment, data: { amount?: number | null; waived?: boolean }): void {
    this.paymentService.updateLateInterest(this.contractId, payment.id, data).subscribe({
      next: () => {
        this.cancelEditInterest();
        this.loadPayments();
        this.loadStats();
        this.dataChanged.emit();
      },
      error: (err) => {
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: err.error?.message || 'No se pudo actualizar el interés'
        });
      }
    });
  }

  get overdueAmount(): number {
    const stats = this.stats();
    if (!stats) return 0;

    if (stats.overdue_amount != null && stats.overdue_amount >= 0) {
      return stats.overdue_amount;
    }

    // Fallback si el backend aún no envía overdue_amount

    return this.payments()
      .filter((p) => p.is_overdue && (p.status === 'pendiente' || p.status === 'parcial'))
      .reduce((sum, p) => sum + (p.amount_pending || 0), 0);
  }

  get canGenerate(): boolean {
    const stats = this.stats();
    if (stats?.can_generate != null) return stats.can_generate;
    return this.payments().length === 0;
  }

  get canRegenerate(): boolean {
    const stats = this.stats();
    if (stats?.can_regenerate != null) return stats.can_regenerate;
    if (!stats) return false;
    return this.payments().length > 0 && (stats.paid_or_partial_count ?? 0) === 0;
  }

  get hasExistingSchedule(): boolean {
    return this.payments().length > 0 || (this.stats()?.total_payments ?? 0) > 0;
  }

  get showScheduleForm(): boolean {
    return !this.isCashSale
      && !this.isContractCompleted
      && !this.isDownpaymentFinancingBlocking
      && (this.canGenerate || this.hasExistingSchedule);
  }

  get calendarStartDate(): string | null {
    return this.stats()?.schedule?.start_date || null;
  }

  get calendarEndDate(): string | null {
    return this.stats()?.schedule?.end_date || null;
  }

  get paymentMonths(): number {
    return this.stats()?.schedule?.payment_months
      || this.contract?.payment_months
      || 0;
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.payments().length / this.pageSize));
  }

  get paginatedPayments(): Payment[] {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.payments().slice(start, start + this.pageSize);
  }

  setPage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage.set(page);
  }

  private autoSelectProgressPage(payments: Payment[]): void {
    if (!payments.length) {
      this.currentPage.set(1);
      return;
    }

    let lastPaidIndex = -1;
    for (let i = payments.length - 1; i >= 0; i--) {
      const payment = payments[i];
      const hasAnyPayment = (payment.amount_paid || 0) > 0 || payment.status === 'pagado' || payment.status === 'parcial';
      if (hasAnyPayment) {
        lastPaidIndex = i;
        break;
      }
    }

    const targetIndex = lastPaidIndex >= 0 ? lastPaidIndex : 0;
    const targetPage = Math.floor(targetIndex / this.pageSize) + 1;
    this.currentPage.set(targetPage);
  }

  registerPayment(payment: Payment) {
    const dialogRef = this.dialog.open(PartialPaymentModalComponent, {
      data: { payment, contractId: this.contractId, currency: this.currency }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        console.log('💰 Payment registered, emitting dataChanged event');
        this.loadPayments();
        this.loadStats();
        this.dataChanged.emit();
      }
    });
  }
}
