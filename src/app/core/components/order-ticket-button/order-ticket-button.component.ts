import { Component, inject, input } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { PosReceiptPreviewDialogComponent } from '../../../features/pos/components/pos-receipt-preview-dialog/pos-receipt-preview-dialog.component';

/**
 * Ojito junto al folio de una orden de venta: abre la vista previa del ticket.
 * No abre la orden (detiene el clic de la fila).
 */
@Component({
  selector: 'app-order-ticket-button',
  standalone: true,
  imports: [MatTooltipModule],
  template: `
    <button
      type="button"
      class="otb"
      matTooltip="Ver el ticket"
      matTooltipPosition="above"
      aria-label="Ver el ticket"
      (click)="open($event)">
      <i class="fi fi-rr-eye" aria-hidden="true"></i>
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
      vertical-align: middle;
    }
    .otb {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      background: #fff;
      color: #4338ca;
      cursor: pointer;
    }
    .otb i {
      font-size: 0.72rem;
      line-height: 1;
    }
    .otb:hover {
      border-color: #c7d2fe;
      background: #eef2ff;
    }
    @media (max-width: 1279.98px) {
      .otb {
        width: 30px;
        height: 30px;
      }
    }
  `,
})
export class OrderTicketButtonComponent {
  readonly orderId = input.required<string | null | undefined>();
  readonly folio = input<string | null | undefined>(null);

  private readonly dialog = inject(MatDialog);

  open(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    const id = this.orderId();
    if (!id) return;
    this.dialog.open(PosReceiptPreviewDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      panelClass: 'pos-dialog-panel',
      autoFocus: false,
      data: { salesOrderId: id, useSalesOrderTicketApi: true, title: `Ticket ${this.folio() || ''}`.trim() },
    });
  }
}
