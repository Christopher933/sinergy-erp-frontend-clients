export type NotificationChannel = 'whatsapp' | 'email' | 'sms';
export type NotificationDeliveryStatus = 'sent' | 'queued' | 'failed' | 'skipped';
export type NotificationTrigger = 'scheduled' | 'manual';
export type PaymentReminderKind = 'payment' | 'downpayment';

export interface PaymentReminderConfig {
  kinds: PaymentReminderKind[];
  min_days_overdue: number;
  repeat_every_days: number;
}

export interface NotificationRule {
  id: string;
  type: string;
  name: string;
  description: string | null;
  channels: NotificationChannel[];
  enabled: boolean;
  times_per_day: number;
  send_times: string[];
  timezone: string;
  config: PaymentReminderConfig;
  message_template: string;
  uses_default_message: boolean;
  schedule_summary: string;
  last_run_at: string | null;
  last_slot_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationRulePayload {
  type?: string;
  name: string;
  description?: string | null;
  channels: NotificationChannel[];
  enabled: boolean;
  times_per_day: number;
  send_times: string[];
  timezone?: string;
  config: PaymentReminderConfig;
  message_template?: string | null;
}

export interface NotificationDefaults {
  types: Array<{ value: string; label: string }>;
  timezone: string;
  recommended_send_times: Record<'1' | '2', string[]>;
  config: PaymentReminderConfig;
  message_template: string;
  template_variables: Array<{ key: string; label: string }>;
}

export interface PaymentReminderItem {
  id: string;
  kind: PaymentReminderKind;
  payment_number: string;
  due_date: string;
  days_overdue: number;
  pending: number;
  interest: number;
  total: number;
}

export interface PaymentReminderRecipient {
  customer_id: number;
  customer_name: string;
  contract_id: string;
  contract_number: string;
  lot: string;
  phone: string;
  email: string;
  currency: string;
  items: PaymentReminderItem[];
  pending_total: number;
  interest_total: number;
  total_due: number;
  total_label: string;
  max_days_overdue: number;
}

export interface PaymentReminderPreview {
  date: string;
  customers: number;
  contracts: number;
  installments: number;
  without_phone: number;
  without_email: number;
  totals: Array<{ currency: string; total: number; interest: number; total_label: string; interest_label: string }>;
  sample: {
    is_example: boolean;
    customer_name: string;
    contract_number: string;
    caption: string;
    image: string | null;
  };
  recipients: PaymentReminderRecipient[];
}

export interface NotificationSendSummary {
  customers: number;
  contracts: number;
  sent: number;
  queued: number;
  failed: number;
  skipped: number;
  duplicate: number;
}

export interface NotificationDelivery {
  id: string;
  rule_id: string | null;
  rule_name: string | null;
  customer_id: number | null;
  contract_id: string | null;
  channel: NotificationChannel;
  status: NotificationDeliveryStatus;
  trigger: NotificationTrigger;
  slot_key: string;
  recipient: string | null;
  error_message: string | null;
  payload: {
    customer_name?: string;
    contract_number?: string;
    currency?: string;
    total_due?: number;
    interest_total?: number;
    items?: Array<{ kind: PaymentReminderKind; payment_number: string; days_overdue: number }>;
  } | null;
  created_at: string;
}

export interface NotificationDeliveriesPage {
  data: NotificationDelivery[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ContractReminderCompose extends Partial<PaymentReminderRecipient> {
  has_overdue: boolean;
  whatsapp_connected: boolean;
  caption: string;
}

export interface ContractReminderResult {
  results: Array<{
    channel: NotificationChannel;
    status: NotificationDeliveryStatus | 'duplicate';
    error_message: string | null;
    recipient: string | null;
  }>;
}

export const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'Correo',
  sms: 'SMS',
};

export const DELIVERY_STATUS_LABELS: Record<NotificationDeliveryStatus, string> = {
  sent: 'Enviado',
  queued: 'En cola',
  failed: 'Con error',
  skipped: 'Omitido',
};
