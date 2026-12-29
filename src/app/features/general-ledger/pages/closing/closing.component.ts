import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { Check, ChevronLeft, ChevronRight, LucideAngularModule, TriangleAlert } from 'lucide-angular';
import { Observable, Subscription } from 'rxjs';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { ToastService } from '../../../../core/services/toast.service';
import { EntryDetailDialogComponent } from '../../components/entry-detail-dialog/entry-detail-dialog.component';
import { FilingDialogComponent } from '../../components/filing-dialog/filing-dialog.component';
import { TaxProfileDialogComponent } from '../../components/tax-profile-dialog/tax-profile-dialog.component';
import { DIOT_OPERATIONS, FILINGS } from '../../config/labels.config';
import type { ClosingCheck, ClosingSummary, Obligation, SatFileKind } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, monthName, movePeriod, periodLabel } from '../../utils/ledger-format.util';

interface CheckView {
  key: string;
  ok: boolean;
  text: string;
  details: string[];
  /** Pestaña donde se corrige. */
  link?: string;
}

/** Cierre del mes: qué falta, cuánto se debe declarar y los archivos para el SAT. */
@Component({
  selector: 'app-ledger-closing',
  imports: [LucideAngularModule, RouterLink, SpinnerComponent, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './closing.component.html',
  styleUrl: './closing.component.scss',
})
export class ClosingComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly context = inject(LedgerContextService);

  readonly icons = { Check, ChevronLeft, ChevronRight, TriangleAlert };
  readonly filings = FILINGS;
  readonly operations = DIOT_OPERATIONS;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly monthName = monthName;
  readonly summary = signal<ClosingSummary | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);

  readonly label = computed(() => periodLabel(this.context.period()));
  readonly year = computed(() => this.context.period().slice(0, 4));
  readonly checks = computed(() => (this.summary()?.checks ?? []).map(checkView));
  readonly missing = computed(() => this.checks().filter((check) => !check.ok).length);
  readonly stats = computed<StatStripItem[]>(() => {
    const data = this.summary();
    const vat = data?.taxes.vat;
    const incomeTax = data?.taxes.income_tax;
    const next = data?.obligations.find((item) => !item.filing);
    const favor = !!vat && !vat.payable && vat.credit_left > 0;
    return [
      {
        key: 'vat',
        label: favor ? 'IVA a favor' : 'IVA por pagar',
        amount: formatMoney(favor ? vat.credit_left : (vat?.payable ?? 0)),
        meta: 'Estimado',
        tone: favor ? 'good' : undefined,
        clickable: false,
      },
      {
        key: 'income_tax',
        label: 'ISR del mes',
        amount: incomeTax ? formatMoney(incomeTax.payable) : '—',
        meta: incomeTax ? 'Estimado' : data?.taxes.income_tax_supported ? 'Falta el coeficiente' : 'Lo calcula tu contador',
        clickable: false,
      },
      {
        key: 'withholdings',
        label: 'Retenciones',
        amount: formatMoney((data?.taxes.withholdings ?? []).reduce((sum, row) => sum + row.amount, 0)),
        meta: 'De sueldos, renta y honorarios',
        clickable: false,
      },
      {
        key: 'next',
        label: 'Siguiente fecha',
        amount: next ? formatDay(next.due_on) : '—',
        meta: next ? FILINGS[next.kind].label : 'Todo presentado',
        tone: next && isLate(next) ? 'late' : next ? undefined : 'good',
        clickable: false,
      },
    ];
  });
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.context.fiscalId();
      this.context.period();
      untracked(() => {
        this.summary.set(null);
        this.load();
      });
    });
  }

  move(months: number): void {
    this.context.period.update((period) => movePeriod(period, months));
  }

  isLate(obligation: Obligation): boolean {
    return isLate(obligation);
  }

  editProfile(): void {
    const data = this.summary();
    if (!data) return;
    this.dialog
      .open(TaxProfileDialogComponent, {
        width: '520px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { context: this.context, year: Number(this.year()), taxes: data.taxes },
      })
      .afterClosed()
      .subscribe((saved) => saved && this.load());
  }

  file(obligation: Obligation): void {
    const data = this.summary();
    if (!data) return;
    this.dialog
      .open(FilingDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data: {
          context: this.context,
          obligation,
          suggested: obligation.kind === 'monthly_taxes' ? data.taxes.total : null,
        },
      })
      .afterClosed()
      .subscribe((saved) => saved && this.load());
  }

  download(kind: SatFileKind): void {
    this.run(this.api.satFile(this.context.fiscalId(), this.context.period(), kind), 'No se pudo generar el archivo');
  }

  createVatEntry(): void {
    this.run(
      this.api.createVatEntry(this.context.fiscalId(), this.context.period()),
      'No se pudo crear la póliza de IVA',
      ({ id }) => {
        this.context.loadAccounts();
        this.dialog
          .open(EntryDetailDialogComponent, {
            width: '1080px',
            maxWidth: '95vw',
            autoFocus: false,
            data: { id, context: this.context, closed: false },
          })
          .afterClosed()
          .subscribe(() => this.load());
      },
    );
  }

  closeMonth(): void {
    this.dialog
      .open(AlertDialogComponent, {
        width: '420px',
        maxWidth: '92vw',
        data: {
          type: 'warning',
          title: `Cerrar ${this.label()}`,
          message: 'Ya no se podrán generar, editar ni cancelar pólizas de este mes.',
          text_accept: 'Cerrar mes',
          text_cancel: 'Volver',
        },
      })
      .afterClosed()
      .subscribe((accepted) => {
        if (!accepted) return;
        this.run(
          this.api.setClosed(this.context.fiscalId(), this.context.period(), true),
          'No se pudo cerrar el mes',
          () => {
            this.toast.success('Mes cerrado');
            this.load();
          },
        );
      });
  }

  private load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = this.api.closing(this.context.fiscalId(), this.context.period()).subscribe({
      next: (summary) => {
        this.summary.set(summary);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.context.showError(error, 'No se pudo revisar el mes');
      },
    });
  }

  private run<T>(request: Observable<T>, fallback: string, done?: (result: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (result) => {
        this.busy.set(false);
        done?.(result);
      },
      error: async (error) => {
        this.busy.set(false);
        this.context.showError(await readBlobError(error), fallback);
      },
    });
  }
}

const isLate = (obligation: Obligation): boolean =>
  !obligation.filing && obligation.due_on < formatDate(new Date(), 'yyyy-MM-dd', 'en-US');

/** Al descargar un archivo, el mensaje de error llega como Blob: se lee para mostrarlo. */
async function readBlobError(error: any): Promise<unknown> {
  if (!(error?.error instanceof Blob)) return error;
  try {
    return { status: error.status, error: JSON.parse(await error.error.text()) };
  } catch {
    return error;
  }
}

function checkView(check: ClosingCheck): CheckView {
  const count = check.count ?? 0;
  const many = (one: string, other: string) => `${count} ${count === 1 ? one : other}`;
  const text: Record<ClosingCheck['key'], [string, string, string?]> = {
    pending: ['Todo tiene su póliza', many('documento sin póliza', 'documentos sin póliza'), 'polizas'],
    issues: ['Ningún documento con problemas', many('documento necesita atención', 'documentos necesitan atención'), 'polizas'],
    drafts: ['Sin borradores pendientes', many('borrador por contabilizar', 'borradores por contabilizar'), 'polizas'],
    balanced: ['La balanza cuadra', `Hay ${formatMoney(Math.abs(check.amount ?? 0))} por revisar en la balanza`, 'balanza'],
    sat_codes: ['Las cuentas tienen su código del SAT', many('cuenta sin código válido', 'cuentas sin código válido'), 'cuentas'],
    diot: ['Los proveedores tienen su RFC', many('pago no entra a la DIOT', 'pagos no entran a la DIOT')],
    vat_vendor: [
      'El IVA pagado coincide con la DIOT',
      `${formatMoney(Math.abs(check.amount ?? 0))} de IVA pagado sin factura ligada: no saldrá en la DIOT`,
      'iva',
    ],
    closed: ['Mes cerrado', 'El mes sigue abierto'],
  };
  const [good, bad, link] = text[check.key];
  return { key: check.key, ok: check.ok, text: check.ok ? good : bad, details: check.ok ? [] : (check.details ?? []), link };
}
