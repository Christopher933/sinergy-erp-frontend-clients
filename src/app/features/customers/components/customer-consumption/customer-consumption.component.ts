import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { CustomerConsumptionService } from '../../services/customer-consumption.service';
import {
  CONSUMPTION_PERIODS,
  ConsumptionDueStatus,
  ConsumptionPeriod,
  CustomerConsumption,
  CustomerConsumptionItem,
} from '../../models/customer-consumption.model';

/** Orden de prioridad: primero lo atrasado, luego lo próximo. */
const DUE_ORDER: Record<ConsumptionDueStatus | 'none', number> = {
  overdue: 0,
  soon: 1,
  scheduled: 2,
  none: 3,
};

/**
 * Consumo estimado por producto en la ficha del cliente
 * (promedio semanal/mensual, frecuencia y siguiente pedido).
 */
@Component({
  selector: 'app-customer-consumption',
  standalone: true,
  imports: [DatePipe, SpinnerComponent],
  templateUrl: './customer-consumption.component.html',
  styleUrl: './customer-consumption.component.scss',
})
export class CustomerConsumptionComponent implements OnInit {
  readonly customerId = input.required<string | number>();

  readonly periods = CONSUMPTION_PERIODS;
  readonly period = signal<ConsumptionPeriod>(12);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly data = signal<CustomerConsumption | null>(null);

  /** Atrasados y próximos arriba; después por consumo semanal. */
  readonly rows = computed<CustomerConsumptionItem[]>(() => {
    const items = this.data()?.items ?? [];
    return [...items].sort((a, b) => {
      const byDue = DUE_ORDER[a.due_status ?? 'none'] - DUE_ORDER[b.due_status ?? 'none'];
      if (byDue !== 0) return byDue;
      return b.weekly_avg - a.weekly_avg;
    });
  });

  private readonly service = inject(CustomerConsumptionService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  ngOnInit(): void {
    this.load();
  }

  setPeriod(weeks: ConsumptionPeriod): void {
    if (this.period() === weeks) return;
    this.period.set(weeks);
    this.load();
  }

  load(): void {
    const id = this.customerId();
    if (id == null || id === '') return;
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    this.request = this.service
      .getConsumption(id, this.period())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.data.set(data);
          this.loading.set(false);
        },
        error: () => {
          this.data.set(null);
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }

  productName(item: CustomerConsumptionItem): string {
    return item.name?.trim() || item.sku?.trim() || 'Producto';
  }

  /** Cantidad con su unidad base: "12.5 kg". */
  qty(value: number | null, item: CustomerConsumptionItem): string {
    if (value == null) return '—';
    const text = value.toLocaleString('es-MX', { maximumFractionDigits: 2 });
    return item.unit ? `${text} ${item.unit}` : text;
  }

  frequencyLabel(item: CustomerConsumptionItem): string {
    if (item.avg_days_between == null) {
      return item.purchase_days === 1 ? '1 compra' : '—';
    }
    const days = Math.round(item.avg_days_between);
    return days <= 1 ? 'Diario' : `Cada ${days} días`;
  }

  purchasesLabel(item: CustomerConsumptionItem): string {
    return item.purchase_days === 1 ? '1 compra' : `${item.purchase_days} compras`;
  }

  dueTone(item: CustomerConsumptionItem): string {
    switch (item.due_status) {
      case 'overdue':
        return 'bad';
      case 'soon':
        return 'warn';
      case 'scheduled':
        return 'info';
      default:
        return 'neutral';
    }
  }

  dueLabel(item: CustomerConsumptionItem): string {
    const days = item.days_until_next;
    if (item.due_status == null || days == null) return 'Sin estimado';
    if (days < 0) return days === -1 ? 'Atrasado 1 día' : `Atrasado ${-days} días`;
    if (days === 0) return 'Hoy';
    if (days === 1) return 'Mañana';
    return `En ${days} días`;
  }
}
