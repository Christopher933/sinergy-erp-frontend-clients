import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PosTicketOptions, PosTicketScope, PosTicketSettingsOverview } from '../models/pos-ticket-settings.model';

/** Configuración del ticket del POS por organización, razón social o sucursal. */
@Injectable({ providedIn: 'root' })
export class PosTicketSettingsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.api}/tenant/pos-ticket-settings`;

  getOverview(): Observable<PosTicketSettingsOverview> {
    return this.http.get<PosTicketSettingsOverview>(this.url);
  }

  save(scope: PosTicketScope, options: Partial<PosTicketOptions>): Observable<PosTicketSettingsOverview> {
    return this.http.put<PosTicketSettingsOverview>(this.url, { ...scopeBody(scope), options });
  }

  reset(scope: PosTicketScope): Observable<PosTicketSettingsOverview> {
    let params = new HttpParams();
    const body = scopeBody(scope);
    if (body.fiscal_configuration_id) params = params.set('fiscal_configuration_id', body.fiscal_configuration_id);
    if (body.billing_branch_id) params = params.set('billing_branch_id', body.billing_branch_id);
    return this.http.delete<PosTicketSettingsOverview>(this.url, { params });
  }
}

function scopeBody(scope: PosTicketScope): { fiscal_configuration_id?: string; billing_branch_id?: string } {
  if (scope.kind === 'branch' && scope.id) return { billing_branch_id: scope.id };
  if (scope.kind === 'fiscal' && scope.id) return { fiscal_configuration_id: scope.id };
  return {};
}
