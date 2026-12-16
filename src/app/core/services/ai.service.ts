import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AiProviderField {
  key: 'api_key';
  label: string;
  placeholder: string;
  secret: boolean;
  help: string;
}

export interface AiProviderOption {
  code: string;
  label: string;
  description: string;
  fields: AiProviderField[];
  models: { id: string; label: string }[];
  default_model: string;
  key_url: string;
}

export interface AiSettings {
  provider: string | null;
  model: string | null;
  is_enabled: boolean;
  has_key: boolean;
  /** Últimos 4 de la llave («…abcd»); la llave nunca llega a la pantalla. */
  key_hint: string | null;
  last_tested_at: string | null;
  updated_at: string | null;
  provider_label: string | null;
  providers: AiProviderOption[];
  features: { code: string; label: string; description: string }[];
}

export interface DriverLicenseReading {
  is_license: boolean;
  first_name: string | null;
  last_name: string | null;
  license_number: string | null;
  license_type: string | null;
  is_federal: boolean;
  issuer: string | null;
  /** AAAA-MM-DD */
  expiry_date: string | null;
  is_expired: boolean;
  curp: string | null;
  rfc: string | null;
  /** RFC sin homoclave (10) sacado del CURP. */
  rfc_prefix: string | null;
}

/** IA de la organización (Configuración › Inteligencia artificial) y funciones que la usan. */
@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.api}/tenant/ai`;

  getSettings(): Observable<AiSettings> {
    return this.http.get<AiSettings>(`${this.url}/settings`);
  }

  saveSettings(body: { provider: string; api_key?: string; model?: string; is_enabled?: boolean }): Observable<AiSettings> {
    return this.http.put<AiSettings>(`${this.url}/settings`, body);
  }

  removeSettings(): Observable<AiSettings> {
    return this.http.delete<AiSettings>(`${this.url}/settings`);
  }

  test(): Observable<{ ok: boolean; model: string }> {
    return this.http.post<{ ok: boolean; model: string }>(`${this.url}/settings/test`, {});
  }

  readDriverLicense(image: Blob, fileName = 'licencia.jpg'): Observable<DriverLicenseReading> {
    const form = new FormData();
    form.append('file', image, fileName);
    return this.http.post<DriverLicenseReading>(`${this.url}/driver-license/read`, form);
  }
}
