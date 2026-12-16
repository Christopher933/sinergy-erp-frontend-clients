import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PosSaleReceipt } from '../models/pos-receipt.model';
import { buildEscPosPrintLines, decodeEscPosBase64 } from '../utils/escpos-preview.util';
import { rewriteSelfInvoiceEscPos, uint8ToBase64 } from '../utils/self-invoice-escpos.util';
import { buildEscPosTicketHtml, TICKET_PRINT_WIDTH_MM } from '../utils/escpos-ticket-html.util';
import { ToastService } from '../../../core/services/toast.service';
import { PASSPRNT_PRINTER, buildPassPrntUrl, isPassPrntDevice } from '../utils/passprnt.util';
import {
  PrinterDetails,
  PrinterPrintMode,
  printerMode,
  printerModeFromName,
} from '../utils/printer-capabilities.util';

const LS_PRINTER = 'pos_printer_name';
const LS_INVOICE_PRINTER = 'pos_invoice_printer_name';
const LS_AUTO_PRINT = 'pos_auto_print_on_collect';
const LS_COPIES = 'pos_ticket_copies';
const LS_INVOICE_COPIES = 'pos_invoice_copies';
/** Script de QZ servido por Pólux (no depende de que la PC llegue al CDN); el CDN queda de respaldo. */
const QZ_SCRIPTS = ['/qz/qz-tray.js', 'https://cdn.jsdelivr.net/npm/qz-tray@2.2.4/qz-tray.js'];

/** Tiempo máximo para esperar los controladores de QZ antes de imprimir (luego decide por nombre). */
const PRINTER_DETAILS_TIMEOUT_MS = 4000;
/** Si la página sigue visible este tiempo después de abrir PassPRNT, el navegador lo bloqueó. */
const PASSPRNT_BLOCKED_CHECK_MS = 1500;
/** Copias que faltan por imprimir en PassPRNT, una por trabajo (ver `cutEach`). */
const PASSPRNT_PENDING_KEY = 'pos.passprnt.pendingCopies';
/** PassPRNT imprime un solo trabajo (≈ 8000 px de alto): más copias no caben. */
const PASSPRNT_MAX_COPIES = 3;

export const POS_TICKET_COPY_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const POS_TICKET_COPIES_MIN = 1;
export const POS_TICKET_COPIES_DEFAULT = 2;
export const POS_TICKET_COPIES_MAX = 10;

type QzSecurityApi = {
  setSignatureAlgorithm: (algorithm: string) => void;
  setCertificatePromise: (
    handler: (resolve: (cert: string) => void, reject: (error: unknown) => void) => void
  ) => void;
  setSignaturePromise: (
    handler: (toSign: string) => (resolve: (sig: string) => void, reject: (error: unknown) => void) => void
  ) => void;
};

type QzConfigOptions = {
  jobName?: string;
  units?: 'in' | 'cm' | 'mm';
  margins?: number;
  scaleContent?: boolean;
  colorType?: 'color' | 'grayscale' | 'blackwhite' | 'default';
  interpolation?: 'bicubic' | 'bilinear' | 'nearest-neighbor';
};

type QzApi = {
  websocket: {
    isActive: () => boolean;
    connect: (options?: { retries?: number; delay?: number }) => Promise<void>;
  };
  configs: { create: (printer: string, options?: QzConfigOptions) => unknown };
  printers: { find: () => Promise<string[]>; details?: () => Promise<PrinterDetails[] | PrinterDetails> };
  print: (config: unknown, data: unknown[]) => Promise<void>;
  security?: QzSecurityApi;
};

@Injectable({ providedIn: 'root' })
export class PosReceiptPrintService {
  private qzLoadPromise: Promise<QzApi> | null = null;
  private qzSecurityConfigured = false;
  /**
   * Conexión con QZ en curso (o ya hecha). QZ dice "activo" desde que el socket se está abriendo,
   * pero aún no puede recibir llamadas hasta terminar el saludo; por eso todos esperan esta promesa.
   * Sin esto, en PCs lentas salía "_qz.websocket.connection.sendData is not a function".
   */
  private qzConnectPromise: Promise<void> | null = null;
  private qzReady = false;
  /** Último error real al cargar o conectar QZ (se muestra en el aviso de "QZ no responde"). */
  lastQzError = signal<string | null>(null);
  /** Modo de impresión por nombre de impresora (de `qz.printers.details()`), para no preguntar en cada ticket. */
  private readonly printerModes = new Map<string, PrinterPrintMode>();
  private printerDetailsPromise: Promise<void> | null = null;
  private printerDetailsFailed = false;
  /** Impresoras que se imprimen como imagen (Star TSP100), detectadas por nombre o controlador. */
  readonly rasterPrinters = signal<ReadonlySet<string>>(new Set());

  private readonly toast = inject(ToastService);

  constructor(private http: HttpClient) {}

  /**
   * Celular o tableta (Android, iPhone, iPad): el ticket sale por Star PassPRNT y nunca se
   * intenta conectar QZ Tray (ahí no existe).
   */
  isPassPrntMode(): boolean {
    return isPassPrntDevice();
  }

  getPrinterName(): string {
    // En celular/tableta la única impresora es PassPRNT (no hace falta elegirla).
    if (this.isPassPrntMode()) return PASSPRNT_PRINTER;
    return localStorage.getItem(LS_PRINTER)?.trim() ?? '';
  }

  setPrinterName(name: string): void {
    this.writeStoredName(LS_PRINTER, name);
  }

  getInvoicePrinterName(): string {
    return localStorage.getItem(LS_INVOICE_PRINTER)?.trim() ?? '';
  }

  setInvoicePrinterName(name: string): void {
    this.writeStoredName(LS_INVOICE_PRINTER, name);
  }

  isAutoPrintEnabled(): boolean {
    return localStorage.getItem(LS_AUTO_PRINT) !== 'false';
  }

  setAutoPrintEnabled(enabled: boolean): void {
    localStorage.setItem(LS_AUTO_PRINT, enabled ? 'true' : 'false');
  }

  getTicketCopies(): number {
    return this.readStoredCopies(LS_COPIES);
  }

  setTicketCopies(copies: number): void {
    localStorage.setItem(LS_COPIES, String(clampTicketCopies(copies)));
  }

  getInvoiceCopies(): number {
    return this.readStoredCopies(LS_INVOICE_COPIES);
  }

  setInvoiceCopies(copies: number): void {
    localStorage.setItem(LS_INVOICE_COPIES, String(clampTicketCopies(copies)));
  }

  isQzSigningEnabled(): boolean {
    const cfg = environment.qzTray;
    return !!(cfg?.signingEnabled && cfg.certificateUrl?.trim() && cfg.signUrl?.trim());
  }

  hasPrintableReceipt(receipt: PosSaleReceipt | null | undefined): boolean {
    return !!receipt?.escpos_base64?.trim();
  }

  /**
   * Revisa si QZ Tray está instalado y abierto en esta computadora, sin imprimir nada.
   * Lo usa el menú para pedir instalarlo. Si no responde a tiempo, cuenta como no instalado.
   */
  async checkConnector(timeoutMs = 15000): Promise<boolean> {
    if (this.isPassPrntMode()) return true;
    try {
      const qz = await this.ensureQz();
      // Si no responde a tiempo, la conexión sigue en curso y la siguiente llamada la espera.
      await Promise.race([
        this.connectQz(qz),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`QZ Tray no contestó en ${timeoutMs / 1000} s`)), timeoutMs),
        ),
      ]);
      this.lastQzError.set(null);
      return qz.websocket.isActive();
    } catch (error) {
      this.lastQzError.set(describeQzError(error));
      return false;
    }
  }

  /**
   * QZ Tray ya conectado (y firmado con el mismo certificado). Lo usa la báscula para leer
   * el puerto COM: así no se instala nada aparte.
   */
  async connectedQz(): Promise<unknown> {
    this.assertQzDevice();
    const qz = await this.ensureQz();
    await this.connectQz(qz);
    return qz;
  }

  async listPrinters(): Promise<string[]> {
    if (this.isPassPrntMode()) return [PASSPRNT_PRINTER];
    const qz = await this.ensureQz();
    await this.connectQz(qz);
    const list = await qz.printers.find();
    // Controladores en segundo plano (para detectar Star TSP100 renombradas); no frena la lista.
    void this.loadPrinterDetails(qz, true);
    return list;
  }

  /** Modo con el que se imprimirá el ticket en esa impresora ('raster' = como imagen). */
  isRasterPrinter(name: string): boolean {
    const value = name?.trim() ?? '';
    return !!value && (this.rasterPrinters().has(value) || printerModeFromName(value) === 'raster');
  }

  /**
   * `cutEach`: en PassPRNT cada copia va en su propio trabajo para que salga cortada (la primera
   * ahora; las demás al regresar de PassPRNT). Sin él, las copias van seguidas y se corta solo al final.
   */
  async printReceipt(receipt: PosSaleReceipt, copies = 1, options: { cutEach?: boolean } = {}): Promise<void> {
    const base64 = receipt?.escpos_base64?.trim();
    if (!base64) {
      throw new Error('El ticket no incluye datos ESC/POS para imprimir');
    }

    const printerName = this.getPrinterName();
    if (!printerName) {
      throw new Error('Elige la impresora térmica: en POS Caja, botón de impresora arriba.');
    }

    const rewritten = rewriteSelfInvoiceEscPos(decodeEscPosBase64(base64), {
      url: receipt.self_invoice_url?.trim() || undefined,
      folio: receipt.public_invoice_code?.trim() || undefined,
    });

    if (this.isPassPrntMode()) {
      // Las copias van seguidas en un solo trabajo (PassPRNT corta solo al final).
      const count = Math.min(clampTicketCopies(copies), PASSPRNT_MAX_COPIES);
      this.setTicketCopies(clampTicketCopies(copies));
      if (options.cutEach && count > 1) {
        const single = buildEscPosTicketHtml(buildEscPosPrintLines(rewritten), { target: 'passprnt', copies: 1 });
        this.savePendingPassPrntCopies(single, count - 1);
        this.openPassPrnt(single);
        return;
      }
      // El ticket del backend no abre cajón (no trae ESC p), así que drawer queda apagado.
      this.openPassPrnt(
        buildEscPosTicketHtml(buildEscPosPrintLines(rewritten), { target: 'passprnt', copies: count }),
      );
      return;
    }

    const qz = await this.ensureQz();
    await this.connectQz(qz);
    const raster = (await this.resolvePrinterMode(qz, printerName)) === 'raster';
    // Star TSP100 y similares no entienden ESC/POS: el mismo ticket va como imagen (HTML).
    const config = raster
      ? qz.configs.create(printerName, rasterTicketConfig('Ticket'))
      : qz.configs.create(printerName);
    const payload = raster
      ? [rasterTicketData(rewritten)]
      : [
          {
            type: 'raw',
            format: 'command',
            flavor: 'base64',
            data: uint8ToBase64(rewritten),
          },
        ];

    const count = clampTicketCopies(copies);
    this.setTicketCopies(count);
    for (let i = 0; i < count; i += 1) {
      await qz.print(config, payload);
    }
  }

  /** Ticket corto de prueba (ESC/POS, o imagen en Star TSP100) en la impresora indicada; no guarda nada. */
  async printTestTicket(printerName: string): Promise<void> {
    const name = printerName?.trim();
    if (!name) throw new Error('Elige primero la impresora del ticket');
    const stamp = new Date().toLocaleString('es-MX');
    const text =
      '\x1b@' + // reinicia
      '\x1ba\x01' + // centrado
      '\x1b!\x30PRUEBA\n\x1b!\x00' +
      'Impresora de ticket\n' +
      `${name}\n` +
      `${stamp}\n` +
      '--------------------------------\n' +
      'Si lees esto, el ticket esta listo.\n' +
      '\n\n\n\n' +
      '\x1dV\x41\x03'; // corte parcial
    if (this.isPassPrntMode()) {
      this.openPassPrnt(
        buildEscPosTicketHtml(buildEscPosPrintLines(new TextEncoder().encode(text)), { target: 'passprnt' }),
      );
      return;
    }
    const qz = await this.ensureQz();
    await this.connectQz(qz);
    if ((await this.resolvePrinterMode(qz, name)) === 'raster') {
      await qz.print(qz.configs.create(name, rasterTicketConfig('Prueba ticket')), [
        rasterTicketData(new TextEncoder().encode(text)),
      ]);
      return;
    }
    await qz.print(qz.configs.create(name, { jobName: 'Prueba ticket' }), [
      { type: 'raw', format: 'command', flavor: 'plain', data: text },
    ]);
  }

  /** Hoja de prueba (HTML) en la impresora de factura; no guarda nada. */
  async printTestPage(printerName: string): Promise<void> {
    const name = printerName?.trim();
    if (!name) throw new Error('Elige primero la impresora de la factura');
    this.assertQzDevice();
    const qz = await this.ensureQz();
    await this.connectQz(qz);
    const stamp = new Date().toLocaleString('es-MX');
    const safe = name.replace(/[<>&]/g, '');
    const html =
      '<html><body style="font-family:Arial,sans-serif;padding:40px">' +
      '<h1 style="margin:0 0 8px">Prueba de impresión</h1>' +
      `<p>Impresora de factura: <b>${safe}</b></p><p>${stamp}</p>` +
      '<p>Si ves esta hoja, el PDF de la factura saldrá por aquí.</p></body></html>';
    await qz.print(qz.configs.create(name, { jobName: 'Prueba factura' }), [
      { type: 'pixel', format: 'html', flavor: 'plain', data: html },
    ]);
  }

  async printInvoicePdf(url: string, copies = POS_TICKET_COPIES_DEFAULT): Promise<void> {
    const fileUrl = url?.trim();
    if (!fileUrl) {
      throw new Error('No hay PDF de la factura');
    }
    const printerName = this.getInvoicePrinterName();
    if (!printerName) {
      throw new Error('Elige la impresora del PDF. No es la térmica del ticket.');
    }
    this.assertQzDevice();

    const qz = await this.ensureQz();
    await this.connectQz(qz);
    const config = qz.configs.create(printerName, { jobName: 'Factura' });
    const payload = [
      {
        type: 'pixel',
        format: 'pdf',
        flavor: 'file',
        data: fileUrl,
      },
    ];
    const count = clampTicketCopies(copies);
    this.setInvoiceCopies(count);
    for (let i = 0; i < count; i += 1) {
      await qz.print(config, payload);
    }
  }

  /**
   * Abre Star PassPRNT con el ticket. Chrome puede bloquear abrir otra app si el toque del
   * usuario fue hace rato (se imprime después de cobrar): si la página sigue visible, un aviso
   * con «Imprimir ticket» lo vuelve a abrir con un toque.
   */
  private openPassPrnt(html: string): void {
    const url = buildPassPrntUrl(html);
    window.location.href = url;
    setTimeout(() => {
      if (document.visibilityState !== 'visible') return;
      this.toast.warning('Toca «Imprimir ticket» para abrir Star PassPRNT.', {
        title: 'Falta abrir la impresora',
        duration: 0,
        action: {
          label: 'Imprimir ticket',
          handler: () => {
            window.location.href = url;
          },
        },
      });
    }, PASSPRNT_BLOCKED_CHECK_MS);
  }

  /**
   * Al volver de PassPRNT con éxito: si quedan copias por imprimir (cutEach), manda la siguiente
   * como trabajo aparte. Si Chrome bloquea abrir PassPRNT sin un toque, sale el aviso «Imprimir ticket».
   */
  resumePendingPassPrntCopies(): void {
    // Abrir PassPRNT solo (sin un toque) no funciona en Chrome Android: se pide un toque.
    const pending = this.readPendingPassPrntCopies();
    if (!pending || this.pendingPromptOpen) return;
    this.pendingPromptOpen = true;
    this.toast.warning('Toca para imprimir la otra copia del ticket.', {
      title: 'Falta una copia',
      duration: 0,
      action: {
        label: 'Imprimir copia',
        handler: () => {
          this.pendingPromptOpen = false;
          const current = this.readPendingPassPrntCopies();
          if (!current) return;
          if (current.remaining > 1) {
            this.savePendingPassPrntCopies(current.html, current.remaining - 1);
          } else {
            localStorage.removeItem(PASSPRNT_PENDING_KEY);
          }
          this.openPassPrnt(current.html);
        },
      },
    });
  }

  /** Mismo aviso si la pestaña no se recargó al volver de PassPRNT (solo se volvió visible). */
  watchPendingPassPrntCopies(): void {
    if (this.pendingWatch) return;
    this.pendingWatch = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        setTimeout(() => this.resumePendingPassPrntCopies(), 500);
      }
    });
  }

  private pendingPromptOpen = false;
  private pendingWatch = false;

  /** PassPRNT falló: no se mandan las copias que faltaban. */
  clearPendingPassPrntCopies(): void {
    localStorage.removeItem(PASSPRNT_PENDING_KEY);
  }

  private savePendingPassPrntCopies(html: string, remaining: number): void {
    try {
      localStorage.setItem(PASSPRNT_PENDING_KEY, JSON.stringify({ html, remaining, at: Date.now() }));
    } catch {
      // Sin espacio: solo sale la primera copia.
    }
  }

  private readPendingPassPrntCopies(): { html: string; remaining: number } | null {
    try {
      const raw = localStorage.getItem(PASSPRNT_PENDING_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { html?: string; remaining?: number; at?: number };
      // Una copia vieja (más de 5 min) ya no se imprime sola.
      if (!parsed.html || !parsed.remaining || Date.now() - Number(parsed.at ?? 0) > 5 * 60_000) {
        localStorage.removeItem(PASSPRNT_PENDING_KEY);
        return null;
      }
      return { html: parsed.html, remaining: parsed.remaining };
    } catch {
      localStorage.removeItem(PASSPRNT_PENDING_KEY);
      return null;
    }
  }

  /** QZ Tray (factura PDF, báscula) solo existe en Windows/Mac. */
  private assertQzDevice(): void {
    if (this.isPassPrntMode()) {
      throw new Error('En celular o tableta solo se imprime el ticket (Star PassPRNT). La factura PDF se imprime desde una computadora.');
    }
  }

  /**
   * 'raster' si la impresora es Star TSP100 (por nombre o por controlador), si no 'escpos'.
   * El controlador se pide a QZ una sola vez y queda en memoria; si QZ no lo da, se decide por nombre.
   */
  private async resolvePrinterMode(qz: QzApi, name: string): Promise<PrinterPrintMode> {
    if (printerModeFromName(name) === 'raster') return 'raster';
    const cached = this.printerModes.get(name);
    if (cached) return cached;
    try {
      await Promise.race([
        this.loadPrinterDetails(qz, false),
        new Promise<void>((resolve) => setTimeout(resolve, PRINTER_DETAILS_TIMEOUT_MS)),
      ]);
    } catch {
      // Sin detalles: se queda con el nombre.
    }
    return this.printerModes.get(name) ?? 'escpos';
  }

  private loadPrinterDetails(qz: QzApi, force: boolean): Promise<void> {
    if (this.printerDetailsPromise) return this.printerDetailsPromise;
    if (!force && (this.printerModes.size > 0 || this.printerDetailsFailed)) return Promise.resolve();
    const details = qz.printers.details;
    if (!details) return Promise.resolve();

    this.printerDetailsPromise = details()
      .then((result) => {
        const list = (Array.isArray(result) ? result : [result]).filter(
          (item): item is PrinterDetails => !!item?.name,
        );
        const raster = new Set<string>();
        for (const item of list) {
          const mode = printerMode(item);
          this.printerModes.set(item.name, mode);
          if (mode === 'raster') raster.add(item.name);
        }
        this.rasterPrinters.set(raster);
      })
      .catch(() => {
        // QZ viejo o sin permiso: no se vuelve a preguntar en cada ticket (se decide por nombre).
        this.printerDetailsFailed = true;
      })
      .finally(() => {
        this.printerDetailsPromise = null;
      });
    return this.printerDetailsPromise;
  }

  private writeStoredName(key: string, name: string): void {
    const value = name.trim();
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  }

  private readStoredCopies(key: string): number {
    const raw = localStorage.getItem(key);
    if (raw == null || raw.trim() === '') {
      return POS_TICKET_COPIES_DEFAULT;
    }
    return clampTicketCopies(Number(raw));
  }

  private setupQzSecurity(qz: QzApi): void {
    if (this.qzSecurityConfigured || !this.isQzSigningEnabled() || !qz.security) {
      return;
    }

    const { certificateUrl, signUrl } = environment.qzTray!;

    qz.security.setSignatureAlgorithm('SHA512');
    // Si el servidor aún no tiene el certificado, se sigue imprimiendo sin firma (QZ pide
    // permiso como antes) en lugar de fallar la impresión.
    qz.security.setCertificatePromise((resolve) => {
      void this.fetchQzCertificate(certificateUrl).then(resolve).catch(() => resolve(''));
    });
    qz.security.setSignaturePromise((toSign) => {
      return (resolve) => {
        void this.signQzRequest(signUrl, toSign).then(resolve).catch(() => resolve(''));
      };
    });

    this.qzSecurityConfigured = true;
  }

  private async fetchQzCertificate(certificateUrl: string): Promise<string> {
    if (certificateUrl.startsWith('/assets/')) {
      const res = await fetch(certificateUrl, {
        cache: 'no-store',
        headers: { Accept: 'text/plain' },
      });
      if (!res.ok) {
        throw new Error('No se pudo cargar el certificado QZ Tray');
      }
      return res.text();
    }

    return firstValueFrom(
      this.http.get(certificateUrl, {
        responseType: 'text',
        headers: { Accept: 'text/plain' },
      })
    );
  }

  private async signQzRequest(signUrl: string, toSign: string): Promise<string> {
    const params = new HttpParams().set('request', toSign);
    return firstValueFrom(
      this.http.get(signUrl, {
        params,
        responseType: 'text',
        headers: { Accept: 'text/plain' },
      })
    );
  }

  private connectQz(qz: QzApi): Promise<void> {
    this.setupQzSecurity(qz);
    if (this.qzReady && qz.websocket.isActive()) return Promise.resolve();
    if (this.qzConnectPromise) return this.qzConnectPromise;

    this.qzReady = false;
    // Reintentos: en PCs viejas QZ tarda en contestar el primer saludo.
    this.qzConnectPromise = qz.websocket
      .connect({ retries: 2, delay: 1 })
      .catch((error: unknown) => {
        // Ya había una conexión abierta (de antes): se usa esa.
        if (error instanceof Error && /already exists/i.test(error.message)) return;
        this.lastQzError.set(describeQzError(error));
        throw error;
      })
      .then(() => {
        this.qzReady = true;
        this.lastQzError.set(null);
      })
      .finally(() => {
        this.qzConnectPromise = null;
      });
    return this.qzConnectPromise;
  }

  private async ensureQz(): Promise<QzApi> {
    if (!this.qzLoadPromise) {
      // Primero el script de Pólux; si falla, el del CDN. Si ninguno carga, se reintenta la próxima vez.
      this.qzLoadPromise = this.loadQz(QZ_SCRIPTS[0])
        .catch(() => this.loadQz(QZ_SCRIPTS[1]))
        .catch((error) => {
          this.qzLoadPromise = null;
          this.lastQzError.set(describeQzError(error));
          throw error;
        });
    }
    return this.qzLoadPromise;
  }

  private loadQz(src: string): Promise<QzApi> {
    const win = window as Window & { qz?: QzApi };
    if (win.qz) {
      return Promise.resolve(win.qz);
    }

    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-qz-tray="true"][src="${src}"]`);
      if (existing) {
        existing.addEventListener('load', () => {
          if (win.qz) {
            resolve(win.qz);
          } else {
            reject(new Error('QZ Tray no está disponible'));
          }
        });
        existing.addEventListener('error', () =>
          reject(new Error('No se pudo cargar QZ Tray. Instálalo en la PC del POS.'))
        );
        return;
      }

      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset['qzTray'] = 'true';
      script.onload = () => {
        if (win.qz) {
          resolve(win.qz);
        } else {
          reject(new Error('QZ Tray no está disponible'));
        }
      };
      script.onerror = () =>
        reject(new Error('No se pudo cargar QZ Tray. Instálalo en la PC del POS.'));
      document.head.appendChild(script);
    });
  }
}

/**
 * Trabajo de imagen para impresoras raster: ancho imprimible de 72 mm, sin márgenes ni
 * reescalar (el alto sale del contenido) y en blanco y negro puro para el cabezal térmico.
 */
function rasterTicketConfig(jobName: string): QzConfigOptions {
  return {
    jobName,
    units: 'mm',
    margins: 0,
    scaleContent: false,
    colorType: 'blackwhite',
    interpolation: 'nearest-neighbor',
  };
}

/** El ticket ESC/POS ya decodificado, pasado a HTML de 72 mm. */
function rasterTicketData(bytes: Uint8Array): Record<string, unknown> {
  return {
    type: 'pixel',
    format: 'html',
    flavor: 'plain',
    data: buildEscPosTicketHtml(buildEscPosPrintLines(bytes)),
    options: { pageWidth: TICKET_PRINT_WIDTH_MM },
  };
}

export function clampTicketCopies(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return POS_TICKET_COPIES_DEFAULT;
  }
  return Math.min(POS_TICKET_COPIES_MAX, Math.max(POS_TICKET_COPIES_MIN, Math.trunc(value)));
}

/** Error de QZ en palabras para la caja (y el texto técnico al final para soporte). */
export function describeQzError(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error && 'type' in error
        ? `Evento ${(error as { type: string }).type}`
        : String(error ?? '');
  if (/no se pudo cargar/i.test(raw)) return 'No se pudo descargar el programa de QZ en esta PC (revisa internet).';
  if (/unable to establish|evento error|closed|websocket/i.test(raw)) {
    return `Chrome no pudo conectarse con QZ Tray en esta PC (${raw}).`;
  }
  return raw || 'No se pudo conectar con QZ Tray.';
}
