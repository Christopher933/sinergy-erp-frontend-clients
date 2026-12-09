import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  ConsumptionDueStatus,
  ConsumptionPeriod,
  CustomerConsumption,
  CustomerConsumptionItem,
} from '../models/customer-consumption.model';

const DUE_STATUSES: ConsumptionDueStatus[] = ['overdue', 'soon', 'scheduled'];

@Injectable({ providedIn: 'root' })
export class CustomerConsumptionService {
  private readonly api = environment.api;
  private readonly http = inject(HttpClient);

  /**
   * Consumo estimado por producto del cliente.
   * GET /tenant/customers/:id/consumption — customers:ConsumptionReport.
   */
  getConsumption(customerId: string | number, weeks: ConsumptionPeriod): Observable<CustomerConsumption> {
    const params = new HttpParams().set('weeks', String(weeks));
    return this.http
      .get<unknown>(`${this.api}/tenant/customers/${customerId}/consumption`, { params })
      .pipe(map((raw) => this.normalize(raw, customerId, weeks)));
  }

  private normalize(raw: unknown, customerId: string | number, weeks: number): CustomerConsumption {
    const root = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const data =
      root['data'] && typeof root['data'] === 'object' && !Array.isArray(root['data'])
        ? (root['data'] as Record<string, unknown>)
        : root;
    const items = Array.isArray(data['items']) ? data['items'].map((i) => this.asItem(i)) : [];
    return {
      customer_id: this.num(data['customer_id'] ?? customerId),
      weeks: this.num(data['weeks'] ?? weeks),
      from: this.str(data['from']),
      to: this.str(data['to']),
      products_count: this.num(data['products_count'] ?? items.length),
      overdue_count: this.num(data['overdue_count']),
      soon_count: this.num(data['soon_count']),
      items,
    };
  }

  private asItem(raw: unknown): CustomerConsumptionItem {
    const row = (raw ?? {}) as Record<string, unknown>;
    const due = this.str(row['due_status']) as ConsumptionDueStatus | null;
    return {
      product_id: String(row['product_id'] ?? '').trim(),
      name: this.str(row['name']),
      sku: this.str(row['sku']),
      unit: this.str(row['unit']),
      period_quantity: this.num(row['period_quantity']),
      period_amount: this.num(row['period_amount']),
      period_orders: this.num(row['period_orders']),
      purchase_days: this.num(row['purchase_days']),
      last_purchased_at: this.str(row['last_purchased_at']),
      weekly_avg: this.num(row['weekly_avg']),
      monthly_avg: this.num(row['monthly_avg']),
      avg_quantity_per_purchase: this.num(row['avg_quantity_per_purchase']),
      avg_days_between: this.nullableNum(row['avg_days_between']),
      purchases_per_week: this.num(row['purchases_per_week']),
      next_order_at: this.str(row['next_order_at']),
      expected_quantity: this.nullableNum(row['expected_quantity']),
      days_until_next: this.nullableNum(row['days_until_next']),
      due_status: due && DUE_STATUSES.includes(due) ? due : null,
    };
  }

  private num(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  private nullableNum(value: unknown): number | null {
    if (value == null || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  private str(value: unknown): string | null {
    if (value == null) return null;
    const text = String(value).trim();
    return text.length ? text : null;
  }
}
