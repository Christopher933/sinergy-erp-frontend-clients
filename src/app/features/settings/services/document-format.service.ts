import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { DocumentFormats, FormatOptions } from '../models/document-format.model';

interface FormatPayload {
  format: string;
  options: FormatOptions;
}

@Injectable({ providedIn: 'root' })
export class DocumentFormatService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/document-formats`;

  list(): Observable<DocumentFormats> {
    return this.http.get<DocumentFormats>(this.api);
  }

  save(issuerId: string, document: string, payload: FormatPayload): Observable<DocumentFormats> {
    return this.http.put<DocumentFormats>(`${this.api}/${issuerId}/${document}`, payload);
  }

  /** PDF de muestra con lo que hay en pantalla, sin guardar. */
  previewUrl(issuerId: string, document: string, payload: FormatPayload): Observable<string> {
    return this.http
      .post(`${this.api}/${issuerId}/${document}/preview`, payload, { responseType: 'blob' })
      .pipe(map((blob) => URL.createObjectURL(blob)));
  }
}
