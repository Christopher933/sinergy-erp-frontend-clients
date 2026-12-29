/** statement: enviar estado de cuenta · invoicing: facturar sus remisiones. */
export type ScheduleKind = 'statement' | 'invoicing';
export type ScheduleFrequency = 'once' | 'weekly' | 'biweekly' | 'monthly';

export interface CustomerSchedule {
  frequency: ScheduleFrequency;
  next_date: string;
  note: string | null;
}

export interface CustomerScheduleState {
  schedule: CustomerSchedule | null;
  last_done_at: string | null;
  can_edit: boolean;
}

export interface ScheduledCustomer extends CustomerSchedule {
  party_key: string;
  customer_id: number;
  customer: string;
  rfc: string | null;
  email: string | null;
  agent_id: string | null;
  agent: string | null;
  last_done_at: string | null;
  last_done_by: string | null;
  /** Ya toca. */
  due: boolean;
  can_edit: boolean;
  balance?: number;
  overdue?: number;
}
