import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** Un proceso que el sistema corre solo, con su estado. */
export interface BackgroundProcess {
  code: string;
  name: string;
  description: string;
  module: string;
  enabled: boolean;
  enabled_by: string | null;
  schedule: string;
  waiting_orders: number;
  last_run_at: string | null;
  last_activity_at: string | null;
  last_24h: Record<string, number>;
}

/** Renglón de la bitácora. */
export interface BackgroundProcessLog {
  id: string;
  process_code: string;
  event: 'run' | 'waiting' | 'hold' | 'reserved' | 'released' | 'error' | string;
  trigger_source: string | null;
  source_label: string | null;
  sales_order_id: string | null;
  sales_order_folio: string | null;
  product_id: string | null;
  product_name: string | null;
  quantity: string | null;
  uom: string | null;
  message: string;
  created_at: string;
}

export interface BackgroundProcessLogPage {
  data: BackgroundProcessLog[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable({ providedIn: 'root' })
export class BackgroundProcessesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.api}/tenant/background-processes`;

  list(): Observable<BackgroundProcess[]> {
    return this.http.get<BackgroundProcess[]>(this.url);
  }

  logs(params: { process?: string; event?: string; search?: string; page?: number; limit?: number }): Observable<BackgroundProcessLogPage> {
    const query: Record<string, string> = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') query[key] = String(value);
    });
    return this.http.get<BackgroundProcessLogPage>(`${this.url}/logs`, { params: query });
  }

  run(code: string): Observable<{ enabled: boolean; checked: number; held_orders: number; reserved: string[] }> {
    return this.http.post<{ enabled: boolean; checked: number; held_orders: number; reserved: string[] }>(
      `${this.url}/${code}/run`,
      {},
    );
  }
}
