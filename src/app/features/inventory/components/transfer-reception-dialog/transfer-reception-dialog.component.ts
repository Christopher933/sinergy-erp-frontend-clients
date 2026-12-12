import { Component, Inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ConfirmDialogComponent } from '../../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';
import { ShippingService } from '../../../logistics/services/shipping.service';
import { LucideAngularModule, X } from 'lucide-angular';
import { InventoryTransfer, TransferLine } from '../../models/inventory-transfer.model';
import { InventoryTransferService } from '../../services/inventory-transfer.service';
import { ToastService } from '../../../../core/services/toast.service';

export interface TransferReceptionDialogData {
  transfer: InventoryTransfer;
}

interface ReceptionRow {
  line: TransferLine;
  quantityReceived: number;
}

@Component({
  selector: 'app-transfer-reception-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './transfer-reception-dialog.component.html',
  styleUrl: './transfer-reception-dialog.component.scss',
})
export class TransferReceptionDialogComponent {
  readonly X = X;
  /** Filas de conteo como signal (la app no usa zone.js). */
  readonly rows = signal<ReceptionRow[]>([]);
  readonly notes = signal('');
  readonly saving = signal(false);
  readonly allMatch = computed(() => {
    const rows = this.rows();
    return rows.length > 0 && rows.every((row) => this.matches(row));
  });

  constructor(
    private transferService: InventoryTransferService,
    private toast: ToastService,
    private dialog: MatDialog,
    private shippingService: ShippingService,
    private dialogRef: MatDialogRef<TransferReceptionDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: TransferReceptionDialogData,
  ) {
    // Formato de modales de Transferencias (header 56px, footer fijo, pantalla completa en celular).
    this.dialogRef.addPanelClass('trf-modal-panel');
    this.rows.set(
      (data.transfer.lines ?? []).map((line) => ({
        line,
        quantityReceived: this.asNumber(line.quantity),
      })),
    );
  }

  lineId(line: TransferLine, index: number): string {
    return line.id || '';
  }

  shipped(row: ReceptionRow): number {
    return this.asNumber(row.line.quantity);
  }

  matches(row: ReceptionRow): boolean {
    return Math.abs(this.shipped(row) - Number(row.quantityReceived || 0)) < 0.0005;
  }

  setQuantity(index: number, value: number | string | null): void {
    this.rows.update((rows) =>
      rows.map((row, i) => (i === index ? { ...row, quantityReceived: value as number } : row)),
    );
  }

  close(): void {
    this.dialogRef.close(false);
  }

  save(): void {
    const rows = this.rows();
    if (rows.some((row) => !row.line.id)) {
      this.toast.error('Abre el detalle y vuelve a intentar: faltan las líneas');
      return;
    }
    this.saving.set(true);
    this.transferService
      .receiveTransfer(this.data.transfer.id, {
        notes: this.notes().trim() || undefined,
        lines: rows.map((row) => ({
          id: row.line.id as string,
          quantity_received: Number(row.quantityReceived),
        })),
      })
      .subscribe({
        next: (transfer) => {
          this.saving.set(false);
          const matched = transfer.status === 'received';
          this.toast.success(
            matched
              ? `${transfer.folio} recibida. Las cantidades cuadran.`
              : `${transfer.folio} recibida con diferencia.`,
          );
          this.dialogRef.close(true);
        },
        error: (err) => {
          this.saving.set(false);
          if (err?.code === 'TRIP_NOT_STARTED' && err?.shipping_id) {
            this.offerStartTrip(err.shipping_id, err.shipping_folio, err.message);
            return;
          }
          this.toast.error(err?.message || 'No se pudo recibir la transferencia');
        },
      });
  }

  /** El viaje sigue en «Creado»: ofrece iniciarlo aquí mismo y recibir de una vez. */
  private offerStartTrip(shippingId: string, folio: string | null | undefined, message: string): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        width: '440px',
        data: {
          title: 'El viaje no ha iniciado',
          message: `${message} ¿Iniciar el viaje${folio ? ' ' + folio : ''} ahora y recibir?`,
          confirmText: 'Iniciar viaje y recibir',
          cancelText: 'Volver',
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (!ok) return;
        this.saving.set(true);
        this.shippingService.updateStatus(shippingId, 'En Ruta').subscribe({
          next: () => {
            this.toast.success(`Viaje${folio ? ' ' + folio : ''} iniciado`);
            this.save();
          },
          error: (err) => {
            this.saving.set(false);
            const msg = err?.error?.message;
            this.toast.error((Array.isArray(msg) ? msg[0] : msg) || err?.message || 'No se pudo iniciar el viaje');
          },
        });
      });
  }

  private asNumber(value: string | number | null | undefined): number {
    const parsed = parseFloat(String(value ?? 0));
    return Number.isFinite(parsed) ? parsed : 0;
  }
}
