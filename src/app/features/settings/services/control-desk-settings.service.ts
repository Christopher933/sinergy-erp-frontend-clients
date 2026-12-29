import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  ControlDeskSettings,
  DEFAULT_CONTROL_DESK_SETTINGS,
} from '../../warehouse-control/models/warehouse-control.model';

export { DEFAULT_CONTROL_DESK_SETTINGS };
export type { ControlDeskSettings };

export type ControlDeskSettingKey = keyof ControlDeskSettings;

@Injectable({ providedIn: 'root' })
export class ControlDeskSettingsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.api}/tenant/warehouse-control/settings`;

  get(): Observable<ControlDeskSettings> {
    return this.http.get<unknown>(this.baseUrl).pipe(map((raw) => this.normalize(raw)));
  }

  update(payload: Partial<ControlDeskSettings>): Observable<ControlDeskSettings> {
    return this.http.put<unknown>(this.baseUrl, payload).pipe(map((raw) => this.normalize(raw)));
  }

  // Acepta la respuesta directa o envuelta en { data }.
  private normalize(raw: unknown): ControlDeskSettings {
    const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const data =
      source['data'] && typeof source['data'] === 'object'
        ? (source['data'] as Record<string, unknown>)
        : source;
    return {
      planner_shipments: data['planner_shipments'] === true,
      confirm_assembly_start: data['confirm_assembly_start'] === true,
      storage_positions: data['storage_positions'] === true,
      realtime: data['realtime'] === true,
      backorder_on_shortage: data['backorder_on_shortage'] === true,
      redelivery_on_return: data['redelivery_on_return'] === true,
      billing_before_departure: data['billing_before_departure'] === true,
      cash_return: data['cash_return'] === true,
      credit_hold: data['credit_hold'] === true,
    };
  }
}
