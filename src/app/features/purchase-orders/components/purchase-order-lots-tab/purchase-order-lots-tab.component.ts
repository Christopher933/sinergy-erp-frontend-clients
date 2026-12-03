import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { canViewInventoryMargin } from '../../../inventory/utils/inventory-margin-access.util';
import { canViewPurchaseOrderRealCost } from '../../utils/purchase-order-real-cost-access.util';
import { CommonModule } from '@angular/common';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { inventoryMeasureLabel } from '../../../../core/utils/inventory-measure.util';
import { formatApiDateTime } from '../../../../core/utils/api-datetime.util';
import { formatUnitAmount } from '../../../../core/utils/unit-money.util';
import {
  PurchaseOrderBatchesSummary,
  PurchaseOrderLotNode,
  purchaseOrderLotHasChildren,
  purchaseOrderQtyNumber,
  purchaseOrderReceivedLots,
} from '../../models/purchase-order-lot.model';
import { PaymentCurrency } from '../../models/purchase-order.model';

export interface PurchaseOrderLotRow {
  lot: PurchaseOrderLotNode;
  depth: number;
  isMigration: boolean;
}

@Component({
  selector: 'app-purchase-order-lots-tab',
  standalone: true,
  imports: [CommonModule, RemoveTrailingZerosPipe],
  templateUrl: './purchase-order-lots-tab.component.html',
  styleUrl: './purchase-order-lots-tab.component.scss',
})
export class PurchaseOrderLotsTabComponent {
  private readonly authService = inject(AuthService);

  @Input() lots: PurchaseOrderLotNode[] = [];
  @Input() summary: PurchaseOrderBatchesSummary | null = null;
  @Input() currency: PaymentCurrency = 'MXN';
  @Output() openBatch = new EventEmitter<string>();

  /** Lotes con sus migraciones ocultas. Signal: la app no usa zone.js y un Set normal no repinta. */
  readonly collapsedIds = signal<ReadonlySet<string>>(new Set());

  get canViewCost(): boolean {
    return canViewInventoryMargin(this.authService);
  }

  receivedLots(): PurchaseOrderLotNode[] {
    return purchaseOrderReceivedLots(this.lots);
  }

  visibleRows(): PurchaseOrderLotRow[] {
    const rows: PurchaseOrderLotRow[] = [];
    const walk = (lot: PurchaseOrderLotNode, depth: number, isMigration: boolean) => {
      rows.push({ lot, depth, isMigration });
      if (this.isExpanded(lot)) {
        for (const child of lot.migrated_to ?? []) {
          walk(child, depth + 1, true);
        }
      }
    };
    for (const lot of this.receivedLots()) {
      walk(lot, 0, false);
    }
    return rows;
  }

  summaryUom(): string {
    return this.receivedLots()[0]?.uom_name?.trim()
      || this.receivedLots()[0]?.uom?.name?.trim()
      || '';
  }

  hasChildren(lot: PurchaseOrderLotNode): boolean {
    return purchaseOrderLotHasChildren(lot);
  }

  isExpanded(lot: PurchaseOrderLotNode): boolean {
    return this.hasChildren(lot) && !this.collapsedIds().has(this.lotKey(lot));
  }

  toggle(lot: PurchaseOrderLotNode, event?: Event): void {
    event?.stopPropagation();
    if (!this.hasChildren(lot)) {
      return;
    }
    const key = this.lotKey(lot);
    this.collapsedIds.update((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  lotKey(lot: PurchaseOrderLotNode): string {
    return lot.id || lot.batch_number;
  }

  productName(lot: PurchaseOrderLotNode): string {
    return lot.product_name?.trim() || lot.product?.name?.trim() || 'N/A';
  }

  productSku(lot: PurchaseOrderLotNode): string {
    return lot.product_sku?.trim() || lot.product?.sku?.trim() || '';
  }

  warehouseName(lot: PurchaseOrderLotNode): string {
    return lot.warehouse_name?.trim() || lot.warehouse?.name?.trim() || '—';
  }

  branchName(lot: PurchaseOrderLotNode): string {
    return lot.sucursal?.trim() || '—';
  }

  uomName(lot: PurchaseOrderLotNode): string {
    return lot.uom_name?.trim() || lot.uom?.name?.trim() || '';
  }

  hasMeasure(lot: PurchaseOrderLotNode): boolean {
    return inventoryMeasureLabel(lot, '') !== '';
  }

  measureLabel(lot: PurchaseOrderLotNode): string {
    return inventoryMeasureLabel(lot, '');
  }

  showConsumed(lot: PurchaseOrderLotNode): boolean {
    return purchaseOrderQtyNumber(lot.consumed_quantity) > 0;
  }

  hasMigrated(lot: PurchaseOrderLotNode): boolean {
    return purchaseOrderQtyNumber(lot.migrated_quantity) > 0;
  }

  movedQuantity(lot: PurchaseOrderLotNode): string | number {
    return lot.transfer?.quantity ?? lot.received_quantity ?? '0';
  }

  destinationBranch(lot: PurchaseOrderLotNode): string {
    return lot.transfer?.destination_sucursal?.trim() || lot.sucursal?.trim() || '—';
  }

  destinationWarehouse(lot: PurchaseOrderLotNode): string {
    return lot.transfer?.destination_warehouse_name?.trim()
      || lot.warehouse_name?.trim()
      || lot.warehouse?.name?.trim()
      || '—';
  }

  transferFolio(lot: PurchaseOrderLotNode): string {
    return lot.transfer?.transfer_folio?.trim() || '';
  }

  transferWhen(lot: PurchaseOrderLotNode): string {
    const who = lot.transfer?.transferred_by_name?.trim() || '';
    const when = this.formatDateTime(lot.transfer?.transferred_at);
    if (who && when !== '—') {
      return `${who} · ${when}`;
    }
    return who || when;
  }

  hasRealCostColumns(): boolean {
    return this.canViewCost
      && canViewPurchaseOrderRealCost(this.authService)
      && this.receivedLots().some((lot) => this.hasRealCost(lot));
  }

  footerLabelColspan(): number {
    if (!this.canViewCost) {
      return 3;
    }
    return this.hasRealCostColumns() ? 6 : 4;
  }

  hasRealCost(lot: PurchaseOrderLotNode): boolean {
    return lot.real_unit_cost_usd != null || lot.real_unit_cost_mxn != null;
  }

  formatOptionalUnitCost(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    return this.formatUnitCost(value);
  }

  formatUnitCost(value: number | string | null | undefined): string {
    return formatUnitAmount(value);
  }

  formatAmount(value: number | string | null | undefined): string {
    return new Intl.NumberFormat('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(purchaseOrderQtyNumber(value));
  }

  formatDateTime(value?: string | null): string {
    return formatApiDateTime(value);
  }

  onOpenBatch(lot: PurchaseOrderLotNode, event?: Event): void {
    event?.stopPropagation();
    if (lot.id) {
      this.openBatch.emit(lot.id);
    }
  }
}
