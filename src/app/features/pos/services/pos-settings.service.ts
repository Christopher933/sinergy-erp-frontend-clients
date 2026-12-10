import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface PosSettings {
  /** Pesar en el punto de venta los productos que "se pueden pesar". */
  weigh_enabled: boolean;
}

/**
 * Configuración › Punto de venta de la organización. La leen el POS (abrir "Pesar"),
 * el producto (pestaña Punto de venta) y Configurar impresora (pestaña Báscula).
 */
@Injectable({ providedIn: 'root' })
export class PosSettingsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.api}/tenant/pos-settings`;
  private loading: Promise<PosSettings> | null = null;

  readonly settings = signal<PosSettings>({ weigh_enabled: false });
  readonly weighEnabled = computed(() => this.settings().weigh_enabled);

  /** Carga una vez por sesión (force para volver a leer). */
  load(force = false): Promise<PosSettings> {
    if (this.loading && !force) return this.loading;
    this.loading = firstValueFrom(this.http.get<PosSettings>(this.url))
      .then((value) => {
        const next = { weigh_enabled: !!value?.weigh_enabled };
        this.settings.set(next);
        return next;
      })
      .catch(() => {
        this.loading = null;
        return this.settings();
      });
    return this.loading;
  }

  async update(patch: Partial<PosSettings>): Promise<PosSettings> {
    const value = await firstValueFrom(this.http.put<PosSettings>(this.url, patch));
    const next = { weigh_enabled: !!value?.weigh_enabled };
    this.settings.set(next);
    return next;
  }
}
