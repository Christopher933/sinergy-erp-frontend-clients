import { ChangeDetectionStrategy, Component, Input, OnChanges, SimpleChanges, signal } from '@angular/core';
import { ToastService } from '../../../../core/services/toast.service';
import { SendLog, VersionDetail, VersionList } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import { shortDate } from '../../utils/price-update-calc';
import { saveBlob } from '../../utils/version-status';
import { SendDialogComponent } from '../send-dialog/send-dialog.component';

/** Pestaña "Envíos": una tarjeta por lista (PDF, Excel, correo) y la bitácora. */
@Component({
  selector: 'app-version-sends-panel',
  standalone: true,
  imports: [SendDialogComponent],
  templateUrl: './version-sends-panel.component.html',
  styleUrl: './version-sends-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VersionSendsPanelComponent implements OnChanges {
  @Input({ required: true }) detail!: VersionDetail;
  @Input() canSend = false;

  readonly logs = signal<SendLog[]>([]);
  readonly loadingLogs = signal(true);
  readonly downloading = signal<string | null>(null);
  readonly sendingList = signal<VersionList | null>(null);

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['detail'] && this.detail) this.loadLogs();
  }

  get isDraft(): boolean {
    return this.detail.version.status === 'draft';
  }

  get isCurrent(): boolean {
    return this.detail.version.status === 'published';
  }

  sendBlockedReason(): string | null {
    if (!this.canSend) return 'No tienes permiso para enviar listas.';
    if (this.isDraft) return 'Publica la versión para enviarla. Mientras, puedes descargar la vista previa.';
    if (!this.isCurrent) return 'Esta versión fue reemplazada. Solo se envía la vigente.';
    return null;
  }

  sentTo(list: VersionList): number {
    const seen = new Set<string>();
    for (const log of this.logs()) {
      if (log.price_list_id === list.id && log.channel === 'email' && log.status === 'sent') {
        seen.add(log.customer_id || log.to_email || log.id);
      }
    }
    return seen.size;
  }

  download(list: VersionList, format: 'pdf' | 'xlsx'): void {
    const key = `${list.id}:${format}`;
    if (this.downloading()) return;
    this.downloading.set(key);
    this.api.export(this.detail.version.id, list.id, format).subscribe({
      next: (response) => {
        this.downloading.set(null);
        if (!response.body) return;
        saveBlob(response.body, response.headers.get('Content-Disposition'), `lista-${list.label}.${format}`);
        if (!this.isDraft) this.loadLogs();
      },
      error: () => {
        this.downloading.set(null);
        this.toast.show('No se pudo generar el archivo', 'error');
      },
    });
  }

  isDownloading(list: VersionList, format: 'pdf' | 'xlsx'): boolean {
    return this.downloading() === `${list.id}:${format}`;
  }

  openSend(list: VersionList): void {
    if (this.sendBlockedReason()) return;
    this.sendingList.set(list);
  }

  onSent(): void {
    this.loadLogs();
  }

  marginText(list: VersionList): string {
    return list.margin_percent == null ? 'Sin margen' : `Margen ${Number(list.margin_percent)}%`;
  }

  when(value: string): string {
    const time = /(\d{2}):(\d{2})/.exec(value.slice(10));
    return `${shortDate(value)}${time ? ` ${time[1]}:${time[2]}` : ''}`;
  }

  formatsText(value: string): string {
    return value
      .split(',')
      .map((format) => (format === 'pdf' ? 'PDF' : format === 'xlsx' ? 'Excel' : format))
      .join(' + ');
  }

  private loadLogs(): void {
    this.loadingLogs.set(true);
    this.api.sends(this.detail.version.id).subscribe({
      next: (logs) => {
        this.logs.set(logs);
        this.loadingLogs.set(false);
      },
      error: () => this.loadingLogs.set(false),
    });
  }
}
