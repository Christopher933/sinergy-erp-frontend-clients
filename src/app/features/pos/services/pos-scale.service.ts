import { Injectable, inject, signal } from '@angular/core';
import { PosReceiptPrintService } from './pos-receipt-print.service';

/** Modelos de báscula soportados. Cada uno trae su configuración de puerto por defecto. */
export type PosScaleModel = 'rhino-bar-8rs' | 'generic';

/** Qué se le manda a la báscula para pedir el peso ('none' = la báscula manda sola). */
export type PosScaleCommand = 'none' | 'P' | 'W' | 'ENQ';

export interface PosScaleSettings {
  enabled: boolean;
  model: PosScaleModel;
  port: string;
  baudRate: number;
  command: PosScaleCommand;
}

export const POS_SCALE_MODELS: {
  id: PosScaleModel;
  label: string;
  defaults: Pick<PosScaleSettings, 'baudRate' | 'command'>;
}[] = [
  { id: 'rhino-bar-8rs', label: 'Rhino BAR-8RS', defaults: { baudRate: 9600, command: 'P' } },
  { id: 'generic', label: 'Otra (RS-232 / USB-COM)', defaults: { baudRate: 9600, command: 'none' } },
];

export const POS_SCALE_BAUD_RATES = [1200, 2400, 4800, 9600, 19200] as const;

export const POS_SCALE_COMMANDS: { id: PosScaleCommand; label: string }[] = [
  { id: 'P', label: 'Pedir peso con "P"' },
  { id: 'W', label: 'Pedir peso con "W"' },
  { id: 'ENQ', label: 'Pedir peso con ENQ' },
  { id: 'none', label: 'La báscula manda el peso sola' },
];

const LS_SCALE = 'pos_scale_settings';
const POLL_MS = 350;
const STABLE_READINGS = 3;

const DEFAULT_SETTINGS: PosScaleSettings = {
  enabled: false,
  model: 'rhino-bar-8rs',
  port: '',
  baudRate: 9600,
  command: 'P',
};

/** Unidades que se venden por peso (al agregarlas se abre "Pesar"). */
const WEIGHT_UOM_RE = /\b(kg|kgs|kilo|kilos|kilogramo|kilogramos)\b/i;

export function isWeightUom(uomName: string | null | undefined): boolean {
  return WEIGHT_UOM_RE.test(String(uomName ?? ''));
}

/**
 * Peso en kg del texto que manda la báscula. Toma el último número
 * ("ST,GS,  1.234kg", " 001.234", "1,234 kg"). Gramos sin decimales se pasan a kg.
 */
export function parseScaleWeight(raw: string): number | null {
  const text = String(raw ?? '');
  const matches = [...text.matchAll(/(\d+(?:[.,]\d{1,4})?)\s*(kg|g|lb)?/gi)];
  if (!matches.length) return null;
  const last = matches[matches.length - 1];
  let value = Number(last[1].replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const unit = (last[2] ?? '').toLowerCase();
  const hasDecimals = /[.,]/.test(last[1]);
  if (unit === 'g' || (!unit && !hasDecimals && value > 100)) value = value / 1000;
  if (unit === 'lb') value = value * 0.45359237;
  return Math.round(Math.max(0, value) * 1000) / 1000;
}

type QzSerialEvent = { portName?: string; output?: string; type?: string; exception?: string };

type QzSerial = {
  findPorts: () => Promise<string[]>;
  setSerialCallbacks: (cb: (event: QzSerialEvent) => void) => void;
  openPort: (port: string, options: Record<string, unknown>) => Promise<void>;
  sendData: (port: string, data: string | { data: string; type: string }) => Promise<void>;
  closePort: (port: string) => Promise<void>;
};

/**
 * Báscula conectada a la PC (puerto COM) leída con QZ Tray, igual que la impresora.
 * La configuración es por computadora: cada caja puede tener su báscula o ninguna.
 */
/** Espera máxima a QZ Tray (conectar, listar puertos, abrir puerto). */
const QZ_TIMEOUT_MS = 15000;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

@Injectable({ providedIn: 'root' })
export class PosScaleService {
  private readonly print = inject(PosReceiptPrintService);

  readonly settings = signal<PosScaleSettings>(this.readSettings());
  /** Peso actual en kg (null = sin lectura todavía). */
  readonly weight = signal<number | null>(null);
  /** El peso no cambió en las últimas lecturas. */
  readonly stable = signal(false);
  readonly reading = signal(false);
  readonly error = signal<string | null>(null);
  /** Último texto crudo recibido (para probar la báscula en configuración). */
  readonly lastRaw = signal('');

  private openPortName: string | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private buffer = '';
  private recent: number[] = [];

  isReady(): boolean {
    const s = this.settings();
    return s.enabled && !!s.port;
  }

  saveSettings(next: PosScaleSettings): void {
    this.settings.set(next);
    localStorage.setItem(LS_SCALE, JSON.stringify(next));
  }

  /**
   * Puertos COM de esta PC. Con límite de tiempo: si QZ Tray no contesta (cerrado, o esperando
   * que alguien pulse "Allow" en su ventana) no se queda dando vueltas.
   */
  async listPorts(): Promise<string[]> {
    return withTimeout(
      (async () => (await this.serial()).findPorts())(),
      QZ_TIMEOUT_MS,
      'QZ Tray no respondió. Revisa que esté abierto (ícono junto al reloj) y, si salió una ventana de QZ pidiendo permiso, pulsa "Allow". También puedes escribir el puerto a mano.',
    );
  }

  /** Abre el puerto y empieza a leer el peso. */
  async start(): Promise<void> {
    const s = this.settings();
    if (!s.port) {
      this.error.set('Elige el puerto de la báscula en Configurar impresora › Báscula.');
      return;
    }
    await this.stop();
    this.error.set(null);
    this.weight.set(null);
    this.stable.set(false);
    this.lastRaw.set('');
    this.recent = [];
    this.buffer = '';
    this.reading.set(true);
    try {
      const serial = await this.serial();
      serial.setSerialCallbacks((event) => this.onSerial(event));
      await withTimeout(
        serial.openPort(s.port, {
          baudRate: s.baudRate,
          dataBits: 8,
          stopBits: 1,
          parity: 'NONE',
          flowControl: 'NONE',
        }),
        QZ_TIMEOUT_MS,
        `No se pudo abrir ${s.port}: QZ Tray no respondió. Revisa el puerto y que QZ Tray esté abierto.`,
      );
      this.openPortName = s.port;
      if (s.command !== 'none') {
        const payload = this.commandPayload(s.command);
        const send = () => void serial.sendData(s.port, payload).catch(() => undefined);
        send();
        this.pollTimer = setInterval(send, POLL_MS);
      }
    } catch (err) {
      this.reading.set(false);
      this.error.set(this.describeError(err));
    }
  }

  async stop(): Promise<void> {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    const port = this.openPortName;
    this.openPortName = null;
    this.reading.set(false);
    if (port) {
      try {
        const serial = await this.serial();
        await serial.closePort(port);
      } catch {
        // Ya estaba cerrado.
      }
    }
  }

  private onSerial(event: QzSerialEvent): void {
    if (event.type === 'ERROR') {
      this.error.set(event.exception || 'La báscula dejó de responder.');
      return;
    }
    const chunk = event.output ?? '';
    if (!chunk) return;
    this.buffer = (this.buffer + chunk).slice(-160);
    this.lastRaw.set(this.buffer.replace(/[\x00-\x1f]+/g, ' ').trim().slice(-60));
    // Se toma la última lectura completa (termina en salto de línea / ETX); si no hay, todo el texto.
    const parts = this.buffer.split(/[\r\n\x02\x03]+/);
    const complete = parts.slice(0, -1).filter((part) => part.trim());
    const source = complete.length ? complete[complete.length - 1] : parts[parts.length - 1] ?? '';
    const value = parseScaleWeight(source);
    if (value === null) return;
    this.error.set(null);
    this.weight.set(value);
    this.recent = [...this.recent, value].slice(-STABLE_READINGS);
    this.stable.set(this.recent.length === STABLE_READINGS && this.recent.every((v) => v === value));
  }

  private commandPayload(command: PosScaleCommand): string | { data: string; type: string } {
    if (command === 'ENQ') return { data: '05', type: 'HEX' };
    return command;
  }

  private async serial(): Promise<QzSerial> {
    const qz = (await withTimeout(
      this.print.connectedQz(),
      QZ_TIMEOUT_MS,
      'No hay conexión con QZ Tray. Ábrelo en esta PC.',
    )) as { serial?: QzSerial };
    if (!qz?.serial) throw new Error('Esta versión de QZ Tray no lee básculas. Actualiza QZ Tray.');
    return qz.serial;
  }

  private describeError(err: unknown): string {
    const message = err instanceof Error ? err.message : String(err ?? '');
    if (/access denied|in use|busy|ocupado/i.test(message)) {
      return 'El puerto está ocupado por otro programa. Ciérralo e intenta de nuevo.';
    }
    if (/not found|no such|does not exist/i.test(message)) {
      return 'No se encontró el puerto. Revisa el cable de la báscula.';
    }
    if (/no respondió|no hay conexión/i.test(message)) return message;
    if (/connect|websocket|qz/i.test(message)) return 'No hay conexión con QZ Tray. Ábrelo en esta PC.';
    return message || 'No se pudo leer la báscula.';
  }

  private readSettings(): PosScaleSettings {
    try {
      const raw = localStorage.getItem(LS_SCALE);
      return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<PosScaleSettings>) } : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
}
