import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { confirmPaymentAction } from '../../utils/confirm-payment-action';
import { CommonModule } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideAngularModule, Ban, DollarSign, Edit, RotateCcw, Trash2, Plus, Pencil, FileDown, Mail, Files, CircleCheck, Clock, Hourglass, AlertCircle, BadgeDollarSign, MessageCircle, BellRing } from 'lucide-angular';
import { AuthService } from '../../../../core/services/auth.service';
import { NOTIFICATIONS_PERMISSIONS } from '../../../notifications/config/permissions.config';
import { SendPaymentReminderDialogComponent } from '../../../notifications/components/send-payment-reminder-dialog/send-payment-reminder-dialog.component';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { Contract, getDownPaymentTarget } from '../../models/contract.model';
import { DownPaymentPayment, DownPaymentStats } from '../../models/downpayment-payment.model';
import { DownpaymentPaymentService } from '../../services/downpayment-payment.service';
import { PaymentService } from '../../services/payment.service';
import { SendPaymentEmailModalComponent } from '../send-payment-email-modal/send-payment-email-modal.component';
import { SendPaymentWhatsappDialogComponent } from '../send-payment-whatsapp-dialog/send-payment-whatsapp-dialog.component';
import { ContractWhatsappService } from '../../services/contract-whatsapp.service';
import { LocalDatePipe } from '../../../../core/pipes/local-date.pipe';
import { PartialDownpaymentModalComponent } from '../partial-downpayment-modal/partial-downpayment-modal.component';
import { EditDownpaymentPaymentModalComponent } from '../edit-downpayment-payment-modal/edit-downpayment-payment-modal.component';
import { GenerateDownpaymentDialogComponent } from '../generate-downpayment-dialog/generate-downpayment-dialog.component';
import { EditDownpaymentTargetModalComponent } from '../edit-downpayment-target-modal/edit-downpayment-target-modal.component';
import { AddManualDownpaymentDialogComponent } from '../add-manual-downpayment-dialog/add-manual-downpayment-dialog.component';

@Component({
  selector: 'app-contract-downpayment-payments',
  standalone: true,
  imports: [CommonModule, LocalDatePipe, MatTooltipModule, LucideAngularModule],
  templateUrl: './contract-downpayment-payments.component.html',
  styleUrl: './contract-downpayment-payments.component.scss'
})
export class ContractDownpaymentPaymentsComponent implements OnInit {
  @Input() contractId!: string;
  @Input() currency = 'USD';
  @Input() contract: Contract | null = null;
  @Output() dataChanged = new EventEmitter<void>();

  payments = signal<DownPaymentPayment[]>([]);
  stats = signal<DownPaymentStats | null>(null);
  loading = signal(false);
  generating = signal(false);
  currentPage = signal(1);
  readonly pageSize = 20;
  readonly Math = Math;
  readonly DollarSign = DollarSign;
  readonly Edit = Edit;
  readonly RotateCcw = RotateCcw;
  readonly Ban = Ban;
  readonly Trash2 = Trash2;
  readonly Plus = Plus;
  readonly Pencil = Pencil;
  readonly FileDown = FileDown;
  readonly Mail = Mail;
  readonly FilesIcon = Files;
  readonly CircleCheckIcon = CircleCheck;
  readonly ClockIcon = Clock;
  readonly HourglassIcon = Hourglass;
  readonly AlertCircleIcon = AlertCircle;
  readonly BadgeDollarSignIcon = BadgeDollarSign;
  readonly PencilIcon = Pencil;

  readonly MessageCircle = MessageCircle;

  // WhatsApp: visible solo con permiso y sesión conectada (estado compartido del detalle).
  private readonly contractWhatsapp = inject(ContractWhatsappService, { optional: true });
  readonly canSendWhatsapp = computed(() => this.contractWhatsapp?.canSend() ?? false);

  // Recordatorio de pago: solo con el módulo Notificaciones y permiso de envío.
  readonly BellRing = BellRing;
  readonly canSendReminder = inject(AuthService).hasPermission(NOTIFICATIONS_PERMISSIONS.send);

  constructor(
    private downpaymentService: DownpaymentPaymentService,
    private paymentService: PaymentService,
    private interceptorService: InterceptorService,
    private dialog: MatDialog
  ) {}

  statShare(count: number): number {
    const total = Number(this.stats()?.total_payments ?? 0);
    if (!total) return 0;
    return Math.round((Number(count || 0) / total) * 100);
  }

  downloadReceipt(payment: DownPaymentPayment): void {
    this.paymentService.downloadReceipt(this.contractId, payment.id, 'downpayment').subscribe({
      next: ({ blob, filename }) => {
        openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), `Recibo ${payment.payment_number}`, filename);
      },
      error: () => {
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudo descargar el recibo',
        });
      },
    });
  }

  sendReceipt(payment: DownPaymentPayment): void {
    this.dialog.open(SendPaymentEmailModalComponent, {
      width: '960px',
      maxWidth: '96vw',
      data: { payment, contractId: this.contractId, kind: 'downpayment' },
    });
  }

  /** Cuota vencida y abierta (misma regla que la línea roja de la fila). */
  isOverdueRow(payment: DownPaymentPayment): boolean {
    return !!payment.is_overdue && (payment.status === 'pendiente' || payment.status === 'parcial');
  }

  /** Recordatorio de pago (módulo Notificaciones): todas las cuotas vencidas del contrato. */
  sendPaymentReminder(): void {
    this.dialog.open(SendPaymentReminderDialogComponent, {
      width: '460px',
      maxWidth: '96vw',
      autoFocus: false,
      data: { contractId: this.contractId, contractNumber: this.contract?.contract_number ?? null },
    });
  }

  sendReceiptWhatsapp(payment: DownPaymentPayment): void {
    this.dialog.open(SendPaymentWhatsappDialogComponent, {
      width: '440px',
      maxWidth: '96vw',
      autoFocus: 'first-tabbable',
      data: {
        contractId: this.contractId,
        paymentId: payment.id,
        paymentNumber: payment.payment_number,
        kind: 'downpayment',
      },
    });
  }

  ngOnInit(): void {
    this.contractWhatsapp?.ensureLoaded();
    this.loadPayments();
    this.loadStats();
  }

  get isCashSale(): boolean {
    return this.contract?.sale_type === 'cash';
  }

  /** Enganche en cuotas de un financiado. Un contado no entra aquí. */
  get isFinanced(): boolean {
    return !this.isCashSale && !!this.contract?.down_payment_financed;
  }

  get canRecordDownPayments(): boolean {
    return this.isCashSale || this.isFinanced;
  }

  get cashPrice(): number {
    return Number(this.contract?.total_price) || 0;
  }

  get cashPending(): number {
    if (this.contract?.status === 'completado') {
      return 0;
    }
    return Math.max(0, Math.round((this.cashPrice - this.appliedAmount) * 100) / 100);
  }

  get appliedAmount(): number {
    return this.stats()?.down_payment_applied ?? this.contract?.down_payment ?? 0;
  }

  get targetAmount(): number | null {
    const fromStats = this.stats()?.down_payment_target;
    if (fromStats != null) return fromStats;
    return this.contract ? getDownPaymentTarget(this.contract) : null;
  }

  get pendingAmount(): number {
    const raw = this.stats()?.down_payment_remaining;
    const remaining = Number(raw);
    if (raw != null && Number.isFinite(remaining)) return remaining;
    if (this.targetAmount != null) {
      return Math.max(0, this.targetAmount - this.appliedAmount);
    }
    return 0;
  }

  get financingStatusLabel(): string {
    if (this.stats()?.downpayment_financing_complete) {
      return 'Completado';
    }
    if (this.pendingAmount <= 0 && this.targetAmount != null && this.targetAmount > 0) {
      return 'Completado';
    }
    const target = this.targetAmount;
    if (target != null && this.appliedAmount >= target) {
      return 'Completado';
    }
    return 'En proceso';
  }

  editTarget(): void {
    const dialogRef = this.dialog.open(EditDownpaymentTargetModalComponent, {
      data: {
        contractId: this.contractId,
        currency: this.currency,
        currentTarget: this.targetAmount,
        appliedAmount: this.appliedAmount
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;
      this.loadStats();
      this.loadPayments();
      this.dataChanged.emit();
    });
  }

  get showGenerateInstallmentsButton(): boolean {
    return this.isFinanced && !this.stats()?.downpayment_financing_complete;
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

  get scheduleSummary(): string {
    const stats = this.stats();
    const total = Number(stats?.total_payments ?? this.payments().length);
    const paid = Number(stats?.paid_count ?? 0);
    const partial = Number(stats?.partial_count ?? 0);
    const pending = Number(stats?.pending_count ?? 0);
    if (total > 0 && paid === total && partial === 0 && pending === 0) {
      return `${total} abonos · todos pagados`;
    }
    return `${total} abonos · ${paid} pagados · ${partial} parciales · ${pending} pendientes`;
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.payments().length / this.pageSize));
  }

  get paginatedPayments(): DownPaymentPayment[] {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.payments().slice(start, start + this.pageSize);
  }

  setPage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage.set(page);
  }

  loadPayments(): void {
    this.loading.set(true);
    this.downpaymentService.getPayments(this.contractId).subscribe({
      next: (payments) => {
        this.payments.set(payments);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No se pudieron cargar los pagos de enganche'
        });
      }
    });
  }

  loadStats(): void {
    this.downpaymentService.getStats(this.contractId).subscribe({
      next: (stats) => this.stats.set(stats),
      error: () => {}
    });
  }

  addManualPayment(): void {
    const dialogRef = this.dialog.open(AddManualDownpaymentDialogComponent, {
      data: { contractId: this.contractId, currency: this.currency }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;
      this.loadPayments();
      this.loadStats();
      this.dataChanged.emit();
    });
  }

  generateInstallments(): void {
    if (!this.contract) return;

    const dialogRef = this.dialog.open(GenerateDownpaymentDialogComponent, {
      width: '520px',
      data: { contract: this.contract, appliedAmount: this.appliedAmount }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;

      const target = Number(result.down_payment_target);
      if (!target || target <= 0) {
        this.interceptorService.openSnackbar({
          type: 'warning',
          title: 'Advertencia',
          message: 'La meta de enganche debe ser mayor a 0'
        });
        return;
      }

      if (target <= this.appliedAmount) {
        this.interceptorService.openSnackbar({
          type: 'warning',
          title: 'Advertencia',
          message: 'La meta debe ser mayor al monto ya abonado'
        });
        return;
      }

      this.generating.set(true);
      this.downpaymentService.generate(this.contractId, {
        down_payment_target: target,
        down_payment_months: Number(result.down_payment_months),
        first_payment_date: result.first_payment_date,
        payment_day: Number(result.payment_day) || 5
      }).subscribe({
        next: () => {
          this.generating.set(false);
          this.loadPayments();
          this.loadStats();
          this.dataChanged.emit();
          this.interceptorService.openSnackbar({
            type: 'success',
            title: 'Éxito',
            message: 'Cuotas de enganche generadas correctamente'
          });
        },
        error: (err) => {
          this.generating.set(false);
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: err.error?.message || 'No se pudieron generar las cuotas de enganche'
          });
        }
      });
    });
  }

  registerPayment(payment: DownPaymentPayment): void {
    const dialogRef = this.dialog.open(PartialDownpaymentModalComponent, {
      data: { payment, contractId: this.contractId, currency: this.currency }
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadPayments();
        this.loadStats();
        this.dataChanged.emit();
      }
    });
  }

  editPayment(payment: DownPaymentPayment): void {
    const dialogRef = this.dialog.open(EditDownpaymentPaymentModalComponent, {
      data: { payment, contractId: this.contractId, currency: this.currency }
    });
    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadPayments();
        this.loadStats();
        this.dataChanged.emit();
      }
    });
  }

  cancelPayment(payment: DownPaymentPayment): void {
    confirmPaymentAction(this.dialog, 'cancel', `el enganche #${payment.payment_number}`).subscribe((ok) => {
      if (!ok) return;
      this.downpaymentService.cancelPayment(this.contractId, payment.id).subscribe({
        next: () => {
          this.loadPayments();
          this.loadStats();
          this.dataChanged.emit();
        },
        error: (err) => {
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: err.error?.message || 'No se pudo cancelar el pago de enganche'
          });
        }
      });
    });
  }

  resetPayment(payment: DownPaymentPayment): void {
    confirmPaymentAction(this.dialog, 'reset', `el enganche #${payment.payment_number}`).subscribe((ok) => {
      if (!ok) return;
      this.downpaymentService.resetPayment(this.contractId, payment.id).subscribe({
        next: () => {
          this.loadPayments();
          this.loadStats();
          this.dataChanged.emit();
        },
        error: (err) => {
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: err.error?.message || 'No se pudo resetear el pago de enganche'
          });
        }
      });
    });
  }

  deletePayment(payment: DownPaymentPayment): void {
    confirmPaymentAction(this.dialog, 'delete', `el enganche #${payment.payment_number}`).subscribe((ok) => {
      if (!ok) return;
      this.downpaymentService.deletePayment(this.contractId, payment.id).subscribe({
        next: () => {
          this.loadPayments();
          this.loadStats();
          this.dataChanged.emit();
        },
        error: (err) => {
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: err.error?.message || 'No se pudo eliminar el pago de enganche'
          });
        }
      });
    });
  }

  /** Cancelar solo aplica a cuotas sin cobrar: una pagada se revierte, no se cancela. */
  canCancelPayment(payment: DownPaymentPayment): boolean {
    const status = String(payment.status || '').toLowerCase();
    return status !== 'pagado' && status !== 'cancelado';
  }

  canRegisterPayment(payment: DownPaymentPayment): boolean {
    return payment.status === 'pendiente' || payment.status === 'parcial';
  }

  canResetPayment(payment: DownPaymentPayment): boolean {
    return payment.status === 'pagado' || payment.status === 'parcial';
  }

  canEdit(payment: DownPaymentPayment): boolean {
    return payment.status !== 'cancelado';
  }

  getStatusClass(status: string, isOverdue = false): string {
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

  getStatusLabel(status: string, isOverdue = false): string {
    if (status === 'parcial' && isOverdue) return 'Parcial Vencido';
    if (status === 'pendiente' && isOverdue) return 'Pendiente Vencido';
    if (status === 'parcial') return 'Parcial';
    if (status === 'pendiente') return 'Pendiente';
    if (status === 'pagado') return 'Pagado';
    if (status === 'cancelado') return 'Cancelado';
    return status;
  }
}
