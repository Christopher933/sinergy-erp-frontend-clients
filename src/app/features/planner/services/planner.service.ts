import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PlannerPlacementUpdate, PlannerWeek } from '../models/planner.model';

@Injectable({ providedIn: 'root' })
export class PlannerService {
  private readonly api = `${environment.api}/tenant/planner`;

  constructor(private readonly http: HttpClient) {}

  getWeek(from: string): Observable<PlannerWeek> {
    const params = new HttpParams().set('from', from);
    return this.http.get<PlannerWeek>(`${this.api}/week`, { params });
  }

  savePlacements(placements: PlannerPlacementUpdate[]): Observable<{ updated: number }> {
    return this.http.patch<{ updated: number }>(`${this.api}/placements`, { placements });
  }
}
