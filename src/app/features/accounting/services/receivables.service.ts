import { HttpClient, HttpErrorResponse, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { from, Observable, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { ApplicationCompany, ApplicationDetail, ApplicationKind } from '../models/payment-application.model';
import { ComplementContent, ComplementQuery, PaymentComplement } from '../models/payment-complement.model';
import {
  AgingDetail,
  AgingQuery,
  AgingReport,
  BankAccount,
  CreateReceivablePayment,
  ReceivablePaymentResult,
  ReceivedPayment,
  SaveBankAccount,
  StatementQuery,
  StatementReport,
} from '../models/receivables.model';

/** Cuentas por cobrar: antigüedad de saldos, estado de cuenta, pagos, agentes y cuentas de depósito. */
@Injectable({ providedIn: 'root' })
export class ReceivablesService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/receivables`;

  aging(query: AgingQuery): Observable<AgingReport> {
    return this.http.get<AgingReport>(this.api, { params: toParams(query) });
  }

  statement(query: StatementQuery): Observable<StatementReport> {
    return this.http.get<StatementReport>(`${this.api}/statement`, { params: toParams(query) });
  }

  /** Razones sociales con facturas o remisiones abiertas. */
  applicationCompanies(search: string, kind: ApplicationKind): Observable<ApplicationCompany[]> {
    return this.http
      .get<{ companies: ApplicationCompany[] }>(`${this.api}/application`, { params: toParams({ search, kind }) })
      .pipe(map((result) => result.companies));
  }

  applicationDetail(customerId: number, kind: ApplicationKind): Observable<ApplicationDetail> {
    return this.http.get<ApplicationDetail>(`${this.api}/application/${customerId}`, { params: { kind } });
  }

  payments(query: { date_from: string; date_to: string; fiscal_configuration_id?: string; search?: string }) {
    return this.http.get<{ has_more: boolean; payments: ReceivedPayment[] }>(`${this.api}/payments`, { params: toParams(query) });
  }

  /** Complementos de pago (CEP) emitidos en el periodo. */
  complements(query: ComplementQuery) {
    return this.http.get<{ has_more: boolean; complements: PaymentComplement[] }>(`${this.api}/complements`, { params: toParams(query) });
  }

  downloadComplements(body: ComplementQuery & { content: ComplementContent; ids?: string[] }): Observable<void> {
    return this.save(
      this.http.post(`${this.api}/complements/download`, body, { responseType: 'blob', observe: 'response' }),
      body.content === 'excel' ? 'complementos.xlsx' : 'complementos.zip',
    );
  }

  downloadComplementXml(id: string, name: string): Observable<void> {
    return this.save(
      this.http.get(`${environment.api}/tenant/electronic-invoices/${id}/xml`, { responseType: 'blob', observe: 'response' }),
      name,
    );
  }

  createPayment(body: CreateReceivablePayment): Observable<ReceivablePaymentResult> {
    return this.http.post<ReceivablePaymentResult>(`${this.api}/payments`, body);
  }

  assignAgent(customerIds: number[], userId: string | null): Observable<{ updated: number }> {
    return this.http.post<{ updated: number }>(`${this.api}/agents/assign`, { customer_ids: customerIds, user_id: userId });
  }

  importAgents(file: File): Observable<{ updated: number; unchanged: number; errors: string[] }> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<{ updated: number; unchanged: number; errors: string[] }>(`${this.api}/agents/import`, body);
  }

  bankAccounts(): Observable<BankAccount[]> {
    return this.http.get<BankAccount[]>(`${this.api}/bank-accounts`);
  }

  saveBankAccount(body: SaveBankAccount, id?: string): Observable<BankAccount> {
    return id
      ? this.http.patch<BankAccount>(`${this.api}/bank-accounts/${id}`, body)
      : this.http.post<BankAccount>(`${this.api}/bank-accounts`, body);
  }

  downloadAging(query: AgingQuery & { detail: AgingDetail }): Observable<void> {
    return this.download('export/excel', toParams(query), 'antiguedad-de-saldos-y-pronostico-de-cobranza.xlsx');
  }

  downloadStatement(query: StatementQuery, format: 'excel' | 'pdf'): Observable<void> {
    return this.download(`statement/export/${format}`, toParams(query), `estado-de-cuenta.${format === 'pdf' ? 'pdf' : 'xlsx'}`);
  }

  downloadAgents(): Observable<void> {
    return this.download('agents/excel', new HttpParams(), 'agentes-de-cobranza.xlsx');
  }

  private download(path: string, params: HttpParams, fallback: string): Observable<void> {
    return this.save(this.http.get(`${this.api}/${path}`, { params, responseType: 'blob', observe: 'response' }), fallback);
  }

  private save(request: Observable<HttpResponse<Blob>>, fallback: string): Observable<void> {
    return request.pipe(
      map((response) => {
        const name = /filename="?([^"]+)"?/i.exec(response.headers.get('content-disposition') ?? '')?.[1];
        const url = URL.createObjectURL(response.body as Blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = name ?? fallback;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }),
      catchError((error: HttpErrorResponse) => blobError(error)),
    );
  }
}

/** Con `responseType: 'blob'` el mensaje del servidor llega como archivo: se lee antes de mostrarlo. */
function blobError(error: HttpErrorResponse): Observable<never> {
  if (!(error.error instanceof Blob)) return throwError(() => error);
  return from(error.error.text()).pipe(
    switchMap((text) => {
      let body: unknown = null;
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
      return throwError(() => new HttpErrorResponse({ error: body, status: error.status, url: error.url ?? undefined }));
    }),
  );
}

function toParams(query: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
  }
  return params;
}
