import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { Observable, Subscription } from 'rxjs';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { ToastService } from '../../../../core/services/toast.service';
import { EntryDetailDialogComponent } from '../../components/entry-detail-dialog/entry-detail-dialog.component';
import { ExpensesDialogComponent } from '../../components/expenses-dialog/expenses-dialog.component';
import { SatConnectionDialogComponent } from '../../components/sat-connection-dialog/sat-connection-dialog.component';
import { RECEIVED_STATES, RECEIVED_TYPES } from '../../config/labels.config';
import type { ReceivedInvoice, ReceivedPage } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, movePeriod, periodLabel } from '../../utils/ledger-format.util';
import { readBlobError } from '../../utils/read-blob-error.util';

type Filter = 'pending' | 'recorded' | 'purchase' | 'rest';

const FILTERS: Array<{ key: Filter; label: string; meta: string }> = [
  { key: 'pending', label: 'Por registrar', meta: 'Gastos sin póliza' },
  { key: 'recorded', label: 'Con póliza', meta: 'Ya en contabilidad' },
  { key: 'purchase', label: 'De Compras', meta: 'Se capturan en Compras' },
  { key: 'rest', label: 'Otras', meta: 'Pagos, notas y descartadas' },
];
const MAX_SELECTED = 60;

/** Facturas que los proveedores emitieron a la empresa. El sistema las trae del SAT; aquí se registran como gasto. */
@Component({
  selector: 'app-ledger-received',
  imports: [LucideAngularModule, NgTemplateOutlet, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './received.component.html',
  styleUrl: './received.component.scss',
})
export class ReceivedComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly context = inject(LedgerContextService);

  readonly icons = { ChevronLeft, ChevronRight };
  readonly states = RECEIVED_STATES;
  readonly types = RECEIVED_TYPES;
  readonly formatDay = formatDay;
  readonly result = signal<ReceivedPage | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly filter = signal<Filter | null>(null);
  readonly selected = signal<ReadonlySet<string>>(new Set());

  readonly label = computed(() => periodLabel(this.context.period()));
  readonly connection = computed(() => this.result()?.connection ?? null);
  readonly invoices = computed(() => this.result()?.invoices ?? []);
  readonly rows = computed(() => {
    const filter = this.filter();
    return filter ? this.invoices().filter((row) => groupOf(row) === filter) : this.invoices();
  });
  readonly selectable = computed(() =>
    this.context.canCreate ? this.rows().filter((row) => row.state === 'pending') : [],
  );
  readonly allSelected = computed(
    () => !!this.selectable().length && this.selected().size >= Math.min(this.selectable().length, MAX_SELECTED),
  );
  readonly stats = computed<StatStripItem[]>(() =>
    FILTERS.map(({ key, label, meta }) => {
      const rows = this.invoices().filter((row) => groupOf(row) === key);
      return {
        key,
        label,
        count: rows.length,
        amount:
          key === 'rest' ? undefined : formatMoney(rows.reduce((sum, row) => sum + (row.currency === 'MXN' ? row.total : 0), 0)),
        meta,
        tone: key === 'pending' && rows.length ? 'late' : undefined,
      };
    }),
  );
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.context.fiscalId();
      this.context.period();
      untracked(() => {
        this.result.set(null);
        this.load();
      });
    });
  }

  move(months: number): void {
    this.context.period.update((period) => movePeriod(period, months));
  }

  selectStat(key: string | null): void {
    this.filter.set(key === this.filter() ? null : (key as Filter | null));
    this.selected.set(new Set());
  }

  toggle(uuid: string): void {
    const next = new Set(this.selected());
    if (!next.delete(uuid)) {
      if (next.size >= MAX_SELECTED) {
        this.toast.warning(`Elige hasta ${MAX_SELECTED} facturas a la vez`);
        return;
      }
      next.add(uuid);
    }
    this.selected.set(next);
  }

  toggleAll(): void {
    this.selected.set(
      this.allSelected() ? new Set() : new Set(this.selectable().slice(0, MAX_SELECTED).map((row) => row.uuid)),
    );
  }

  amount(row: ReceivedInvoice): string {
    return row.currency === 'MXN' ? formatMoney(row.total) : `${formatMoney(row.total)} ${row.currency}`;
  }

  /** Con facturas elegidas las trae del SAT; sin ellas abre la carga a mano. */
  register(uuids: string[] = []): void {
    this.dialog
      .open(ExpensesDialogComponent, {
        width: '860px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { context: this.context, uuids },
      })
      .afterClosed()
      .subscribe((saved) => saved && this.load());
  }

  openEntry(row: ReceivedInvoice): void {
    this.dialog
      .open(EntryDetailDialogComponent, {
        width: '1080px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { id: row.entry_id, context: this.context, closed: false },
      })
      .afterClosed()
      .subscribe(() => this.load());
  }

  connect(): void {
    this.dialog
      .open(SatConnectionDialogComponent, {
        width: '500px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { context: this.context, connection: this.connection() },
      })
      .afterClosed()
      .subscribe((saved) => saved && this.load());
  }

  sync(): void {
    this.run(this.api.syncSat(this.context.fiscalId()), 'No se pudo buscar en el SAT', () => {
      this.toast.success('Ya se le pidieron al SAT. Tarda de minutos a horas; aquí aparecen solas');
      this.load();
    });
  }

  dismiss(row: ReceivedInvoice, dismissed: boolean): void {
    this.run(this.api.dismissReceived(this.context.fiscalId(), [row.uuid], dismissed), 'No se pudo guardar', () =>
      this.load(),
    );
  }

  download(row: ReceivedInvoice): void {
    this.run(this.api.receivedXml(this.context.fiscalId(), row.uuid), 'No se pudo descargar la factura');
  }

  private load(): void {
    this.request?.unsubscribe();
    this.selected.set(new Set());
    this.loading.set(true);
    this.request = this.api.received(this.context.fiscalId(), this.context.period()).subscribe({
      next: (result) => {
        this.result.set(result);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudieron cargar las facturas');
      },
    });
  }

  private run(request: Observable<unknown>, fallback: string, done?: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        done?.();
      },
      error: async (error) => {
        this.busy.set(false);
        this.context.showError(await readBlobError(error), fallback);
      },
    });
  }
}

const groupOf = (row: ReceivedInvoice): Filter =>
  row.state === 'pending' || row.state === 'recorded' || row.state === 'purchase' ? row.state : 'rest';
