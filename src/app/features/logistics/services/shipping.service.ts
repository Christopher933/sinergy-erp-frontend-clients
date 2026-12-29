import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { SalesOrder } from '../../sales-orders/models/sales-order.model';
import { User } from '../../rbac-tenant-ui/models';
import {
  CreateShippingDto,
  ResolveOrdersDto,
  Shipping,
  ShippingListResponse,
  ShippingPreviewDto,
  ShippingPreviewResult,
  ShippingQueryParams,
  ShippingStatus,
  normalizeShipping,
} from '../models/shipping.model';

export interface CartaPorteRoutePoint {
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export interface CartaPorteRoute {
  origin: CartaPorteRoutePoint;
  destinations: Array<CartaPorteRoutePoint & { key: string; kind: 'order' | 'transfer' }>;
}

@Injectable({ providedIn: 'root' })
export class ShippingService {
  private readonly baseUrl = `${environment.api}/tenant/shippings`;

  constructor(private http: HttpClient) {}

  preview(body: ShippingPreviewDto): Observable<{ data: ShippingPreviewResult; message?: string }> {
    return this.http.post<any>(`${this.baseUrl}/preview`, body).pipe(
      map((response) => ({
        data: (response?.data ?? response) as ShippingPreviewResult,
        message: response?.message,
      }))
    );
  }

  /**
   * Órdenes elegibles: Surtida o Lista para entrega de cualquier almacén de la sucursal,
   * sin envío activo.
   */
  getAvailableOrders(params: {
    billing_branch_id: string;
    fiscal_configuration_id?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Observable<{
    data: SalesOrder[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }> {
    const httpParams: Record<string, string | number> = {
      billing_branch_id: params.billing_branch_id,
    };
    if (params.fiscal_configuration_id) {
      httpParams['fiscal_configuration_id'] = params.fiscal_configuration_id;
    }
    if (params.search?.trim()) httpParams['search'] = params.search.trim();
    if (params.page != null) httpParams['page'] = params.page;
    if (params.limit != null) httpParams['limit'] = params.limit;

    return this.http.get<any>(`${this.baseUrl}/available-orders`, { params: httpParams }).pipe(
      map((response) => {
        const data = Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
            ? response.data
            : [];
        const page = Number(response?.page) || params.page || 1;
        const limit = Number(response?.limit) || params.limit || data.length || 20;
        const total = Number(response?.total) || data.length;
        const totalPages =
          Number(response?.totalPages) || (total > 0 ? Math.ceil(total / limit) : 1);
        return { data, page, limit, total, totalPages };
      })
    );
  }

  resolveOrders(body: ResolveOrdersDto): Observable<{ data: ShippingPreviewResult; message?: string }> {
    return this.http.post<any>(`${this.baseUrl}/resolve-orders`, body).pipe(
      map((response) => ({
        data: (response?.data ?? response) as ShippingPreviewResult,
        message: response?.message,
      }))
    );
  }

  createShipping(body: CreateShippingDto): Observable<{ shipping: Shipping; message?: string }> {
    return this.http.post<any>(this.baseUrl, body).pipe(
      map((response) => ({
        shipping: normalizeShipping(response?.data ?? response),
        message: response?.message,
      }))
    );
  }

  getShippings(params?: ShippingQueryParams): Observable<ShippingListResponse> {
    const httpParams: Record<string, string | number> = {};
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') {
          httpParams[key] = value as string | number;
        }
      }
    }

    return this.http.get<any>(this.baseUrl, { params: httpParams }).pipe(
      map((response) => this.normalizeList(response, params))
    );
  }

  getShipping(id: string): Observable<Shipping> {
    return this.http.get<any>(`${this.baseUrl}/${id}`).pipe(
      map((response) => normalizeShipping(response?.data ?? response))
    );
  }

  /** Agregar chofer desde Logística: usuario solo chofer (rol "Chofer", Portal del chofer). */
  createDriver(dto: {
    first_name: string;
    last_name?: string;
    phone?: string;
    email: string;
    password: string;
    billing_branch_id?: string;
    driver_license_number: string;
    driver_rfc: string;
  }): Observable<User> {
    return this.http.post<User>(`${this.baseUrl}/drivers`, dto);
  }

  /** Choferes activos. Usa permiso de envíos, no el listado de usuarios. */
  getDrivers(billingBranchId?: string): Observable<User[]> {
    const params: Record<string, string> = {};
    if (billingBranchId) params['billing_branch_id'] = billingBranchId;
    return this.http.get<any>(`${this.baseUrl}/drivers`, { params }).pipe(
      map((response) => {
        const list = Array.isArray(response)
          ? response
          : (response?.data ?? response?.users ?? []);
        return (Array.isArray(list) ? list : []) as User[];
      }),
    );
  }

  addStops(
    id: string,
    orders: { sales_order_id: string; stop_sequence?: number; customer_address_id?: number | string }[]
  ): Observable<{ shipping: Shipping; message?: string }> {
    return this.http.post<any>(`${this.baseUrl}/${id}/stops`, { orders }).pipe(
      map((response) => ({
        shipping: normalizeShipping(response?.data ?? response),
        message: response?.message,
      }))
    );
  }

  addTransfers(
    id: string,
    inventoryTransferIds: string[],
  ): Observable<{ shipping: Shipping; message?: string }> {
    return this.http
      .post<any>(`${this.baseUrl}/${id}/transfers`, {
        inventory_transfer_ids: inventoryTransferIds,
      })
      .pipe(
        map((response) => ({
          shipping: normalizeShipping(response?.data ?? response),
          message: response?.message,
        })),
      );
  }

  setStopAddress(
    id: string,
    salesOrderId: string,
    customerAddressId: number
  ): Observable<{ shipping: Shipping; message?: string }> {
    return this.http
      .patch<any>(`${this.baseUrl}/${id}/stops/${salesOrderId}/address`, {
        customer_address_id: customerAddressId,
      })
      .pipe(
        map((response) => ({
          shipping: normalizeShipping(response?.data ?? response),
          message: response?.message,
        }))
      );
  }

  /** Pasa una orden a otro viaje; `null` la quita y queda libre. Avisa a los choferes. */
  moveStop(id: string, salesOrderId: string, targetId: string | null): Observable<Shipping> {
    return this.http
      .post<any>(`${this.baseUrl}/${id}/stops/${salesOrderId}/move`, { target_shipping_id: targetId })
      .pipe(map((response) => normalizeShipping(response?.data ?? response)));
  }

  recalculateDistance(id: string): Observable<{ shipping: Shipping; message?: string }> {
    return this.http.post<any>(`${this.baseUrl}/${id}/recalculate-distance`, {}).pipe(
      map((response) => ({
        shipping: normalizeShipping(response?.data ?? response),
        message: response?.message,
      }))
    );
  }

  /** Origen y destinos en el orden del CFDI, con GPS (para calcular km por carretera). */
  getCartaPorteRoute(id: string): Observable<CartaPorteRoute> {
    return this.http
      .get<any>(`${this.baseUrl}/${id}/carta-porte/route`)
      .pipe(map((response) => (response?.data ?? response) as CartaPorteRoute));
  }

  stampCartaPorte(
    id: string,
    pesoBrutoKg: number,
    environment: 'demo' | 'production',
    distancesKm?: Record<string, number>,
  ): Observable<{ shipping: Shipping; message?: string }> {
    return this.http
      .post<any>(`${this.baseUrl}/${id}/carta-porte`, {
        peso_bruto_kg: pesoBrutoKg,
        environment,
        distances_km: distancesKm,
      })
      .pipe(
        map((response) => ({
          shipping: normalizeShipping(response?.data ?? response),
          message: response?.message,
        })),
      );
  }

  /** Carta porte que emitió el transportista externo (PDF y/o XML). */
  uploadExternalCartaPorte(id: string, files: { pdf?: File; xml?: File }): Observable<Shipping> {
    const form = new FormData();
    if (files.pdf) form.append('pdf', files.pdf);
    if (files.xml) form.append('xml', files.xml);
    return this.http
      .post<any>(`${this.baseUrl}/${id}/external-carta-porte`, form)
      .pipe(map((response) => normalizeShipping(response?.data ?? response)));
  }

  externalCartaPorteUrl(id: string, kind: 'pdf' | 'xml'): Observable<string> {
    return this.http
      .get<{ url: string }>(`${this.baseUrl}/${id}/external-carta-porte/${kind}`)
      .pipe(map((response) => response.url));
  }

  removeExternalCartaPorte(id: string, kind: 'pdf' | 'xml'): Observable<Shipping> {
    return this.http
      .delete<any>(`${this.baseUrl}/${id}/external-carta-porte/${kind}`)
      .pipe(map((response) => normalizeShipping(response?.data ?? response)));
  }

  downloadCartaPortePdf(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${id}/carta-porte/pdf`, { responseType: 'blob' });
  }

  updateCrew(
    id: string,
    driverId: string,
    truckId: string,
  ): Observable<{ shipping: Shipping; message?: string }> {
    return this.http.patch<any>(`${this.baseUrl}/${id}/crew`, {
      driver_id: driverId,
      truck_id: truckId,
    }).pipe(
      map((response) => ({
        shipping: normalizeShipping(response?.data ?? response),
        message: response?.message,
      })),
    );
  }

  updateStatus(id: string, status: ShippingStatus | string): Observable<{ shipping: Shipping; message?: string }> {
    return this.http.patch<any>(`${this.baseUrl}/${id}/status`, { status }).pipe(
      map((response) => ({
        shipping: normalizeShipping(response?.data ?? response),
        message: response?.message,
      }))
    );
  }

  private normalizeList(response: any, params?: ShippingQueryParams): ShippingListResponse {
    const defaultLimit = params?.limit ?? 100;

    if (Array.isArray(response)) {
      return {
        data: response.map((item) => normalizeShipping(item)),
        total: response.length,
        page: 1,
        limit: defaultLimit,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      };
    }

    const data = (response?.data ?? []).map((item: unknown) => normalizeShipping(item));
    const page = Number(response?.page) || params?.page || 1;
    const limit = Number(response?.limit) || params?.limit || defaultLimit;
    const total = Number(response?.total) || data.length;
    const totalPages =
      Number(response?.totalPages) || (total > 0 ? Math.ceil(total / limit) : 1);

    return {
      data,
      total,
      page,
      limit,
      totalPages,
      hasNext: response?.hasNext ?? page < totalPages,
      hasPrev: response?.hasPrev ?? page > 1,
    };
  }
}
