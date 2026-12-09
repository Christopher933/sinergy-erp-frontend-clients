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
  has_placement?: boolean;
  /** Envío planeado del día donde va la orden (null = suelta en el día). */
  planner_shipment_id?: string | null;
}

/** Envío planeado: agrupa órdenes de un día con unidad y chofer opcionales. */
export interface PlannerShipmentCard {
  id: string;
  planned_date: string;
  name: string | null;
  sort_order: number;
  billing_branch_id: string | null;
  truck_id: string | null;
  truck_name: string | null;
  driver_id: string | null;
  driver_name: string | null;
  /** Viaje real (Viajes). Nace al tener unidad y chofer; mientras está Creado se puede editar. */
  shipping_id: string | null;
  shipping_status: string | null;
  shipping_folio?: string | null;
}

export interface PlannerDay {
  date: string;
  items: PlannerCard[];
  shipments?: PlannerShipmentCard[];
}

export interface PlannerWeek {
  week_start: string;
  week_end: string;
  outside_count: number;
  unscheduled: PlannerCard[];
  days: PlannerDay[];
  /** Interruptor de envíos planeados de la organización. */
  shipments_enabled?: boolean;
}

export interface PlannerPlacementUpdate {
  sales_order_id: string;
  planned_date: string | null;
  sort_order: number;
  /** Solo se manda con envíos planeados activos. */
  planner_shipment_id?: string | null;
}

export interface CreatePlannerShipmentPayload {
  planned_date: string;
  name?: string | null;
  truck_id?: string | null;
  driver_id?: string | null;
  billing_branch_id?: string | null;
}

export interface UpdatePlannerShipmentPayload {
  planned_date?: string;
  name?: string | null;
  truck_id?: string | null;
  driver_id?: string | null;
}
