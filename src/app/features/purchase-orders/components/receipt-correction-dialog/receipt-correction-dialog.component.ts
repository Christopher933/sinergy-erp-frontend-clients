import { Component, Inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { LineItem } from '../../models/line-item.model';
import { PurchaseOrderService } from '../../services/purchase-order.service';

interface ReceiptCorrectionRow {
  id: string;
  name: string;
  quantity: number;
  unitTotal: number;
}

export interface ReceiptCorrectionDialogData {
  orderId: string;
  lines: LineItem[];
}

@Component({
  selector: 'app-receipt-correction-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, LucideAngularModule],
  templateUrl: './receipt-correction-dialog.component.html',
  styleUrl: './receipt-correction-dialog.component.scss',
})
export class ReceiptCorrectionDialogComponent {
  readonly X = X;
  saving = signal(false);
  error = signal('');
  /** Líneas editables como signal (la app no usa zone.js). */
  readonly rows = signal<ReceiptCorrectionRow[]>([]);
  private readonly orderId: string;

  constructor(
    @Inject(MAT_DIALOG_DATA) data: ReceiptCorrectionDialogData,
    public dialogRef: MatDialogRef<ReceiptCorrectionDialogComponent, boolean>,
    private purchaseOrderService: PurchaseOrderService,
  ) {
    // Formato de modal de OC (header 56px, footer fijo, pantalla completa en celular).
    this.dialogRef.addPanelClass('pom-modal-panel');
    this.orderId = data.orderId;
    this.rows.set((data.lines ?? [])
      .filter((line) => Number(line.received_original_quantity ?? 0) > 0)
      .map((line) => ({
        id: line.id,
        name: line.product?.name || line.received_product?.name || 'Producto',
        quantity: Number(line.received_original_quantity ?? 0),
        unitTotal: Number(line.received_original_unit_total ?? 0),
      })));
  }

  updateRow(index: number, field: 'quantity' | 'unitTotal', value: number | string | null): void {
    this.rows.update((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [field]: value as number } : row)),
    );
  }

  save(): void {
    this.saving.set(true);
    this.error.set('');
    this.purchaseOrderService.correctReceipt(
      this.orderId,
      this.rows().map((row) => ({
        line_item_id: row.id,
        quantity: Number(row.quantity),
        unit_total: Number(row.unitTotal),
      })),
    ).subscribe({
      next: () => {
        this.saving.set(false);
        this.dialogRef.close(true);
      },
      error: (error) => {
        this.saving.set(false);
        this.error.set(error?.message || 'No se pudo corregir el recibo');
      },
    });
  }
}
