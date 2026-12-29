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
import { SatEntriesDialogComponent } from '../../components/sat-entries-dialog/sat-entries-dialog.component';
import { TaxProfileDialogComponent } from '../../components/tax-profile-dialog/tax-profile-dialog.component';
import { VENDOR_OPERATIONS, FILINGS } from '../../config/labels.config';
import type { ClosingCheck, ClosingSummary, Obligation, SatFileKind } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay, formatMoney, monthName, movePeriod, periodLabel } from '../../utils/ledger-format.util';
import { readBlobError } from '../../utils/read-blob-error.util';

const HOWTO_KEY = 'general-ledger:closing-howto';

interface CheckView {
  key: string;
  ok: boolean;
  text: string;
  /** Qué significa y qué hacer. Solo si falta. */
  help: string;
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
  readonly operations = VENDOR_OPERATIONS;
  readonly formatDay = formatDay;
  readonly formatMoney = formatMoney;
  readonly monthName = monthName;
  readonly summary = signal<ClosingSummary | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly howto = signal(localStorage.getItem(HOWTO_KEY) !== 'hidden');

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
        label: 'Impuesto sobre la renta',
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

  toggleHowto(): void {
    this.howto.update((open) => !open);
    localStorage.setItem(HOWTO_KEY, this.howto() ? 'open' : 'hidden');
  }

  downloadEntries(): void {
    this.dialog.open(SatEntriesDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      autoFocus: false,
      data: { context: this.context },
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

function checkView(check: ClosingCheck): CheckView {
  const count = check.count ?? 0;
  const amount = check.amount ?? 0;
  const many = (one: string, other: string) => `${count} ${count === 1 ? one : other}`;
  const text: Record<ClosingCheck['key'], { good: string; bad: string; help: string; link?: string }> = {
    received: {
      good: 'Las facturas de proveedores están registradas',
      bad: many('factura del SAT sin registrar', 'facturas del SAT sin registrar'),
      help: 'Un proveedor te facturó y ese gasto todavía no tiene póliza. Regístralo o descártalo.',
      link: 'facturas-recibidas',
    },
    pending: {
      good: 'Todo tiene su póliza',
      bad: many('documento sin póliza', 'documentos sin póliza'),
      help: 'Son ventas, cobros, compras o pagos del mes que aún no pasan a contabilidad. En Pólizas usa «Generar pólizas».',
      link: 'polizas',
    },
    issues: {
      good: 'Ningún documento con problemas',
      bad: many('documento necesita atención', 'documentos necesitan atención'),
      help: 'Les falta un dato, como el costo de un producto. Mientras no se corrija, no se puede hacer su póliza.',
      link: 'polizas',
    },
    drafts: {
      good: 'Sin borradores pendientes',
      bad: many('borrador por contabilizar', 'borradores por contabilizar'),
      help: 'Un borrador es una póliza lista que nadie ha revisado. Ábrela y, si está bien, usa «Contabilizar» para dejarla firme.',
      link: 'polizas',
    },
    balanced: {
      good: 'La balanza cuadra',
      bad: `Hay ${formatMoney(Math.abs(amount))} por revisar en la balanza`,
      help: 'Cargos y abonos deben sumar lo mismo. Busca la cuenta o la póliza con la diferencia.',
      link: 'balanza',
    },
    sat_codes: {
      good: 'Las cuentas tienen su código del SAT',
      bad: many('cuenta sin código válido', 'cuentas sin código válido'),
      help: 'El SAT pide que cada cuenta lleve un código de su lista. Sin él rechaza el catálogo y la balanza.',
      link: 'cuentas',
    },
    diot: {
      good: 'Los proveedores tienen su RFC',
      bad: many('pago a un proveedor sin RFC válido', 'pagos a proveedores sin RFC válido'),
      help: 'Sin su RFC, el pago no entra en la Declaración Informativa de Operaciones con Terceros. Captúralo en el proveedor.',
    },
    vat_vendor: {
      good: 'El IVA pagado tiene sus facturas',
      bad:
        amount >= 0
          ? `${formatMoney(amount)} de IVA pagado sin factura`
          : `${formatMoney(-amount)} de IVA con factura que falta en la cuenta de IVA pagado`,
      help:
        amount >= 0
          ? 'Estas pólizas se escribieron a mano, sin la factura del proveedor. Sin ella no puedes restar ese IVA ni sale en la declaración de proveedores. Registra el gasto desde su factura y quita la póliza escrita a mano.'
          : 'Una póliza se modificó o le falta el IVA. Revisa los movimientos de la cuenta.',
      link: amount >= 0 ? 'polizas' : 'iva',
    },
    closed: {
      good: 'Mes cerrado',
      bad: 'El mes sigue abierto',
      help: 'Al cerrarlo ya nadie cambia sus pólizas. Es el último paso, después de declarar.',
    },
  };
  const { good, bad, help, link } = text[check.key];
  return {
    key: check.key,
    ok: check.ok,
    text: check.ok ? good : bad,
    help: check.ok ? '' : help,
    details: check.ok ? [] : (check.details ?? []),
    link,
  };
}
