import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, RefreshCw, Scale, CircleAlert } from 'lucide-angular';
import {
  POS_SCALE_BAUD_RATES,
  POS_SCALE_COMMANDS,
  POS_SCALE_MODELS,
  PosScaleModel,
  PosScaleService,
  PosScaleSettings,
  PosScaleTransport,
  hasWebSerial,
} from '../../services/pos-scale.service';

/** Pestaña "Báscula" de Configurar impresora: modelo, puerto COM y prueba de lectura. */
@Component({
  selector: 'app-pos-scale-settings',
  standalone: true,
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './pos-scale-settings.component.html',
  styleUrl: './pos-scale-settings.component.scss',
})
export class PosScaleSettingsComponent implements OnDestroy {
  readonly scale = inject(PosScaleService);

  readonly RefreshCw = RefreshCw;
  readonly Scale = Scale;
  readonly CircleAlert = CircleAlert;
  readonly models = POS_SCALE_MODELS;
  readonly bauds = POS_SCALE_BAUD_RATES;
  readonly commands = POS_SCALE_COMMANDS;
  /** Este Chrome puede leer el puerto directo (Web Serial). */
  readonly webSerialAvailable = hasWebSerial();

  readonly ports = signal<string[]>([]);
  readonly loadingPorts = signal(false);
  readonly portsError = signal<string | null>(null);
  readonly testing = signal(false);

  constructor() {
    void this.detectPorts();
  }

  ngOnDestroy(): void {
    if (this.testing()) void this.scale.stop();
  }

  /** Puerto escrito a mano (COM3…), por si QZ no lista los puertos. */
  readonly manualPort = signal(false);

  setManualPort(value: string): void {
    const port = (value || '').trim().toUpperCase();
    this.update({ port: /^\d+$/.test(port) ? `COM${port}` : port });
  }

  async detectPorts(): Promise<void> {
    this.loadingPorts.set(true);
    this.portsError.set(null);
    try {
      this.ports.set(await this.scale.listPorts());
    } catch (err) {
      this.portsError.set(err instanceof Error ? err.message : 'No se pudo conectar con QZ Tray.');
    } finally {
      this.loadingPorts.set(false);
    }
  }

  update(patch: Partial<PosScaleSettings>): void {
    this.scale.saveSettings({ ...this.scale.settings(), ...patch });
  }

  /** Al cambiar de modelo se ponen sus valores de fábrica (velocidad y comando). */
  setModel(model: PosScaleModel): void {
    const preset = this.models.find((m) => m.id === model);
    this.update({ model, ...(preset?.defaults ?? {}) });
  }

  async toggleTest(): Promise<void> {
    if (this.testing()) {
      this.testing.set(false);
      await this.scale.stop();
      return;
    }
    this.testing.set(true);
    await this.scale.start();
  }

  async setTransport(transport: PosScaleTransport): Promise<void> {
    if (this.testing()) {
      this.testing.set(false);
      await this.scale.stop();
    }
    // Al cambiar de conexión se vuelve a elegir el puerto (son listas distintas).
    this.update({ transport, port: '', webPortVendor: undefined, webPortProduct: undefined });
    if (transport === 'qz') void this.detectPorts();
  }

  async chooseChromePort(): Promise<void> {
    await this.scale.chooseWebSerialPort();
  }

  /** Ya se corrió "Detectar automáticamente" (para mostrar su resultado). */
  readonly detectRan = signal(false);

  /** Prueba velocidades y tipos de lectura; si encuentra peso deja la prueba corriendo. */
  async autoDetect(): Promise<void> {
    if (this.scale.detecting()) {
      this.scale.stopDetect();
      return;
    }
    if (this.testing()) {
      this.testing.set(false);
      await this.scale.stop();
    }
    this.detectRan.set(true);
    const found = await this.scale.autoDetect();
    if (found) {
      this.testing.set(true);
      await this.scale.start();
    }
  }

  formatKg(value: number | null): string {
    return value === null ? '—' : value.toFixed(3);
  }
}
