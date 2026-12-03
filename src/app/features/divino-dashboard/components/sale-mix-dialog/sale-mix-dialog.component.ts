import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { CloseButtonComponent } from '../../../../core/components/close-button/close-button.component';
import { ContractSaleBadgeComponent } from '../../../contracts/components/contract-sale-badge/contract-sale-badge.component';
import {
  CONTRACT_SALE_KIND_NAMES,
  CONTRACT_SALE_KIND_ORDER,
  ContractSaleKind,
  resolveContractSaleKind,
} from '../../../contracts/utils/contract-sale-type';
import { SaleMixRow } from '../../models/divino-dashboard.model';

export interface SaleMixDialogData {
  periodLabel: string;
  rows: SaleMixRow[];
}

type SaleFilter = 'all' | ContractSaleKind;

interface SaleKindStat {
  kind: ContractSaleKind;
  name: string;
  count: number;
  totals: { currency: string; amount: number }[];
}

@Component({
  selector: 'app-divino-sale-mix-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, CloseButtonComponent, ContractSaleBadgeComponent],
  templateUrl: './sale-mix-dialog.component.html',
  styleUrl: './sale-mix-dialog.component.scss',
})
export class DivinoSaleMixDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<DivinoSaleMixDialogComponent>);
  private readonly router = inject(Router);
  readonly data = inject<SaleMixDialogData>(MAT_DIALOG_DATA);

  readonly filter = signal<SaleFilter>('all');
  readonly search = signal('');

  /** Pago de contado, Contado en parcialidades y Financiamiento, con conteo y monto. */
  readonly kindStats = computed<SaleKindStat[]>(() =>
    CONTRACT_SALE_KIND_ORDER.map((kind) => {
      const rows = this.data.rows.filter((row) => this.rowKind(row) === kind);
      return {
        kind,
        name: CONTRACT_SALE_KIND_NAMES[kind],
        count: rows.length,
        totals: this.sumByCurrency(rows),
      };
    }),
  );

  readonly visibleRows = computed(() => {
    const query = this.search().trim().toLowerCase();
    const kind = this.filter();
    return this.data.rows.filter((row) => {
      if (kind !== 'all' && this.rowKind(row) !== kind) return false;
      if (!query) return true;
      return [row.contract_number, row.customer_name, row.property_code]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  });

  setFilter(filter: SaleFilter): void {
    this.filter.set(filter);
  }

  toggleFilter(kind: ContractSaleKind): void {
    this.filter.set(this.filter() === kind ? 'all' : kind);
  }

  private rowKind(row: SaleMixRow): ContractSaleKind {
    return row.sale_kind ?? resolveContractSaleKind(row);
  }

  close(): void {
    this.dialogRef.close();
  }

  openContract(row: SaleMixRow): void {
    this.dialogRef.close();
    void this.router.navigate(['/contracts/detail', row.contract_id]);
  }

  formatDate(value: string): string {
    const day = String(value ?? '').slice(0, 10);
    const [year, month, date] = day.split('-');
    if (!year || !month || !date) return day || '—';
    return `${date}/${month}/${year}`;
  }

  formatMoney(amount: number, currency: string): string {
    const code = currency === 'MXN' ? 'MXN' : 'USD';
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount ?? 0);
  }

  private sumByCurrency(rows: SaleMixRow[]): { currency: string; amount: number }[] {
    const totals = new Map<string, number>();
    for (const row of rows) {
      const currency = row.currency || 'USD';
      totals.set(currency, (totals.get(currency) ?? 0) + Number(row.total_price || 0));
    }
    return [...totals.entries()].map(([currency, amount]) => ({ currency, amount }));
  }
}
