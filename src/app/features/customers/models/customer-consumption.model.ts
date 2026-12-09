/** Periodos permitidos (semanas) para el consumo estimado. */
export const CONSUMPTION_PERIODS = [8, 12, 26] as const;
export type ConsumptionPeriod = (typeof CONSUMPTION_PERIODS)[number];

/** overdue = ya pasó la fecha estimada · soon = 0–2 días · scheduled = más adelante. */
export type ConsumptionDueStatus = 'overdue' | 'soon' | 'scheduled';

export interface CustomerConsumptionItem {
  product_id: string;
  name: string | null;
  sku: string | null;
  /** Unidad base del producto (kg, pza…). */
  unit: string | null;
  period_quantity: number;
  period_amount: number;
  period_orders: number;
  purchase_days: number;
  last_purchased_at: string | null;
  weekly_avg: number;
  monthly_avg: number;
  avg_quantity_per_purchase: number;
  avg_days_between: number | null;
  purchases_per_week: number;
  next_order_at: string | null;
  expected_quantity: number | null;
  days_until_next: number | null;
  due_status: ConsumptionDueStatus | null;
}

export interface CustomerConsumption {
  customer_id: number;
  weeks: number;
  from: string | null;
  to: string | null;
  products_count: number;
  overdue_count: number;
  soon_count: number;
  items: CustomerConsumptionItem[];
}
