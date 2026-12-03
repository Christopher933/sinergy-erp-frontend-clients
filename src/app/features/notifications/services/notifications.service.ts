import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ContractReminderCompose,
  ContractReminderResult,
  NotificationChannel,
  NotificationDefaults,
  NotificationDeliveriesPage,
  NotificationRule,
  NotificationRulePayload,
  NotificationSendSummary,
  PaymentReminderConfig,
  PaymentReminderKind,
  PaymentReminderPreview,
} from '../models/notification.model';

/** API del módulo Notificaciones (`/tenant/notifications`). */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/notifications`;

  defaults(): Observable<NotificationDefaults> {
    return this.http.get<NotificationDefaults>(`${this.api}/defaults`);
  }

  rules(): Observable<{ data: NotificationRule[] }> {
    return this.http.get<{ data: NotificationRule[] }>(`${this.api}/rules`);
  }

  createRule(payload: NotificationRulePayload): Observable<NotificationRule> {
    return this.http.post<NotificationRule>(`${this.api}/rules`, payload);
  }

  updateRule(id: string, payload: Partial<NotificationRulePayload>): Observable<NotificationRule> {
    return this.http.patch<NotificationRule>(`${this.api}/rules/${id}`, payload);
  }

  deleteRule(id: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`${this.api}/rules/${id}`);
  }

  previewRule(id: string, includeImage = false): Observable<PaymentReminderPreview> {
    const params = new HttpParams().set('include_image', includeImage ? 'true' : 'false');
    return this.http.get<PaymentReminderPreview>(`${this.api}/rules/${id}/preview`, { params });
  }

  previewDraft(body: {
    config: PaymentReminderConfig;
    message_template?: string | null;
    timezone?: string;
    include_image?: boolean;
  }): Observable<PaymentReminderPreview> {
    return this.http.post<PaymentReminderPreview>(`${this.api}/rules/preview`, body);
  }

  sendNow(id: string): Observable<NotificationSendSummary> {
    return this.http.post<NotificationSendSummary>(`${this.api}/rules/${id}/send-now`, {});
  }

  deliveries(query: {
    page?: number;
    limit?: number;
    rule_id?: string;
    contract_id?: string;
    channel?: string;
    status?: string;
    trigger?: string;
    search?: string;
  }): Observable<NotificationDeliveriesPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<NotificationDeliveriesPage>(`${this.api}/deliveries`, { params });
  }

  composeContractReminder(contractId: string): Observable<ContractReminderCompose> {
    return this.http.get<ContractReminderCompose>(`${this.api}/payment-reminders/contracts/${contractId}`);
  }

  sendContractReminder(
    contractId: string,
    body: {
      channels: NotificationChannel[];
      phone?: string;
      email?: string;
      message?: string;
      kinds?: PaymentReminderKind[];
    },
  ): Observable<ContractReminderResult> {
    return this.http.post<ContractReminderResult>(
      `${this.api}/payment-reminders/contracts/${contractId}/send`,
      body,
    );
  }
}
