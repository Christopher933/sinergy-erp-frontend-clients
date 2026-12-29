import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ChevronLeft, ChevronRight, Lock, LockOpen, LucideAngularModule } from 'lucide-angular';
import { Observable, Subscription } from 'rxjs';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { ToastService } from '../../../../core/services/toast.service';
import { EntryDetailDialogComponent } from '../../components/entry-detail-dialog/entry-detail-dialog.component';
import { EntryEditorDialogComponent } from '../../components/entry-editor-dialog/entry-editor-dialog.component';
import { ExpensesDialogComponent } from '../../components/expenses-dialog/expenses-dialog.component';
import { GenerateEntriesDialogComponent } from '../../components/generate-entries-dialog/generate-entries-dialog.component';
import { ENTRY_STATUSES, ENTRY_TYPES, originOf } from '../../config/labels.config';
import type { EntriesPage, EntryStatus, EntryType, LedgerEntry, PendingSummary } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, movePeriod, periodLabel } from '../../utils/ledger-format.util';

const PAGE_SIZE = 50;

@Component({
  selector: 'app-ledger-entries',
  imports: [LucideAngularModule, SearchComponent, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './entries.component.html',
  styleUrl: './entries.component.scss',
})
export class EntriesComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly context = inject(LedgerContextService);

  readonly icons = { ChevronLeft, ChevronRight, Lock, LockOpen };
  readonly types = ENTRY_TYPES;
  readonly statuses = ENTRY_STATUSES;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;

  readonly type = signal<EntryType | ''>('');
  readonly status = signal<EntryStatus | ''>('');
  readonly search = signal('');
  readonly page = signal(1);
  readonly result = signal<EntriesPage | null>(null);
  readonly pending = signal<PendingSummary | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);

  readonly label = computed(() => periodLabel(this.context.period()));
  readonly closed = computed(() => !!this.result()?.period_closed);
  readonly drafts = computed(() => this.count((stat) => stat.status === 'draft'));
  readonly pendingDocuments = computed(
    () => this.pending()?.rules.reduce((total, rule) => total + rule.documents, 0) ?? 0,
  );
  readonly hasFilters = computed(() => !!(this.type() || this.status() || this.search()));
  readonly stats = computed<StatStripItem[]>(() => {
    const byType = (type: EntryType): StatStripItem => ({
      key: type,
      label: ENTRY_TYPES[type],
      count: this.count((stat) => stat.type === type && stat.status !== 'cancelled'),
      amount: formatMoney(
        (this.result()?.stats ?? [])
          .filter((stat) => stat.type === type && stat.status !== 'cancelled')
          .reduce((total, stat) => total + stat.amount, 0),
      ),
    });
    const pending = this.pending();
    const issues = pending?.issues.length ?? 0;
    return [
      byType('income'),
      byType('expense'),
      byType('journal'),
      {
        key: 'draft',
        label: 'Borradores',
        count: this.drafts(),
        meta: this.drafts() ? 'Por revisar y contabilizar' : 'Nada por revisar',
      },
      {
        key: 'pending',
        label: 'Sin póliza',
        count: pending ? this.pendingDocuments() : '…',
        meta: issues ? `${issues} ${issues === 1 ? 'necesita' : 'necesitan'} atención` : 'Documentos del mes',
        tone: this.pendingDocuments() || issues ? 'late' : 'good',
        hint: 'Ver los documentos que faltan',
      },
    ];
  });
  readonly activeStat = computed(() => this.type() || (this.status() === 'draft' ? 'draft' : ''));

  private request?: Subscription;
  private pendingRequest?: Subscription;

  constructor() {
    effect(() => {
      this.context.fiscalId();
      this.context.period();
      untracked(() => {
        this.result.set(null);
        this.page.set(1);
        this.reload();
      });
    });
  }

  reload(): void {
    this.load();
    this.loadPending();
  }

  move(months: number): void {
    this.context.period.update((period) => movePeriod(period, months));
  }

  filterType(value: string): void {
    this.type.set(value as EntryType | '');
    this.firstPage();
  }

  filterStatus(value: string): void {
    this.status.set(value as EntryStatus | '');
    this.firstPage();
  }

  filterSearch(value: string | null): void {
    this.search.set(value?.trim() ?? '');
    this.firstPage();
  }

  clearFilters(): void {
    this.type.set('');
    this.status.set('');
    this.search.set('');
    this.firstPage();
  }

  selectStat(key: string | null): void {
    if (key === 'pending') {
      this.openGenerate();
      return;
    }
    if (key === 'draft') {
      this.type.set('');
      this.filterStatus(this.status() === 'draft' ? '' : 'draft');
      return;
    }
    if (this.status() === 'draft') this.status.set('');
    this.filterType(this.type() === key ? '' : (key ?? ''));
  }

  goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  openGenerate(): void {
    const pending = this.pending();
    if (!pending) return;
    this.dialog
      .open(GenerateEntriesDialogComponent, {
        width: '680px',
        maxWidth: '95vw',
        autoFocus: false,
        data: {
          fiscalId: this.context.fiscalId(),
          period: this.context.period(),
          pending,
          drafts: this.drafts(),
          canGenerate: this.context.canCreate && !this.closed(),
        },
      })
      .afterClosed()
      .subscribe((generated) => {
        if (!generated) return;
        this.context.loadAccounts();
        this.reload();
      });
  }

  open(entry: LedgerEntry): void {
    this.dialog
      .open(EntryDetailDialogComponent, {
        width: '1080px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { id: entry.id, context: this.context, closed: this.closed() },
      })
      .afterClosed()
      .subscribe((changed) => changed && this.reload());
  }

  create(): void {
    this.dialog
      .open(EntryEditorDialogComponent, {
        width: '1080px',
        maxWidth: '95vw',
        autoFocus: false,
        disableClose: true,
        data: { context: this.context },
      })
      .afterClosed()
      .subscribe((saved) => saved && this.reload());
  }

  uploadExpenses(): void {
    this.dialog
      .open(ExpensesDialogComponent, {
        width: '1080px',
        maxWidth: '95vw',
        autoFocus: false,
        disableClose: true,
        data: { context: this.context },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.context.loadAccounts();
        this.reload();
      });
  }

  postAll(): void {
    const drafts = this.drafts();
    this.confirm(
      `Contabilizar ${drafts} ${drafts === 1 ? 'borrador' : 'borradores'} de ${this.label()}`,
      'Cada póliza recibe su número y ya no se puede editar; solo cancelar.',
      'Contabilizar',
      () =>
        this.run(this.api.postPeriod(this.context.fiscalId(), this.context.period()), 'No se pudo contabilizar', (result) =>
          this.toast.success(`${result.posted} pólizas contabilizadas`),
        ),
    );
  }

  toggleClosed(): void {
    const close = !this.closed();
    const pending = this.pendingDocuments();
    this.confirm(
      `${close ? 'Cerrar' : 'Reabrir'} ${this.label()}`,
      close
        ? pending
          ? `Quedan ${pending} documentos sin póliza. Al cerrar no se podrán agregar hasta reabrir el mes.`
          : 'Ya no se podrán generar, editar ni cancelar pólizas de este mes.'
        : 'Se podrán volver a cambiar las pólizas de este mes.',
      close ? 'Cerrar mes' : 'Reabrir mes',
      () =>
        this.run(
          this.api.setClosed(this.context.fiscalId(), this.context.period(), close),
          close ? 'No se pudo cerrar el mes' : 'No se pudo reabrir el mes',
          () => this.toast.success(close ? 'Mes cerrado' : 'Mes reabierto'),
        ),
    );
  }

  excel(): void {
    this.run(
      this.api.entriesExcel(this.context.fiscalId(), this.context.period()),
      'No se pudo descargar el Excel',
      () => undefined,
      false,
    );
  }

  typeLabel(entry: LedgerEntry): string {
    return `${ENTRY_TYPES[entry.type]}${entry.number ? ` ${entry.number}` : ''}`;
  }

  originLabel(entry: LedgerEntry): string {
    // Los gastos por XML no vienen de una regla, pero sí traen su factura.
    const origin = !entry.rule_key && entry.document_count ? 'Gasto con factura' : originOf(entry.rule_key);
    const documents = entry.document_count
      ? ` · ${entry.document_count} ${entry.document_count === 1 ? 'documento' : 'documentos'}`
      : '';
    const repeated = entry.repeat_monthly ? ' · se repite cada mes' : entry.repeated_from ? ' · copia del mes' : '';
    const edited = entry.is_edited && entry.rule_key && entry.document_count ? ' · editada' : '';
    return `${origin}${documents}${repeated}${edited}`;
  }

  private count(match: (stat: { type: EntryType; status: EntryStatus }) => boolean): number {
    return (this.result()?.stats ?? []).filter(match).reduce((total, stat) => total + stat.count, 0);
  }

  private firstPage(): void {
    this.page.set(1);
    this.load();
  }

  private load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api
      .entries(this.context.fiscalId(), {
        period: this.context.period(),
        type: this.type(),
        status: this.status(),
        search: this.search(),
        page: this.page(),
        limit: PAGE_SIZE,
      })
      .subscribe({
        next: (result) => {
          this.result.set(result);
          this.loading.set(false);
        },
        error: (error) => {
          this.loading.set(false);
          this.context.showError(error, 'No se pudieron cargar las pólizas');
        },
      });
  }

  private loadPending(): void {
    this.pendingRequest?.unsubscribe();
    this.pending.set(null);
    this.pendingRequest = this.api.pending(this.context.fiscalId(), this.context.period()).subscribe({
      next: (pending) => this.pending.set(pending),
      error: (error) => this.context.showError(error, 'No se pudo revisar qué falta por contabilizar'),
    });
  }

  private confirm(title: string, message: string, accept: string, action: () => void): void {
    this.dialog
      .open(AlertDialogComponent, {
        width: '420px',
        maxWidth: '92vw',
        data: { type: 'warning', title, message, text_accept: accept, text_cancel: 'Volver' },
      })
      .afterClosed()
      .subscribe((accepted) => accepted && action());
  }

  private run<T>(
    request: Observable<T>,
    fallback: string,
    done: (result: T) => void,
    reload = true,
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (result) => {
        this.busy.set(false);
        done(result);
        if (reload) this.reload();
      },
      error: (error) => {
        this.busy.set(false);
        this.context.showError(error, fallback);
      },
    });
  }
}
