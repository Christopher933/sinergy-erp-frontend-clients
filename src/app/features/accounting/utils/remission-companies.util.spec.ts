import { describe, expect, it } from 'vitest';
import { ScheduledCustomer } from '../models/customer-schedule.model';
import { ApplicationCompany } from '../models/payment-application.model';
import { mergeRemissionCompanies } from './remission-companies.util';

const company = (key: string, pending: number) => ({ key, customer_id: 1, name: key, rfc: null, pending, remissions: 1 }) as ApplicationCompany;
const schedule = (party_key: string, due: boolean) => ({ party_key, customer_id: 9, customer: party_key, rfc: 'RFC9', due }) as ScheduledCustomer;

describe('mergeRemissionCompanies', () => {
  const rows = mergeRemissionCompanies([company('A', 10), company('B', 50)], [schedule('A', true), schedule('Z', false)]);
  it('primero a quien ya le toca, y conserva al programado sin remisiones', () => {
    expect(rows.map((row) => [row.key, row.pending, !!row.schedule])).toEqual([['A', 10, true], ['B', 50, false], ['Z', 0, true]]);
  });
  it('busca por nombre o RFC', () => {
    expect(mergeRemissionCompanies([company('A', 10)], [schedule('Z', false)], 'rfc9').map((row) => row.key)).toEqual(['Z']);
  });
});
