import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { WHATSAPP_PERMISSIONS } from '../../settings/config/whatsapp-permissions.config';
import { WhatsappService } from '../../settings/services/whatsapp.service';

/**
 * Disponibilidad de WhatsApp para el detalle del contrato.
 * Se provee en la página/modal de detalle: consulta la sesión una sola vez y
 * la comparten Pagos y Enganche. Ante 403 o sin configurar, queda oculto en silencio.
 */
@Injectable()
export class ContractWhatsappService {
  private readonly auth = inject(AuthService);
  private readonly whatsapp = inject(WhatsappService);

  private readonly allowed = signal(false);
  private readonly connected = signal(false);
  private loaded = false;

  /** true solo con permiso whatsapp:Create y la sesión conectada. */
  readonly canSend = computed(() => this.allowed() && this.connected());

  ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    const allowed = this.auth.hasPermission(WHATSAPP_PERMISSIONS.create);
    this.allowed.set(allowed);
    if (!allowed) return;
    this.whatsapp.status().subscribe({
      next: (session) => this.connected.set(session?.state === 'connected'),
      error: () => this.connected.set(false),
    });
  }
}
