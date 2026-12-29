import { ScheduledCustomer } from '../models/customer-schedule.model';
import { ApplicationCompany } from '../models/payment-application.model';

export interface RemissionCompany extends ApplicationCompany {
  schedule: ScheduledCustomer | null;
}

/** Une los clientes con remisiones y los programados. Primero a quien ya le toca, luego quien más tiene por facturar. */
export function mergeRemissionCompanies(companies: ApplicationCompany[], schedules: ScheduledCustomer[], search = ''): RemissionCompany[] {
  const byKey = new Map(schedules.map((row) => [row.party_key, row]));
  const rows: RemissionCompany[] = companies.map((row) => ({ ...row, schedule: byKey.get(row.key) ?? null }));
  const known = new Set(companies.map((row) => row.key));
  for (const schedule of schedules) {
    if (known.has(schedule.party_key)) continue;
    rows.push({
      key: schedule.party_key,
      customer_id: schedule.customer_id,
      name: schedule.customer,
      rfc: schedule.rfc,
      branches: 0,
      pending: 0,
      pending_usd: 0,
      overdue: 0,
      invoices: 0,
      remissions: 0,
      schedule,
    });
  }
  const term = search.trim().toLowerCase();
  const due = (row: RemissionCompany) => (row.schedule?.due ? 1 : 0);
  return rows
    .filter((row) => !term || [row.name, row.rfc].some((value) => value?.toLowerCase().includes(term)))
    .sort((a, b) => due(b) - due(a) || b.pending - a.pending || a.name.localeCompare(b.name, 'es'));
}
