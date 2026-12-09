import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { AuthService } from '../../../../core/services/auth.service';
import {
  PurchaseOrderReception,
  PurchaseOrderWasteRow,
  RECEIPT_WASTE_REASONS,
} from '../../models/receipt.model';
import { ReceiptService } from '../../services/receipt.service';

const RESOLUTION_LABELS: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Pendiente', tone: 'late' },
  replaced: { label: 'Repuesto por proveedor', tone: 'good' },
  credit_note: { label: 'Nota de crédito', tone: 'good' },
  absorbed: { label: 'Absorbido', tone: 'muted' },
};

/**
 * Pestaña Recepciones de la OC: cada recepción (completa o parcial),
 * el faltante con su motivo y la merma por línea, más las mermas ligadas.
 */
@Component({
  selector: 'app-purchase-order-receptions-tab',
  standalone: true,
  imports: [DatePipe, RouterModule, RemoveTrailingZerosPipe],
  templateUrl: './purchase-order-receptions-tab.component.html',
  styleUrl: './purchase-order-receptions-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseOrderReceptionsTabComponent {
  private readonly receiptService = inject(ReceiptService);
  private readonly authService = inject(AuthService);

  readonly orderId = input<string>('');

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly receptions = signal<PurchaseOrderReception[]>([]);
  readonly waste = signal<PurchaseOrderWasteRow[]>([]);
  readonly canOpenWaste = this.authService.hasEntityAccess('waste');

  readonly totals = computed(() => {
    const list = this.receptions();
    const last = list[0];
    return {
      count: list.length,
      partial: list.filter((row) => row.reception_type === 'partial').length,
      received: list.reduce((sum, row) => sum + Number(row.total_received || 0), 0),
      rejected: list.reduce((sum, row) => sum + Number(row.total_rejected || 0), 0),
      // El faltante vigente es el de la última recepción
      shortage: last ? Number(last.total_shortage || 0) : 0,
      wasteCost: this.waste().reduce((sum, row) => sum + Number(row.total_cost || 0), 0),
      pending: this.waste().filter((row) => row.resolution_status === 'pending').length,
    };
  });

  constructor() {
    effect(() => {
      const id = this.orderId();
      if (id) this.load(id);
    });
  }

  reasonLabel(code: string | null): string {
    if (!code) return '—';
    return RECEIPT_WASTE_REASONS.find((reason) => reason.value === code)?.label ?? code;
  }

  resolution(code: string | null): { label: string; tone: string } {
    if (!code) return { label: '—', tone: 'muted' };
    return RESOLUTION_LABELS[code] ?? { label: code, tone: 'muted' };
  }

  money(value: number | null): string {
    if (value == null) return '—';
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
  }

  reload(): void {
    const id = this.orderId();
    if (id) this.load(id);
  }

  private load(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.receiptService.getReceptions(id).subscribe({
      next: (response) => {
        this.receptions.set(response?.receptions ?? []);
        this.waste.set(response?.waste ?? []);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(resolveHttpErrorMessage(err, 'No se pudieron cargar las recepciones'));
      },
    });
  }
}
