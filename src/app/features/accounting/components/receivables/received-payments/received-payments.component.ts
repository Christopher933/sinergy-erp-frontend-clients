import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { catchError, of, Subject, switchMap } from 'rxjs';
import { ToastService } from '../../../../../core/services/toast.service';
import { PdfOpening } from '../../../../../core/utils/pdf-opening.util';
import { resolveHttpErrorMessage } from '../../../../../core/utils/http-error-message.util';
import { InventoryLocationFiscal } from '../../../../inventory/models/inventory-location.model';
import { ReceivedPayment } from '../../../models/receivables.model';
import { AccountingService } from '../../../services/accounting.service';
import { ReceivablesService } from '../../../services/receivables.service';
import { paymentMethodLabel, PaymentPeriod, periodRange, roundMoney } from '../../../utils/receivables.util';
import { openInvoicePdfViewer } from '../../invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';

/** Todos los pagos de clientes del periodo: los de cobranza, los de caja y los de la orden. */
@Component({
  selector: 'app-received-payments',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './received-payments.component.html',
  styleUrl: './received-payments.component.scss',
})
export class ReceivedPaymentsComponent {
  readonly opening = new PdfOpening();
  readonly fiscalOptions = input<InventoryLocationFiscal[]>([]);
  readonly customer = output<number>();

  private readonly api = inject(ReceivablesService);
  private readonly accounting = inject(AccountingService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly load$ = new Subject<void>();
  readonly methodLabel = paymentMethodLabel;
  readonly periods: Array<{ id: PaymentPeriod; label: string }> = [
    { id: 'today', label: 'Hoy' },
    { id: 'yesterday', label: 'Ayer' },
    { id: 'week', label: 'Semana' },
    { id: 'month', label: 'Mes' },
    { id: 'range', label: 'Rango' },
  ];

  readonly period = signal<PaymentPeriod>('week');
  readonly from = signal(periodRange('week').from);
  readonly to = signal(periodRange('week').to);
  readonly fiscalId = signal('');
  readonly search = signal('');
  readonly rows = signal<ReceivedPayment[] | null>(null);
  readonly hasMore = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly total = computed(() => this.sum('MXN'));
  readonly totalUsd = computed(() => this.sum('USD'));

  constructor() {
    this.load$
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          this.error.set('');
          return this.api
            .payments({
              date_from: this.from(),
              date_to: this.to(),
              fiscal_configuration_id: this.fiscalId() || undefined,
              search: this.search().trim() || undefined,
            })
            .pipe(
              catchError((error) => {
                this.error.set(resolveHttpErrorMessage(error, 'No se pudieron cargar los pagos'));
                return of(null);
              }),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.loading.set(false);
        if (!result) return;
        this.rows.set(result.payments);
        this.hasMore.set(result.has_more);
      });
    effect(() => {
      if (!this.from() || !this.to() || this.from() > this.to()) return;
      this.fiscalId();
      this.search();
      untracked(() => this.load$.next());
    });
  }

  setPeriod(period: PaymentPeriod): void {
    this.period.set(period);
    if (period === 'range') return;
    const range = periodRange(period);
    this.from.set(range.from);
    this.to.set(range.to);
  }

  private timer: ReturnType<typeof setTimeout> | null = null;
  onSearch(value: string): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.search.set(value), 300);
  }

  origin(row: ReceivedPayment): string {
    if (row.folio) return row.folio;
    return row.source === 'pos_cobranza' ? 'Caja' : row.source === 'advance' ? 'Anticipo' : 'Orden';
  }

  complement(row: ReceivedPayment): { text: string; tone: string } | null {
    switch (row.complement_status) {
      case 'stamped':
        return { text: 'Timbrado', tone: 'good' };
      case 'failed':
        return { text: 'Falta timbrar', tone: 'bad' };
      case 'none':
        return { text: 'No lleva', tone: 'neutral' };
      default:
        return null;
    }
  }

  openComplement(event: Event, row: ReceivedPayment): void {
    event.stopPropagation();
    this.opening.run(row.complement_id!, this.accounting.getElectronicInvoicePdfUrl(row.complement_id!)).subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, `Complemento ${row.folio}`),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir el complemento')),
    });
  }

  private sum(currency: string): number {
    return roundMoney((this.rows() ?? []).filter((row) => row.currency === currency).reduce((total, row) => total + row.amount, 0));
  }
}
