import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { DRIVER_RETURN_PERMISSIONS } from '../../config/permissions.config';
import { DOCUMENT_KIND_LABELS, DocumentCheck, DriverReturn, ReturnDocument, documentCounts } from '../../models/delivery-billing.model';
import { DeliveryBillingService } from '../../services/delivery-billing.service';

const OUTCOMES: Record<string, { label: string; tone: string }> = {
  delivered: { label: 'Entregada', tone: 'good' },
  partial: { label: 'Parcial', tone: 'warn' },
  not_delivered: { label: 'No entregada', tone: 'bad' },
};

/** Caja revisa documento por documento, cuenta el efectivo y cierra el retorno del chofer. */
@Component({
  selector: 'app-driver-return-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './driver-return-dialog.component.html',
  styleUrl: './driver-return-dialog.component.scss',
})
export class DriverReturnDialogComponent {
  private readonly data = inject<{ shippingId: string }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<DriverReturnDialogComponent>);
  private readonly dialog = inject(MatDialog);
  private readonly api = inject(DeliveryBillingService);
  private readonly toast = inject(ToastService);

  readonly kindLabels = DOCUMENT_KIND_LABELS;
  readonly outcomes = OUTCOMES;
  readonly canUpdate = inject(AuthService).hasPermission(DRIVER_RETURN_PERMISSIONS.update);

  readonly view = signal<DriverReturn | null>(null);
  readonly failed = signal('');
  readonly busy = signal(false);
  readonly notes = signal('');
  /** Lo que se está escribiendo, por documento. Si no hay nada escrito vale lo que debe entregar. */
  private readonly amounts = signal<Record<string, string>>({});
  private readonly reasons = signal<Record<string, string>>({});

  readonly summary = computed(() => documentCounts((this.view()?.documents ?? []).map((item) => item.kind)));
  readonly editable = computed(() => {
    const view = this.view();
    return !!view && this.canUpdate && !view.closed_at && !!view.started_at;
  });
  readonly difference = computed(() => {
    const view = this.view();
    return view ? Math.round((view.cash_received - view.cash_expected) * 100) / 100 : 0;
  });
  /** Total del efectivo de lo que ya llegó: solo compara al final, con todo revisado. */
  readonly allChecked = computed(() => {
    const view = this.view();
    return !!view && view.received === view.documents.length;
  });

  constructor() {
    this.run(this.api.driverReturn(this.data.shippingId), 'No se pudo abrir el retorno', () => undefined, (message) => this.failed.set(message));
  }

  start(): void {
    this.run(this.api.start(this.data.shippingId), 'No se pudo iniciar la recepción');
  }

  amountOf(document: ReturnDocument): string {
    return this.amounts()[document.id!] ?? String(document.amount_received ?? document.expected);
  }

  reasonOf(document: ReturnDocument): string {
    return this.reasons()[document.id!] ?? document.notes ?? '';
  }

  setAmount(document: ReturnDocument, value: string): void {
    this.amounts.update((amounts) => ({ ...amounts, [document.id!]: value }));
  }

  setReason(document: ReturnDocument, value: string): void {
    this.reasons.update((reasons) => ({ ...reasons, [document.id!]: value }));
  }

  /** Falta o sobra dinero en este documento: se pide el porqué. */
  differs(document: ReturnDocument): number {
    if (!document.collects_cash) return 0;
    const amount = Number(this.amountOf(document));
    return Number.isFinite(amount) ? Math.round((amount - document.expected) * 100) / 100 : 0;
  }

  check(document: ReturnDocument, status: DocumentCheck): void {
    if (!document.id || this.busy()) return;
    const cash = status === 'received' && document.collects_cash;
    const amount = Number(this.amountOf(document));
    if (cash && (this.amountOf(document).trim() === '' || !Number.isFinite(amount) || amount < 0)) {
      return this.notify('Escribe cuánto efectivo entregó.', 'error');
    }
    this.run(
      this.api.check(this.data.shippingId, document.id, {
        status,
        amount_received: cash ? Math.round(amount * 100) / 100 : undefined,
        notes: status === 'pending' ? undefined : this.reasonOf(document).trim() || undefined,
      }),
      'No se pudo guardar',
    );
  }

  close(): void {
    this.run(this.api.close(this.data.shippingId, this.notes().trim()), 'No se pudo cerrar', (view) => {
      if (view.warnings?.length) this.notify(view.warnings.join(' '), 'error');
      else this.notify(view.returned_at ? 'Retorno cerrado. La unidad ya está libre.' : 'Caja cerrada. Falta que Almacén revise la mercancía.', 'success');
      this.receipt();
    });
  }

  receipt(): void {
    const view = this.view();
    if (!view) return;
    this.api.receiptPdf(view.id).subscribe({
      next: (blob) => openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), `Retorno ${view.folio ?? ''}`, `Retorno ${view.folio ?? ''}.pdf`),
      error: (error) => this.notify(resolveHttpErrorMessage(error, 'No se pudo abrir el recibo'), 'error'),
    });
  }

  dismiss(): void {
    this.ref.close();
  }

  private run(
    request: Observable<DriverReturn>,
    fallback: string,
    done: (view: DriverReturn) => void = () => undefined,
    failed?: (message: string) => void,
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (view) => {
        this.busy.set(false);
        this.view.set(view);
        done(view);
      },
      error: (error) => {
        this.busy.set(false);
        const message = resolveHttpErrorMessage(error, fallback);
        if (failed) failed(message);
        else this.notify(message, 'error');
      },
    });
  }

  private notify(message: string, type: 'success' | 'error'): void {
    this.toast.notify({ message, type, duration: type === 'error' ? 6000 : 4000 });
  }
}
