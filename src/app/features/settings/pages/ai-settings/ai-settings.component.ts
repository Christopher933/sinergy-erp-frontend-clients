import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AiService, AiSettings } from '../../../../core/services/ai.service';

/** Quien entra a Configuración puede cambiarla (igual que Configuración › Punto de venta). */
export const AI_SETTINGS_PERMISSIONS = {
  read: 'settings:ViewMenu',
  update: 'settings:ViewMenu',
} as const;

/**
 * Configuración › Inteligencia artificial: cada organización elige su proveedor, pone su llave
 * (se guarda cifrada) y el modelo. Las funciones con IA (leer licencia del chofer…) la usan.
 */
@Component({
  selector: 'app-ai-settings',
  standalone: true,
  imports: [RouterLink, DatePipe],
  templateUrl: './ai-settings.component.html',
  styleUrl: './ai-settings.component.scss',
})
export class AiSettingsComponent implements OnInit {
  private readonly ai = inject(AiService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly testing = signal(false);
  readonly confirmRemove = signal(false);
  readonly showKey = signal(false);
  readonly canEdit = signal(this.auth.hasPermission(AI_SETTINGS_PERMISSIONS.update));

  readonly settings = signal<AiSettings | null>(null);
  readonly provider = signal('');
  readonly model = signal('');
  readonly apiKey = signal('');
  readonly enabled = signal(true);

  readonly providers = computed(() => this.settings()?.providers ?? []);
  readonly features = computed(() => this.settings()?.features ?? []);
  readonly selectedProvider = computed(() => this.providers().find((p) => p.code === this.provider()) ?? null);
  /** La llave guardada sirve solo si no cambió de proveedor. */
  readonly keepsSavedKey = computed(() => {
    const saved = this.settings();
    return !!saved?.has_key && saved.provider === this.provider();
  });
  readonly configured = computed(() => !!this.settings()?.has_key);

  async ngOnInit(): Promise<void> {
    try {
      this.apply(await firstValueFrom(this.ai.getSettings()));
    } catch {
      this.toast.error('No se pudo cargar la configuración de IA');
    } finally {
      this.loading.set(false);
    }
  }

  selectProvider(code: string): void {
    this.provider.set(code);
    const option = this.providers().find((p) => p.code === code);
    if (option && !option.models.some((m) => m.id === this.model())) this.model.set(option.default_model);
  }

  async save(): Promise<void> {
    if (!this.canEdit() || this.saving()) return;
    const key = this.apiKey().trim();
    if (!this.provider()) {
      this.toast.warning('Elige el proveedor de IA');
      return;
    }
    if (!key && !this.keepsSavedKey()) {
      this.toast.warning('Escribe la API key');
      return;
    }
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(
        this.ai.saveSettings({
          provider: this.provider(),
          api_key: key || undefined,
          model: this.model() || undefined,
          is_enabled: this.enabled(),
        }),
      );
      this.apply(saved);
      this.toast.success('Configuración de IA guardada');
      if (key) void this.test(true);
    } catch (error: any) {
      this.toast.error(this.errorText(error, 'No se pudo guardar'));
    } finally {
      this.saving.set(false);
    }
  }

  async test(afterSave = false): Promise<void> {
    if (this.testing() || !this.configured()) return;
    this.testing.set(true);
    try {
      await firstValueFrom(this.ai.test());
      this.apply(await firstValueFrom(this.ai.getSettings()));
      this.toast.success(afterSave ? 'La llave funciona' : 'Conexión correcta: la IA responde');
    } catch (error: any) {
      this.toast.error(this.errorText(error, 'No se pudo conectar con la IA'));
    } finally {
      this.testing.set(false);
    }
  }

  async remove(): Promise<void> {
    if (!this.canEdit() || this.saving()) return;
    this.saving.set(true);
    try {
      this.apply(await firstValueFrom(this.ai.removeSettings()));
      this.confirmRemove.set(false);
      this.toast.success('Se quitó la IA de la empresa');
    } catch (error: any) {
      this.toast.error(this.errorText(error, 'No se pudo quitar'));
    } finally {
      this.saving.set(false);
    }
  }

  private apply(value: AiSettings): void {
    this.settings.set(value);
    const provider = value.provider ?? value.providers[0]?.code ?? '';
    this.provider.set(provider);
    const option = value.providers.find((p) => p.code === provider);
    this.model.set(value.model ?? option?.default_model ?? '');
    this.enabled.set(value.has_key ? value.is_enabled : true);
    this.apiKey.set('');
    this.showKey.set(false);
  }

  private errorText(error: any, fallback: string): string {
    const message = error?.error?.message;
    return Array.isArray(message) ? message[0] : message || fallback;
  }
}
