import { Injectable, inject, signal } from '@angular/core';
import { PosReceiptPrintService } from './pos-receipt-print.service';

/** Modelos de báscula soportados. Cada uno trae su configuración de puerto por defecto. */
export type PosScaleModel = 'rhino-bar-8rs' | 'generic';

/** Qué se le manda a la báscula para pedir el peso ('none' = la báscula manda sola). */
export type PosScaleCommand =
  | 'none'
  | 'P'
  | 'PCR'
  | 'W'
  | 'WCR'
  | 'ENQ'
  | 'ENQDC1'
  | 'DC1'
  | 'R'
  | 'S'
  | 'SI'
  | 'DOLLAR';

/** Cómo se lee el puerto: QZ Tray (igual que la impresora) o directo en Chrome (Web Serial, sin QZ). */
export type PosScaleTransport = 'qz' | 'webserial';

export interface PosScaleSettings {
  enabled: boolean;
  model: PosScaleModel;
  port: string;
  baudRate: number;
  command: PosScaleCommand;
  transport: PosScaleTransport;
  /** Puerto elegido en Chrome (Web Serial): se reconoce por el id USB del adaptador. */
  webPortVendor?: number;
  webPortProduct?: number;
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
  { id: 'PCR', label: 'Pedir peso con "P" + Enter' },
  { id: 'W', label: 'Pedir peso con "W"' },
  { id: 'WCR', label: 'Pedir peso con "W" + Enter' },
  { id: 'ENQ', label: 'Pedir peso con ENQ' },
  { id: 'ENQDC1', label: 'Pedir peso con ENQ + DC1 (tipo CAS)' },
  { id: 'DC1', label: 'Pedir peso con DC1' },
  { id: 'R', label: 'Pedir peso con "R"' },
  { id: 'S', label: 'Pedir peso con "S" + Enter' },
  { id: 'SI', label: 'Pedir peso con "SI" + Enter' },
  { id: 'DOLLAR', label: 'Pedir peso con "$"' },
  { id: 'none', label: 'La báscula manda el peso sola' },
];

const LS_SCALE = 'pos_scale_settings';
/** Orden de prueba de "Detectar automáticamente": primero lo más común en básculas de mostrador. */
const DETECT_BAUDS = [9600, 2400, 4800, 19200, 1200];
const DETECT_COMMANDS: PosScaleCommand[] = ['none', 'P', 'PCR', 'W', 'WCR', 'ENQ', 'ENQDC1', 'DC1', 'R', 'S', 'SI', 'DOLLAR'];
const DETECT_WAIT_MS = 750;
const POLL_MS = 350;
const STABLE_READINGS = 3;

const DEFAULT_SETTINGS: PosScaleSettings = {
  enabled: false,
  model: 'rhino-bar-8rs',
  port: '',
  baudRate: 9600,
  command: 'P',
  transport: 'qz',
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

type WebSerialPort = {
  open: (options: Record<string, unknown>) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  getInfo: () => { usbVendorId?: number; usbProductId?: number };
  setSignals?: (signals: Record<string, boolean>) => Promise<void>;
};

type WebSerialApi = {
  requestPort: (options?: Record<string, unknown>) => Promise<WebSerialPort>;
  getPorts: () => Promise<WebSerialPort[]>;
};

function webSerialApi(): WebSerialApi | null {
  return ((navigator as unknown as { serial?: WebSerialApi }).serial ?? null) as WebSerialApi | null;
}

/** Chrome 89+ en HTTPS: puede leer el puerto COM sin QZ Tray. */
export function hasWebSerial(): boolean {
  return !!webSerialApi();
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-f]/gi, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

type SerialPayload = string | { data: string; type: string };

type QzSerial = {
  findPorts: () => Promise<string[]>;
  setSerialCallbacks: (cb: (event: QzSerialEvent) => void) => void;
  openPort: (port: string, options: Record<string, unknown>) => Promise<void>;
  sendData: (port: string, data: SerialPayload) => Promise<void>;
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
  /** "Detectar automáticamente": texto de avance ("9600 · P…") o null si no está corriendo. */
  readonly detecting = signal<string | null>(null);
  private cancelDetect = false;

  private openPortName: string | null = null;
  private qzSerial: QzSerial | null = null;
  private webPort: WebSerialPort | null = null;
  private webReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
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
    this.resetReading();
    this.reading.set(true);
    try {
      await this.openTransport(s.baudRate);
      if (s.command !== 'none') {
        const send = () => void this.sendCommand(s.command);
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
    this.reading.set(false);
    await this.closeTransport();
  }

  /**
   * Chrome muestra su lista de puertos y la persona elige la báscula (USB-SERIAL CH340…).
   * Chrome recuerda el permiso para este sitio: después ya no pregunta.
   */
  async chooseWebSerialPort(): Promise<boolean> {
    const api = webSerialApi();
    if (!api) {
      this.error.set('Este Chrome no permite conectar puertos directo. Usa QZ Tray.');
      return false;
    }
    try {
      const port = await api.requestPort();
      const info = port.getInfo();
      const id = info.usbVendorId
        ? `USB ${info.usbVendorId.toString(16).padStart(4, '0')}:${(info.usbProductId ?? 0).toString(16).padStart(4, '0')}`
        : 'Puerto de Chrome';
      this.saveSettings({
        ...this.settings(),
        transport: 'webserial',
        port: id,
        webPortVendor: info.usbVendorId,
        webPortProduct: info.usbProductId,
      });
      this.error.set(null);
      return true;
    } catch {
      // Cerró la lista sin elegir.
      return false;
    }
  }

  /**
   * Prueba velocidades y tipos de lectura en el puerto elegido hasta que llega un peso.
   * Guarda la combinación que funcionó. Devuelve true si encontró peso.
   */
  async autoDetect(): Promise<boolean> {
    const port = this.settings().port;
    if (!port) {
      this.error.set('Elige primero el puerto de la báscula.');
      return false;
    }
    await this.stop();
    this.cancelDetect = false;
    this.error.set(null);
    let rawOnly: Pick<PosScaleSettings, 'baudRate' | 'command'> | null = null;
    try {
      const total = DETECT_BAUDS.length * DETECT_COMMANDS.length;
      let step = 0;
      for (const baudRate of DETECT_BAUDS) {
        if (this.cancelDetect) break;
        this.detecting.set(`${baudRate}…`);
        await this.openTransport(baudRate);
        try {
          for (const command of DETECT_COMMANDS) {
            if (this.cancelDetect) break;
            step += 1;
            this.detecting.set(
              `${step} de ${total}: ${baudRate} · ${POS_SCALE_COMMANDS.find((c) => c.id === command)?.label ?? command}`,
            );
            this.resetReading();
            const deadline = Date.now() + DETECT_WAIT_MS;
            while (Date.now() < deadline && this.weight() === null) {
              if (command !== 'none') await this.sendCommand(command);
              await new Promise((resolve) => setTimeout(resolve, POLL_MS));
            }
            if (this.weight() !== null) {
              this.saveSettings({ ...this.settings(), baudRate, command });
              return true;
            }
            if (this.lastRaw() && !rawOnly) rawOnly = { baudRate, command };
          }
        } finally {
          await this.closeTransport();
        }
      }
      if (rawOnly) {
        // Llegó texto pero no se entendió el peso: se deja esa combinación para revisar el texto.
        this.saveSettings({ ...this.settings(), ...rawOnly });
        this.error.set('La báscula manda datos pero no se reconoce el peso. Toca "Probar báscula" y manda foto del texto.');
      } else if (!this.cancelDetect) {
        this.error.set(
          this.settings().transport === 'qz'
            ? 'No llegó nada de la báscula por QZ Tray. Prueba Conexión "Directo en Chrome": si tampoco llega nada, la báscula no está mandando el peso y hay que pedir a Rhino el protocolo.'
            : 'No llegó nada de la báscula, tampoco directo en Chrome. El cable y el puerto responden, pero la báscula no manda el peso: hay que pedir a Rhino el protocolo o cómo activar la salida a PC.',
        );
      }
      return false;
    } catch (err) {
      this.error.set(this.describeError(err));
      return false;
    } finally {
      this.detecting.set(null);
    }
  }

  stopDetect(): void {
    this.cancelDetect = true;
  }

  private resetReading(): void {
    this.weight.set(null);
    this.stable.set(false);
    this.lastRaw.set('');
    this.recent = [];
    this.buffer = '';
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

  /** Manda la petición de peso. ENQ + DC1 es el saludo tipo CAS: ENQ, la báscula contesta ACK, luego DC1. */
  private async sendCommand(command: PosScaleCommand): Promise<void> {
    const hex = (data: string) => ({ data, type: 'HEX' });
    const payloads: Record<Exclude<PosScaleCommand, 'none'>, SerialPayload[]> = {
      P: ['P'],
      PCR: ['P\r'],
      W: ['W'],
      WCR: ['W\r'],
      ENQ: [hex('05')],
      ENQDC1: [hex('05'), hex('11')],
      DC1: [hex('11')],
      R: ['R'],
      S: ['S\r\n'],
      SI: ['SI\r\n'],
      DOLLAR: ['$'],
    };
    if (command === 'none') return;
    const parts = payloads[command] ?? [command];
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) await new Promise((resolve) => setTimeout(resolve, 120));
      await this.transportSend(parts[i]).catch(() => undefined);
    }
  }

  /** Abre el puerto con la conexión elegida (QZ Tray o Chrome) a la velocidad dada. */
  private async openTransport(baudRate: number): Promise<void> {
    const s = this.settings();
    if (s.transport === 'webserial') {
      const port = await this.findWebPort();
      await port.open({ baudRate, dataBits: 8, stopBits: 1, parity: 'none', flowControl: 'none', bufferSize: 1024 });
      // Algunas básculas USB solo mandan con DTR/RTS encendidos.
      await port.setSignals?.({ dataTerminalReady: true, requestToSend: true }).catch(() => undefined);
      this.webPort = port;
      void this.readWebLoop(port);
      return;
    }
    const serial = await this.serial();
    this.qzSerial = serial;
    serial.setSerialCallbacks((event) => this.onSerial(event));
    await withTimeout(
      serial.openPort(s.port, {
        baudRate,
        dataBits: 8,
        stopBits: 1,
        parity: 'NONE',
        flowControl: 'NONE',
        // rx vacío = QZ entrega los datos tal cual llegan. Sin rx, QZ espera STX (0x02) … CR y
        // descarta todo lo de básculas que no mandan STX.
        rx: {},
      }),
      QZ_TIMEOUT_MS,
      `No se pudo abrir ${s.port}: QZ Tray no respondió. Revisa el puerto y que QZ Tray esté abierto.`,
    );
    this.openPortName = s.port;
  }

  private async findWebPort(): Promise<WebSerialPort> {
    const api = webSerialApi();
    if (!api) throw new Error('Este Chrome no permite conectar puertos directo. Usa QZ Tray.');
    const s = this.settings();
    const ports = await api.getPorts();
    const match =
      ports.find((p) => {
        const info = p.getInfo();
        return info.usbVendorId === s.webPortVendor && info.usbProductId === s.webPortProduct;
      }) ?? ports[0];
    if (!match) throw new Error('Toca "Elegir puerto en Chrome" y selecciona la báscula.');
    return match;
  }

  private async readWebLoop(port: WebSerialPort): Promise<void> {
    const decoder = new TextDecoder();
    while (port.readable && this.webPort === port) {
      const reader = port.readable.getReader();
      this.webReader = reader;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value?.length) this.onSerial({ output: decoder.decode(value, { stream: true }) });
        }
      } catch (err) {
        if (this.webPort === port) this.error.set(this.describeError(err));
        break;
      } finally {
        reader.releaseLock();
      }
    }
  }

  private async transportSend(part: SerialPayload): Promise<void> {
    if (this.webPort) {
      const bytes = typeof part === 'string' ? new TextEncoder().encode(part) : hexToBytes(part.data);
      const writer = this.webPort.writable?.getWriter();
      if (!writer) return;
      try {
        await writer.write(bytes);
      } finally {
        writer.releaseLock();
      }
      return;
    }
    if (this.qzSerial && this.openPortName) await this.qzSerial.sendData(this.openPortName, part);
  }

  private async closeTransport(): Promise<void> {
    const port = this.webPort;
    this.webPort = null;
    if (port) {
      try {
        await this.webReader?.cancel();
      } catch {
        // Ya estaba cerrado.
      }
      this.webReader = null;
      await new Promise((resolve) => setTimeout(resolve, 50));
      await port.close().catch(() => undefined);
    }
    const name = this.openPortName;
    this.openPortName = null;
    if (name && this.qzSerial) await this.qzSerial.closePort(name).catch(() => undefined);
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
