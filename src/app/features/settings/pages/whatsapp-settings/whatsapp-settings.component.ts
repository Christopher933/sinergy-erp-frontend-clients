import { DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ArrowLeft,
  BookOpen,
  LoaderCircle,
  LucideAngularModule,
  MessageCircle,
  Paperclip,
  QrCode,
  RefreshCw,
  Send,
  Trash2,
  TriangleAlert,
  Unplug,
  Users,
} from 'lucide-angular';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { WHATSAPP_PERMISSIONS } from '../../config/whatsapp-permissions.config';
import {
  WhatsappConnectionState,
  WhatsappGroup,
  WhatsappMessage,
  WhatsappSession,
} from '../../models/whatsapp.model';
import { WhatsappService } from '../../services/whatsapp.service';

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ERRORS = 5;

type StatusTone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';

/** Etiquetas del estado de la sesión que ve el usuario. */
const STATE_LABELS: Record<WhatsappConnectionState, string> = {
  not_configured: 'Sin conectar',
  disconnected: 'Desconectado',
  starting: 'Iniciando…',
  waiting_qr: 'Esperando QR',
  connected: 'Conectado',
  failed: 'Falló la conexión',
};

/** Tono de `.lp-status` por estado de la sesión. */
const STATE_TONES: Record<WhatsappConnectionState, StatusTone> = {
  not_configured: 'neutral',
  disconnected: 'bad',
  starting: 'warn',
  waiting_qr: 'warn',
  connected: 'good',
  failed: 'bad',
};

const MESSAGE_STATUS_LABELS: Record<string, string> = {
  queued: 'En cola',
  sending: 'Enviando',
  sent: 'Enviado',
  delivered: 'Entregado',
  read: 'Leído',
  failed: 'Falló',
};

/**
 * Configuración › WhatsApp: conexión por QR (o código), mensaje de prueba, grupos e
 * historial. Estructura base de vistas: src/app/core/docs/UI_LIST_PAGE_STANDARD.md.
 */
@Component({
  selector: 'app-whatsapp-settings',
  standalone: true,
  imports: [DatePipe, RouterLink, LucideAngularModule, PageHeaderComponent],
  templateUrl: './whatsapp-settings.component.html',
  styleUrl: './whatsapp-settings.component.scss',
})
export class WhatsappSettingsComponent implements OnInit, OnDestroy {
  readonly ArrowLeft = ArrowLeft;
  readonly BookOpen = BookOpen;
  readonly LoaderCircle = LoaderCircle;
  readonly MessageCircle = MessageCircle;
  readonly Paperclip = Paperclip;
  readonly QrCode = QrCode;
  readonly RefreshCw = RefreshCw;
  readonly Send = Send;
  readonly Trash2 = Trash2;
  readonly TriangleAlert = TriangleAlert;
  readonly Unplug = Unplug;
  readonly Users = Users;

  session = signal<WhatsappSession | null>(null);
  qrDataUrl = signal<string | null>(null);
  loading = signal(true);
  busy = signal(false);
  messages = signal<WhatsappMessage[]>([]);
  groups = signal<WhatsappGroup[]>([]);
  groupsLoading = signal(false);
  groupsError = signal<string | null>(null);

  pairingPhone = signal('');
  pairingCode = signal<string | null>(null);
  testDestination = signal<'phone' | 'group'>('phone');
  testPhone = signal('');
  testGroupId = signal('');
  testText = signal('Hola, esta es una prueba de WhatsApp desde el ERP.');

  /** Estado actual de la sesión (sin sesión = sin conectar). */
  readonly state = computed<WhatsappConnectionState>(() => this.session()?.state ?? 'not_configured');
  readonly stateLabel = computed(() => STATE_LABELS[this.state()]);
  readonly stateTone = computed(() => STATE_TONES[this.state()]);
  readonly isConnected = computed(() => this.state() === 'connected');
  readonly isPairing = computed(() => this.state() === 'waiting_qr' || this.state() === 'starting');
  readonly isOffline = computed(() => {
    const state = this.state();
    return state === 'not_configured' || state === 'disconnected' || state === 'failed';
  });

  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollErrors = 0;

  constructor(
    private whatsapp: WhatsappService,
    private auth: AuthService,
    private interceptor: InterceptorService
  ) {}

  get canUpdate(): boolean {
    return this.auth.hasPermission(WHATSAPP_PERMISSIONS.update);
  }
  get canCreate(): boolean {
    return this.auth.hasPermission(WHATSAPP_PERMISSIONS.create);
  }
  get canDelete(): boolean {
    return this.auth.hasPermission(WHATSAPP_PERMISSIONS.delete);
  }

  ngOnInit(): void {
    this.loadStatus();
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  messageStatusTone(status: string): StatusTone {
    switch (status) {
      case 'failed':
        return 'bad';
      case 'delivered':
      case 'read':
        return 'good';
      case 'sent':
        return 'info';
      default:
        return 'warn';
    }
  }

  messageStatusLabel(status: string): string {
    return MESSAGE_STATUS_LABELS[status] ?? status;
  }

  /** Texto corto del mensaje (archivo o cuerpo) para tabla y tarjetas. */
  messagePreview(message: WhatsappMessage): string {
    return message.type === 'file' ? message.file_name || 'Archivo' : message.body || '—';
  }

  /** Lee el valor de un input/textarea/select desde el evento. */
  inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  connect(): void {
    this.busy.set(true);
    this.pairingCode.set(null);
    this.whatsapp.connect().subscribe({
      next: (session) => {
        this.busy.set(false);
        this.applySession(session);
        this.refreshQr();
      },
      error: (err) => {
        this.busy.set(false);
        this.toastError(err, 'No se pudo iniciar WhatsApp');
      },
    });
  }

  /** Deja solo dígitos (conserva un «+» inicial): quita espacios, guiones y paréntesis. */
  private cleanPhone(value: string): string {
    const trimmed = (value ?? '').trim();
    const digits = trimmed.replace(/\D/g, '');
    return trimmed.startsWith('+') ? `+${digits}` : digits;
  }

  /** Al pegar un teléfono, lo limpia antes de ponerlo en el campo. */
  onPhonePaste(event: ClipboardEvent, field: 'test' | 'pairing'): void {
    event.preventDefault();
    const pasted = event.clipboardData?.getData('text') ?? '';
    const cleaned = this.cleanPhone(pasted);
    // Se escribe también en el input porque el signal puede no cambiar (mismo valor).
    (event.target as HTMLInputElement).value = cleaned;
    if (field === 'test') this.testPhone.set(cleaned);
    else this.pairingPhone.set(cleaned);
  }

  requestPairingCode(): void {
    const phone = this.cleanPhone(this.pairingPhone());
    if (!phone) return;
    this.busy.set(true);
    this.whatsapp.pairingCode(phone).subscribe({
      next: ({ code }) => {
        this.busy.set(false);
        this.pairingCode.set(code);
      },
      error: (err) => {
        this.busy.set(false);
        this.toastError(err, 'No se pudo generar el código');
      },
    });
  }

  restart(): void {
    this.busy.set(true);
    this.whatsapp.restart().subscribe({
      next: (session) => {
        this.busy.set(false);
        this.applySession(session);
      },
      error: (err) => {
        this.busy.set(false);
        this.toastError(err, 'No se pudo reiniciar WhatsApp');
      },
    });
  }

  logout(): void {
    if (!confirm('¿Desvincular el teléfono? Tendrás que escanear el QR de nuevo.')) return;
    this.busy.set(true);
    this.whatsapp.logout().subscribe({
      next: (session) => {
        this.busy.set(false);
        this.qrDataUrl.set(null);
        this.applySession(session);
      },
      error: (err) => {
        this.busy.set(false);
        this.toastError(err, 'No se pudo desvincular WhatsApp');
      },
    });
  }

  remove(): void {
    if (!confirm('¿Eliminar la conexión de WhatsApp de tu empresa?')) return;
    this.busy.set(true);
    this.whatsapp.remove().subscribe({
      next: () => {
        this.busy.set(false);
        this.stopPolling();
        this.qrDataUrl.set(null);
        this.messages.set([]);
        this.loadStatus();
      },
      error: (err) => {
        this.busy.set(false);
        this.toastError(err, 'No se pudo eliminar la conexión');
      },
    });
  }

  sendTest(): void {
    const text = this.testText().trim();
    if (!text) return;
    const payload =
      this.testDestination() === 'group'
        ? { group_id: this.testGroupId().trim(), text }
        : { phone: this.cleanPhone(this.testPhone()), text };
    if ('group_id' in payload && !payload.group_id) return;
    if ('phone' in payload && !payload.phone) return;
    this.busy.set(true);
    this.whatsapp.sendText(payload).subscribe({
      next: () => {
        this.busy.set(false);
        this.interceptor.openSnackbar({
          type: 'success',
          title: 'En cola',
          message: 'El mensaje se enviará en unos segundos',
        });
        this.loadMessages();
      },
      error: (err) => {
        this.busy.set(false);
        this.toastError(err, 'No se pudo enviar el mensaje');
      },
    });
  }

  destinationLabel(message: WhatsappMessage): string {
    return message.destination === 'group' || (message.to_phone ?? '').includes('@g.us')
      ? message.to_phone
      : `+${message.to_phone}`;
  }

  loadGroups(): void {
    if (this.state() !== 'connected') {
      this.groups.set([]);
      this.groupsError.set(null);
      return;
    }
    this.groupsLoading.set(true);
    this.groupsError.set(null);
    this.whatsapp.groups().subscribe({
      next: (page) => {
        this.groups.set(page.data);
        this.groupsLoading.set(false);
        const selected = this.testGroupId();
        if (selected && !page.data.some((group) => group.id === selected)) {
          this.testGroupId.set('');
        }
      },
      error: (err) => {
        this.groups.set([]);
        this.groupsLoading.set(false);
        const raw = err?.error?.message;
        this.groupsError.set(
          (Array.isArray(raw) ? raw[0] : raw) || 'No se pudieron cargar los grupos',
        );
      },
    });
  }

  loadMessages(): void {
    this.whatsapp.messages(1, 10).subscribe({
      next: (page) => this.messages.set(page.data),
      error: () => this.messages.set([]),
    });
  }

  private loadStatus(): void {
    this.loading.set(true);
    this.whatsapp.status().subscribe({
      next: (session) => {
        this.loading.set(false);
        this.applySession(session);
        if (session.state === 'waiting_qr') this.refreshQr();
      },
      error: (err) => {
        this.loading.set(false);
        this.toastError(err, 'No se pudo consultar WhatsApp');
      },
    });
  }

  /** Cambia de estado y enciende o apaga el sondeo del QR según corresponda. */
  private applySession(session: WhatsappSession): void {
    const previous = this.state();
    this.session.set(session);
    if (session.state !== 'waiting_qr') this.qrDataUrl.set(null);

    if (session.state === 'starting' || session.state === 'waiting_qr') {
      this.startPolling();
    } else {
      this.stopPolling();
    }

    if (session.state === 'connected') {
      this.pairingCode.set(null);
      if (previous !== 'connected') {
        this.interceptor.openSnackbar({
          type: 'success',
          title: 'WhatsApp conectado',
          message: session.phone_number ? `Número +${session.phone_number}` : 'Listo para enviar',
        });
      }
      this.loadMessages();
      this.loadGroups();
    } else {
      this.groups.set([]);
      this.groupsError.set(null);
    }
  }

  private startPolling(): void {
    if (this.pollTimer) return;
    this.pollErrors = 0;
    this.pollTimer = setInterval(() => this.refreshQr(), POLL_INTERVAL_MS);
  }

  private stopPolling(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  private refreshQr(): void {
    if (!this.canUpdate) return;
    this.whatsapp.qr().subscribe({
      next: (response) => {
        this.pollErrors = 0;
        const { qr_data_url, ...session } = response;
        this.applySession(session);
        this.qrDataUrl.set(session.state === 'waiting_qr' ? qr_data_url : null);
      },
      error: () => {
        this.pollErrors += 1;
        if (this.pollErrors >= MAX_POLL_ERRORS) {
          this.stopPolling();
          this.interceptor.openSnackbar({
            type: 'error',
            title: 'Sin conexión',
            message: 'Se detuvo la actualización del QR. Pulsa "Generar nuevo QR".',
          });
        }
      },
    });
  }

  private toastError(err: { error?: { message?: string | string[] } }, fallback: string): void {
    const raw = err?.error?.message;
    this.interceptor.openSnackbar({
      type: 'error',
      title: 'Error',
      message: (Array.isArray(raw) ? raw[0] : raw) || fallback,
    });
  }
}
