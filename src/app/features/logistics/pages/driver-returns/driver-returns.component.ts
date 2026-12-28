import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { merge } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { DriverReturnDialogComponent } from '../../components/driver-return-dialog/driver-return-dialog.component';
import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import { SHIPPING_DELIVERY_EVENT } from '../../models/delivery.model';
import {
  DELIVERY_BILLING_EVENT,
  DriverReturn,
  DriverReturnStatus,
  OrderDocumentKind,
  documentCounts,
} from '../../models/delivery-billing.model';
import { DeliveryBillingService } from '../../services/delivery-billing.service';
import { LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';
import { isoDay } from '../../utils/week.util';

const KINDS: OrderDocumentKind[] = ['RE', 'CN', 'CR', 'N'];
const STATUS_OPTIONS: Array<{ value: DriverReturnStatus; label: string }> = [
  { value: 'pending', label: 'Por recibir' },
  { value: 'closed', label: 'Recibidos' },
  { value: 'all', label: 'Todos' },
];

/** Recepción de choferes: Caja recibe documentos y efectivo de cada viaje en ruta. */
@Component({
  selector: 'app-driver-returns',
  standalone: true,
  imports: [DatePipe, DecimalPipe, LogisticsTabsComponent, PageHeaderComponent, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './driver-returns.component.html',
  styleUrl: './driver-returns.component.scss',
})
export class DriverReturnsComponent {
  private readonly api = inject(DeliveryBillingService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly branchScope = inject(LogisticsBranchScopeService);

  readonly kinds = KINDS;
  readonly statusOptions = STATUS_OPTIONS;
  readonly status = signal<DriverReturnStatus>('pending');
  readonly from = signal('');
  readonly to = signal('');
  readonly rows = signal<DriverReturn[]>([]);
  readonly loading = signal(true);
  readonly failed = signal('');
  readonly reporting = signal(false);

  readonly views = computed(() =>
    this.rows().map((row) => {
      const folios = Object.fromEntries(
        KINDS.map((kind) => [kind, row.documents.filter((item) => item.kind === kind).map((item) => item.folio).join(', ')]),
      ) as Record<OrderDocumentKind, string>;
      return {
        row,
        folios,
        summary: documentCounts(row.documents.map((item) => item.kind)),
        difference: Math.round((row.cash_received - row.cash_expected) * 100) / 100,
        tone: row.closed_at ? 'good' : row.missing ? 'bad' : row.started_at ? 'info' : 'warn',
        state: row.closed_at ? 'Recibido' : row.missing ? 'Faltan documentos' : row.started_at ? 'Recibiendo' : 'En ruta',
      };
    }),
  );

  readonly stats = computed<StatStripItem[]>(() => {
    const rows = this.rows();
    const sum = (pick: (row: DriverReturn) => number) => rows.reduce((total, row) => total + pick(row), 0);
    const money = (value: number) => `$${value.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const missing = sum((row) => row.missing);
    return [
      { key: 'drivers', label: 'Choferes', count: String(rows.length), meta: 'En esta lista', clickable: false },
      {
        key: 'documents',
        label: 'Documentos recibidos',
        count: `${sum((row) => row.received)}/${sum((row) => row.documents.length)}`,
        meta: missing ? `${missing} ${missing === 1 ? 'no aparece' : 'no aparecen'}` : 'Facturas y remisiones',
        tone: missing ? 'late' : 'default',
        clickable: false,
      },
      { key: 'expected', label: 'Efectivo por entregar', count: money(sum((row) => row.cash_expected)), meta: 'Según lo entregado', clickable: false },
      { key: 'received', label: 'Efectivo recibido', count: money(sum((row) => row.cash_received)), meta: 'Contado en Caja', tone: 'good', clickable: false },
    ];
  });

  private request = 0;

  constructor() {
    this.branchScope
      .ensureLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    const realtime = inject(RealtimeService);
    merge(realtime.on(SHIPPING_DELIVERY_EVENT), realtime.on(DELIVERY_BILLING_EVENT))
      .pipe(debounceTime(800), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload(true));
  }

  reload(quiet = false): void {
    const request = ++this.request;
    if (!quiet) this.loading.set(true);
    this.api
      .driverReturns(this.params())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          if (request !== this.request) return;
          this.rows.set(rows ?? []);
          this.failed.set('');
          this.loading.set(false);
        },
        error: (error) => {
          if (request !== this.request) return;
          this.loading.set(false);
          if (quiet) return;
          this.rows.set([]);
          this.failed.set(resolveHttpErrorMessage(error, 'No se pudieron cargar los choferes'));
        },
      });
  }

  onBranchChange(id: string): void {
    if (!id || id === this.branchScope.selectedId()) return;
    this.branchScope.setSelected(id);
    this.reload();
  }

  onStatusChange(value: string): void {
    const status = (value as DriverReturnStatus) || 'pending';
    this.status.set(status);
    // Los recibidos se revisan por día; los pendientes salen todos, aunque sean de días pasados.
    if (status === 'pending') this.setDates('', '');
    else if (!this.from() && !this.to()) this.setDates(isoDay(new Date()), isoDay(new Date()));
    this.reload();
  }

  onDate(which: 'from' | 'to', value: string): void {
    this[which].set(value);
    this.reload();
  }

  open(row: DriverReturn): void {
    this.dialog
      .open(DriverReturnDialogComponent, {
        panelClass: 'driver-return-panel',
        width: '980px',
        maxWidth: '100vw',
        maxHeight: '100dvh',
        autoFocus: false,
        data: { shippingId: row.id },
      })
      .afterClosed()
      .subscribe(() => this.reload(true));
  }

  report(): void {
    if (this.reporting()) return;
    this.reporting.set(true);
    this.api.reportPdf(this.params()).subscribe({
      next: (blob) => {
        this.reporting.set(false);
        openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), 'Choferes y folios', 'Choferes y folios.pdf');
      },
      error: (error) => {
        this.reporting.set(false);
        this.toast.notify({ message: resolveHttpErrorMessage(error, 'No se pudo generar el reporte'), type: 'error', duration: 6000 });
      },
    });
  }

  private setDates(from: string, to: string): void {
    this.from.set(from);
    this.to.set(to);
  }

  private params() {
    return {
      status: this.status(),
      billing_branch_id: this.branchScope.selectedId() || undefined,
      date_from: this.from() || undefined,
      date_to: this.to() || undefined,
    };
  }
}
