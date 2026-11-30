export interface PlannerCard {
  sales_order_id: string;
  folio: string;
  customer_id: number;
  customer_name: string;
  city: string | null;
  general_status: string;
  tentative_date: string | null;
  route_code: string | null;
  route_name: string | null;
  sort_order: number | null;
  planned_date: string | null;
}

export interface PlannerDay {
  date: string;
  items: PlannerCard[];
}

export interface PlannerWeek {
  week_start: string;
  week_end: string;
  outside_count: number;
  unscheduled: PlannerCard[];
  days: PlannerDay[];
}

export interface PlannerPlacementUpdate {
  sales_order_id: string;
  planned_date: string | null;
  sort_order: number;
}
