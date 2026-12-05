import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CreatePlannerShipmentPayload,
  PlannerPlacementUpdate,
  PlannerShipmentCard,
  PlannerWeek,
  UpdatePlannerShipmentPayload,
} from '../models/planner.model';

@Injectable({ providedIn: 'root' })
export class PlannerService {
  private readonly api = `${environment.api}/tenant/planner`;

  constructor(private readonly http: HttpClient) {}

  getWeek(from: string, billingBranchId?: string | null): Observable<PlannerWeek> {
    let params = new HttpParams().set('from', from);
    if (billingBranchId) params = params.set('billing_branch_id', billingBranchId);
    return this.http.get<PlannerWeek>(`${this.api}/week`, { params });
  }

  savePlacements(placements: PlannerPlacementUpdate[]): Observable<{ updated: number }> {
    return this.http.patch<{ updated: number }>(`${this.api}/placements`, { placements });
  }

  createShipment(payload: CreatePlannerShipmentPayload): Observable<PlannerShipmentCard> {
    return this.http.post<PlannerShipmentCard>(`${this.api}/shipments`, payload);
  }

  updateShipment(id: string, payload: UpdatePlannerShipmentPayload): Observable<PlannerShipmentCard> {
    return this.http.patch<PlannerShipmentCard>(`${this.api}/shipments/${id}`, payload);
  }

  deleteShipment(id: string): Observable<{ deleted: true }> {
    return this.http.delete<{ deleted: true }>(`${this.api}/shipments/${id}`);
  }
}
