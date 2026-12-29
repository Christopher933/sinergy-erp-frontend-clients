import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AccountMovements,
  BalanceSheet,
  ClosingSummary,
  EntriesPage,
  EntriesQuery,
  EntriesRequestType,
  EntryInput,
  ExpenseChoice,
  ExpensePreview,
  Filing,
  FilingKind,
  IncomeStatement,
  LedgerAccount,
  LedgerAccountInput,
  LedgerEntryDetail,
  LedgerFiscal,
  LedgerSettings,
  LedgerSettingsResponse,
  PendingSummary,
  ReceivedPage,
  ReportQuery,
  RuleKey,
  SatConnection,
  SatConnectionInput,
  SatFileKind,
  TaxProfile,
  TrialBalance,
  VatSummary,
} from '../models/general-ledger.model';

type Params = Record<string, string | number>;

@Injectable({ providedIn: 'root' })
export class GeneralLedgerService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/general-ledger`;

  fiscals(): Observable<LedgerFiscal[]> {
    return this.http.get<LedgerFiscal[]>(`${this.api}/fiscals`);
  }

  settings(fiscalId: string): Observable<LedgerSettingsResponse> {
    return this.http.get<LedgerSettingsResponse>(`${this.api}/settings`, { params: scope(fiscalId) });
  }

  start(fiscalId: string, input: Partial<LedgerSettings>): Observable<LedgerSettings> {
    return this.http.post<LedgerSettings>(`${this.api}/settings`, { ...input, ...scope(fiscalId) });
  }

  saveSettings(fiscalId: string, input: Partial<LedgerSettings>): Observable<LedgerSettings> {
    return this.http.put<LedgerSettings>(`${this.api}/settings`, { ...input, ...scope(fiscalId) });
  }

  accounts(fiscalId: string): Observable<LedgerAccount[]> {
    return this.http.get<LedgerAccount[]>(`${this.api}/accounts`, { params: scope(fiscalId) });
  }

  saveAccount(fiscalId: string, input: LedgerAccountInput, id?: string): Observable<LedgerAccount> {
    const body = { ...input, ...scope(fiscalId) };
    return id
      ? this.http.put<LedgerAccount>(`${this.api}/accounts/${id}`, body)
      : this.http.post<LedgerAccount>(`${this.api}/accounts`, body);
  }

  movements(fiscalId: string, accountId: string, query: Params): Observable<AccountMovements> {
    return this.http.get<AccountMovements>(`${this.api}/accounts/${accountId}/movements`, {
      params: { ...query, ...scope(fiscalId) },
    });
  }

  pending(fiscalId: string, period: string): Observable<PendingSummary> {
    return this.http.get<PendingSummary>(`${this.api}/pending`, { params: { period, ...scope(fiscalId) } });
  }

  entries(fiscalId: string, query: EntriesQuery): Observable<EntriesPage> {
    const params = Object.fromEntries(Object.entries(query).filter(([, value]) => !!value)) as Params;
    return this.http.get<EntriesPage>(`${this.api}/entries`, { params: { ...params, ...scope(fiscalId) } });
  }

  entry(id: string): Observable<LedgerEntryDetail> {
    return this.http.get<LedgerEntryDetail>(`${this.api}/entries/${id}`);
  }

  saveEntry(fiscalId: string, input: EntryInput, id?: string): Observable<LedgerEntryDetail> {
    const body = { ...input, ...scope(fiscalId) };
    return id
      ? this.http.put<LedgerEntryDetail>(`${this.api}/entries/${id}`, body)
      : this.http.post<LedgerEntryDetail>(`${this.api}/entries`, body);
  }

  generate(fiscalId: string, period: string, rules: RuleKey[]): Observable<{ entries: number; documents: number }> {
    return this.http.post<{ entries: number; documents: number }>(`${this.api}/entries/generate`, {
      period,
      rules,
      ...scope(fiscalId),
    });
  }

  post(fiscalId: string, ids: string[]): Observable<{ posted: number }> {
    return this.http.post<{ posted: number }>(`${this.api}/entries/post`, { ids, ...scope(fiscalId) });
  }

  postPeriod(fiscalId: string, period: string): Observable<{ posted: number }> {
    return this.http.post<{ posted: number }>(`${this.api}/entries/post-period`, { period, ...scope(fiscalId) });
  }

  cancel(id: string, reason: string): Observable<LedgerEntryDetail> {
    return this.http.post<LedgerEntryDetail>(`${this.api}/entries/${id}/cancel`, { reason });
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/entries/${id}`);
  }

  setClosed(fiscalId: string, period: string, closed: boolean): Observable<void> {
    return this.http.post<void>(`${this.api}/periods/${closed ? 'close' : 'reopen'}`, { period, ...scope(fiscalId) });
  }

  incomeStatement(fiscalId: string, year: number, drafts: boolean): Observable<IncomeStatement> {
    return this.http.get<IncomeStatement>(`${this.api}/income-statement`, {
      params: { year, drafts: drafts ? '1' : '0', ...scope(fiscalId) },
    });
  }

  trialBalance(fiscalId: string, query: ReportQuery): Observable<TrialBalance> {
    return this.http.get<TrialBalance>(`${this.api}/trial-balance`, { params: { ...query, ...scope(fiscalId) } });
  }

  balanceSheet(fiscalId: string, query: ReportQuery): Observable<BalanceSheet> {
    return this.http.get<BalanceSheet>(`${this.api}/balance-sheet`, { params: { ...query, ...scope(fiscalId) } });
  }

  vat(fiscalId: string, year: number, drafts: boolean): Observable<VatSummary> {
    return this.http.get<VatSummary>(`${this.api}/vat`, {
      params: { year, drafts: drafts ? '1' : '0', ...scope(fiscalId) },
    });
  }

  reportExcel(report: 'trial-balance' | 'balance-sheet', fiscalId: string, query: ReportQuery): Observable<void> {
    return this.download(`${report}/export/excel`, { ...query, ...scope(fiscalId) });
  }

  entriesExcel(fiscalId: string, period: string, entryId?: string): Observable<void> {
    return this.download(entryId ? `entries/${entryId}/excel` : 'entries/export/excel', { period, ...scope(fiscalId) });
  }

  statementExcel(fiscalId: string, year: number, drafts: boolean): Observable<void> {
    return this.download('income-statement/export/excel', { year, drafts: drafts ? '1' : '0', ...scope(fiscalId) });
  }

  closing(fiscalId: string, period: string): Observable<ClosingSummary> {
    return this.http.get<ClosingSummary>(`${this.api}/closing`, { params: { period, ...scope(fiscalId) } });
  }

  satFile(fiscalId: string, period: string, kind: SatFileKind): Observable<void> {
    return this.download('closing/file', { period, kind, ...scope(fiscalId) });
  }

  saveTaxProfile(fiscalId: string, year: number, profile: TaxProfile): Observable<TaxProfile> {
    return this.http.put<TaxProfile>(`${this.api}/closing/profile`, { ...profile, year, ...scope(fiscalId) });
  }

  saveFiling(fiscalId: string, period: string, kind: FilingKind, filing: Filing): Observable<void> {
    return this.http.post<void>(`${this.api}/closing/filings`, { ...filing, period, kind, ...scope(fiscalId) });
  }

  removeFiling(fiscalId: string, period: string, kind: FilingKind): Observable<void> {
    return this.http.delete<void>(`${this.api}/closing/filings`, { params: { period, kind, ...scope(fiscalId) } });
  }

  createVatEntry(fiscalId: string, period: string): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${this.api}/closing/vat-entry`, { period, ...scope(fiscalId) });
  }

  setRepeat(id: string, repeat: boolean): Observable<LedgerEntryDetail> {
    return this.http.put<LedgerEntryDetail>(`${this.api}/entries/${id}/repeat`, { repeat });
  }

  previewExpenses(fiscalId: string, files: File[]): Observable<ExpensePreview[]> {
    return this.http.post<ExpensePreview[]>(`${this.api}/expenses/preview`, expenseForm(fiscalId, files));
  }

  saveExpenses(fiscalId: string, files: File[], items: ExpenseChoice[]): Observable<{ entries: number }> {
    const form = expenseForm(fiscalId, files);
    form.append('items', JSON.stringify(items));
    return this.http.post<{ entries: number }>(`${this.api}/expenses`, form);
  }

  entriesFile(fiscalId: string, period: string, type: EntriesRequestType, number: string): Observable<void> {
    return this.download('closing/file', {
      period,
      kind: 'entries',
      request_type: type,
      request_number: number,
      ...scope(fiscalId),
    });
  }

  received(fiscalId: string, period: string): Observable<ReceivedPage> {
    return this.http.get<ReceivedPage>(`${this.api}/received`, { params: { period, ...scope(fiscalId) } });
  }

  connectSat(fiscalId: string, input: SatConnectionInput): Observable<SatConnection> {
    const form = new FormData();
    form.append('fiscal_configuration_id', fiscalId);
    form.append('certificate', input.certificate, input.certificate.name);
    form.append('private_key', input.private_key, input.private_key.name);
    form.append('password', input.password);
    form.append('since', input.since);
    form.append('auto_draft', String(input.auto_draft));
    return this.http.post<SatConnection>(`${this.api}/received/connection`, form);
  }

  setSatOptions(fiscalId: string, autoDraft: boolean): Observable<void> {
    return this.http.put<void>(`${this.api}/received/connection`, { auto_draft: autoDraft, ...scope(fiscalId) });
  }

  disconnectSat(fiscalId: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/received/connection`, { params: scope(fiscalId) });
  }

  syncSat(fiscalId: string): Observable<SatConnection> {
    return this.http.post<SatConnection>(`${this.api}/received/sync`, scope(fiscalId));
  }

  previewReceived(fiscalId: string, uuids: string[]): Observable<ExpensePreview[]> {
    return this.http.post<ExpensePreview[]>(`${this.api}/received/preview`, { uuids, ...scope(fiscalId) });
  }

  saveReceived(fiscalId: string, items: ExpenseChoice[]): Observable<{ entries: number }> {
    return this.http.post<{ entries: number }>(`${this.api}/received/expenses`, {
      items: JSON.stringify(items),
      ...scope(fiscalId),
    });
  }

  dismissReceived(fiscalId: string, uuids: string[], dismissed: boolean): Observable<void> {
    return this.http.post<void>(`${this.api}/received/dismiss`, { uuids, dismissed, ...scope(fiscalId) });
  }

  receivedXml(fiscalId: string, uuid: string): Observable<void> {
    return this.download(`received/${uuid}/xml`, scope(fiscalId));
  }

  private download(path: string, params: Params): Observable<void> {
    return this.http
      .get(`${this.api}/${path}`, { params, responseType: 'blob', observe: 'response' })
      .pipe(map((response) => saveFile(response)));
  }
}

const scope = (fiscalId: string) => ({ fiscal_configuration_id: fiscalId });

function expenseForm(fiscalId: string, files: File[]): FormData {
  const form = new FormData();
  form.append('fiscal_configuration_id', fiscalId);
  files.forEach((file) => form.append('files', file, file.name));
  return form;
}

function saveFile(response: HttpResponse<Blob>): void {
  const name = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1];
  const url = URL.createObjectURL(response.body as Blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name ?? 'contabilidad.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
