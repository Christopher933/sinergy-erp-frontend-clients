import { Component, Inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { InventoryService } from '../../services/inventory.service';
import {
  InventoryBatchExportFilters,
  InventoryExportType,
  InventorySummaryExportFilters,
} from '../../models/inventory-item.model';

export interface InventoryExportDialogData {
  defaultType: InventoryExportType;
  search?: string;
  fiscal_configuration_id?: string;
  billing_branch_id?: string;
  warehouse_id?: string;
  only_available?: boolean;
}

export interface InventoryExportDialogResult {
  downloaded: true;
}

@Component({
  selector: 'app-inventory-export-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, LucideAngularModule],
  templateUrl: './inventory-export-dialog.component.html',
  styleUrl: './inventory-export-dialog.component.scss',
})
export class InventoryExportDialogComponent {
  readonly X = X;
  exportType = signal<InventoryExportType>('batches');
  exporting = signal(false);
  errorMessage = signal('');

  canDownload = computed(() => !this.exporting());

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: InventoryExportDialogData,
    private dialogRef: MatDialogRef<InventoryExportDialogComponent, InventoryExportDialogResult | undefined>,
    private inventoryService: InventoryService
  ) {
    // Formato de modales de Inventario (header 56px, footer fijo, pantalla completa en celular).
    this.dialogRef.addPanelClass('trf-modal-panel');
    this.exportType.set(data.defaultType ?? 'batches');
  }

  setExportType(type: InventoryExportType): void {
    this.exportType.set(type);
    this.errorMessage.set('');
  }

  cancel(): void {
    if (this.exporting()) {
      return;
    }
    this.dialogRef.close();
  }

  download(): void {
    if (!this.canDownload()) {
      return;
    }

    this.exporting.set(true);
    this.errorMessage.set('');

    const type = this.exportType();
    const { search, fiscal_configuration_id, billing_branch_id, warehouse_id, only_available } = this.data;

    if (type === 'batches') {
      const filters: InventoryBatchExportFilters = {};
      if (search) {
        filters.search = search;
      }
      if (fiscal_configuration_id) {
        filters.fiscal_configuration_id = fiscal_configuration_id;
      }
      if (billing_branch_id) {
        filters.billing_branch_id = billing_branch_id;
      }
      if (warehouse_id) {
        filters.warehouse_id = warehouse_id;
      }

      this.inventoryService.exportInventoryExcel('batches', filters).subscribe({
        next: ({ blob, filename }) => {
          triggerBrowserDownload(blob, filename);
          this.exporting.set(false);
          this.dialogRef.close({ downloaded: true });
        },
        error: (err: Error) => {
          this.exporting.set(false);
          this.errorMessage.set(err.message || 'No se pudo generar el reporte');
        },
      });
    } else {
      const filters: InventorySummaryExportFilters = {};
      if (search) {
        filters.search = search;
      }
      if (fiscal_configuration_id) {
        filters.fiscal_configuration_id = fiscal_configuration_id;
      }
      if (billing_branch_id) {
        filters.billing_branch_id = billing_branch_id;
      }
      if (warehouse_id) {
        filters.warehouse_id = warehouse_id;
      }
      filters.only_available = only_available ?? true;

      this.inventoryService.exportInventoryExcel('summary', filters).subscribe({
        next: ({ blob, filename }) => {
          triggerBrowserDownload(blob, filename);
          this.exporting.set(false);
          this.dialogRef.close({ downloaded: true });
        },
        error: (err: Error) => {
          this.exporting.set(false);
          this.errorMessage.set(err.message || 'No se pudo generar el reporte');
        },
      });
    }
  }
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
