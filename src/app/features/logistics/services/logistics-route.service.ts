import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface LogisticsRoute {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  is_active: boolean;
  customer_count?: number;
}

export interface RouteCustomer {
  id: number;
  name: string;
  company_name?: string | null;
  city?: string | null;
}

export interface RouteCustomerSearch extends RouteCustomer {
  default_route_id?: string | null;
  route_name?: string | null;
  route_code?: string | null;
}

@Injectable({ providedIn: 'root' })
export class LogisticsRouteService {
  private readonly baseUrl = `${environment.api}/tenant/logistics-routes`;

  constructor(private http: HttpClient) {}

  list(): Observable<LogisticsRoute[]> {
    return this.http.get<LogisticsRoute[]>(this.baseUrl);
  }

  create(body: { name: string; code: string; description?: string | null }): Observable<LogisticsRoute> {
    return this.http.post<LogisticsRoute>(this.baseUrl, body);
  }

  update(id: string, body: { name: string; code: string; description?: string | null; is_active?: boolean }): Observable<LogisticsRoute> {
    return this.http.put<LogisticsRoute>(`${this.baseUrl}/${id}`, body);
  }

  deactivate(id: string): Observable<LogisticsRoute> {
    return this.http.delete<LogisticsRoute>(`${this.baseUrl}/${id}`);
  }

  customers(routeId: string): Observable<RouteCustomer[]> {
    return this.http.get<RouteCustomer[]>(`${this.baseUrl}/${routeId}/customers`);
  }

  searchCustomers(search: string): Observable<RouteCustomerSearch[]> {
    return this.http.get<RouteCustomerSearch[]>(`${this.baseUrl}/assignable-customers`, {
      params: { search },
    });
  }

  assignCustomerRoute(customerId: number, routeId: string | null): Observable<{ id: number; default_route_id: string | null }> {
    return this.http.put<{ id: number; default_route_id: string | null }>(
      `${environment.api}/tenant/customers/${customerId}/default-route`,
      { route_id: routeId },
    );
  }
}
