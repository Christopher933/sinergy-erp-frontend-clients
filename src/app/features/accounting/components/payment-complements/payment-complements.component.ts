import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { catchError, of, Subject, switchMap } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { PdfOpening } from '../../../../core/utils/pdf-opening.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { InventoryLocationFiscal } from '../../../inventory/models/inventory-location.model';
import { ComplementContent, ComplementQuery, PaymentComplement } from '../../models/payment-complement.model';
import { AccountingService } from '../../services/accounting.service';
import { ReceivablesService } from '../../services/receivables.service';
import { PaymentPeriod, periodRange, roundMoney } from '../../utils/receivables.util';
import { openInvoicePdfViewer } from '../invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';

const METHODS: Record<string, string> = {
  '01': 'Efectivo',
  '02': 'Cheque',
  '03': 'Transferencia',
  '04': 'Tarjeta de crédito',
  '28': 'Tarjeta de débito',
};

/** Todos los complementos de pago (CEP) del periodo, con PDF, XML y descarga en ZIP para el contador. */
@Component({
  selector: 'app-payment-complements',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payment-complements.component.html',
  styleUrl: './payment-complements.component.scss',
})
export class PaymentComplementsComponent {
  readonly opening = new PdfOpening();
  readonly fiscalOptions = input<InventoryLocationFiscal[]>([]);

  private readonly api = inject(ReceivablesService);
  private readonly accounting = inject(AccountingService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly load$ = new Subject<void>();
  readonly periods: Array<{ id: PaymentPeriod; label: string }> = [
    { id: 'today', label: 'Hoy' },
    { id: 'week', label: 'Semana' },
    { id: 'month', label: 'Mes' },
    { id: 'last-month', label: 'Mes pasado' },
    { id: 'range', label: 'Rango' },
  ];
  readonly downloads: Array<{ id: ComplementContent; label: string; hint: string }> = [
    { id: 'all', label: 'Todo en ZIP', hint: 'PDF, XML y la relación en Excel' },
    { id: 'pdf', label: 'Solo PDF', hint: 'ZIP con los PDF' },
    { id: 'xml', label: 'Solo XML', hint: 'ZIP con los XML' },
    { id: 'excel', label: 'Relación en Excel', hint: 'Cada complemento y las facturas que cubre' },
  ];

  readonly period = signal<PaymentPeriod>('month');
  readonly from = signal(periodRange('month').from);
  readonly to = signal(periodRange('month').to);
  readonly fiscalId = signal('');
  readonly state = signal<'' | 'live' | 'cancelled'>('');
  readonly search = signal('');
  readonly rows = signal<PaymentComplement[] | null>(null);
  readonly hasMore = signal(false);
  readonly loading = signal(false);
  readonly downloading = signal(false);
  readonly error = signal('');
  readonly picked = signal<ReadonlySet<string>>(new Set());
  readonly validRange = computed(() => !!this.from() && !!this.to() && this.from() <= this.to());
  readonly allPicked = computed(() => !!this.rows()?.length && this.rows()!.every((row) => this.picked().has(row.id)));
  /** Los cancelados no suman. */
  readonly totals = computed(() =>
    ['MXN', 'USD']
      .map((currency) => ({
        currency,
        amount: roundMoney(
          (this.rows() ?? [])
            .filter((row) => row.currency === currency && row.state !== 'cancelled')
            .reduce((total, row) => total + row.amount, 0),
        ),
      }))
      .filter((item) => item.amount > 0),
  );

  constructor() {
    this.load$
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          this.error.set('');
          return this.api.complements(this.query()).pipe(
            catchError((error) => {
              this.error.set(resolveHttpErrorMessage(error, 'No se pudieron cargar los complementos'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.loading.set(false);
        if (!result) return;
        this.rows.set(result.complements);
        this.hasMore.set(result.has_more);
      });
    effect(() => {
      this.query();
      if (!this.validRange()) return;
      untracked(() => {
        this.picked.set(new Set());
        this.load$.next();
      });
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

  toggle(id: string): void {
    const next = new Set(this.picked());
    if (!next.delete(id)) next.add(id);
    this.picked.set(next);
  }

  toggleAll(): void {
    this.picked.set(this.allPicked() ? new Set() : new Set(this.rows()?.map((row) => row.id)));
  }

  methods(row: PaymentComplement): string {
    return row.methods.map((method) => METHODS[method] ?? `Forma ${method}`).join(', ');
  }

  folios(row: PaymentComplement): string {
    return row.documents.map((item) => item.folio).join(', ');
  }

  status(row: PaymentComplement): { text: string; tone: string } {
    if (row.state === 'cancelled') return { text: 'Cancelado', tone: 'bad' };
    if (row.state === 'cancelling') return { text: 'Cancelando', tone: 'warn' };
    return row.demo ? { text: 'Demo', tone: 'neutral' } : { text: 'Vigente', tone: 'good' };
  }

  openPdf(row: PaymentComplement): void {
    this.opening.run(row.id, this.accounting.getElectronicInvoicePdfUrl(row.id)).subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, `Complemento ${row.folio}`, `${row.folio} - ${row.customer}.pdf`),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir el complemento')),
    });
  }

  downloadXml(row: PaymentComplement): void {
    this.api.downloadComplementXml(row.id, `${row.folio}.xml`).subscribe({
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo descargar el XML')),
    });
  }

  download(content: ComplementContent, menu: HTMLDetailsElement): void {
    menu.open = false;
    if (this.downloading() || !this.validRange()) return;
    this.downloading.set(true);
    const ids = [...this.picked()];
    this.api.downloadComplements({ ...this.query(), content, ids: ids.length ? ids : undefined }).subscribe({
      next: () => this.downloading.set(false),
      error: (error) => {
        this.downloading.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron descargar los complementos'));
      },
    });
  }

  private query(): ComplementQuery {
    return {
      date_from: this.from(),
      date_to: this.to(),
      fiscal_configuration_id: this.fiscalId() || undefined,
      search: this.search().trim() || undefined,
      state: this.state() || undefined,
    };
  }
}
