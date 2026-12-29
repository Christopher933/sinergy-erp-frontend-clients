import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { SETTINGS_PERMISSIONS } from '../../config/permissions.config';
import { DocumentFormats, FormatDefinition, FormatOption, FormatOptions } from '../../models/document-format.model';
import { DocumentFormatService } from '../../services/document-format.service';

/** Configuración › Formatos de documentos: cada razón social elige cómo imprime. Las opciones las dicta el servidor. */
@Component({
  selector: 'app-document-formats',
  standalone: true,
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './document-formats.component.html',
  styleUrl: './document-formats.component.scss',
})
export class DocumentFormatsComponent {
  private readonly api = inject(DocumentFormatService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  readonly canEdit = inject(AuthService).hasPermission(SETTINGS_PERMISSIONS.fiscalConfig.update);

  readonly data = signal<DocumentFormats | null>(null);
  readonly error = signal('');
  readonly saving = signal(false);
  readonly previewing = signal(false);
  readonly issuerId = signal('');
  readonly documentKey = signal('');
  readonly formatKey = signal('');
  readonly options = signal<FormatOptions>({});

  readonly issuer = computed(() => this.data()?.issuers.find((item) => item.id === this.issuerId()) ?? null);
  readonly document = computed(() => this.data()?.documents.find((item) => item.key === this.documentKey()) ?? null);
  readonly saved = computed(() => this.issuer()?.formats[this.documentKey()] ?? null);
  readonly visibleOptions = computed(() =>
    (this.definition(this.formatKey())?.options ?? []).filter((option) => !option.when || this.options()[option.when] === true),
  );
  readonly dirty = computed(() => {
    const saved = this.saved();
    if (!saved) return false;
    const options = this.definition(this.formatKey())?.options ?? [];
    return saved.format !== this.formatKey() || options.some((option) => saved.options[option.key] !== this.options()[option.key]);
  });

  constructor() {
    this.api
      .list()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (data) => {
          this.data.set(data);
          this.documentKey.set(data.documents[0]?.key ?? '');
          this.selectIssuer(data.issuers[0]?.id ?? '');
        },
        error: (error) => this.error.set(resolveHttpErrorMessage(error, 'No se pudieron cargar los formatos')),
      });
  }

  selectIssuer(id: string): void {
    this.issuerId.set(id);
    this.restore();
  }

  selectDocument(key: string): void {
    this.documentKey.set(key);
    this.restore();
  }

  selectFormat(definition: FormatDefinition): void {
    const saved = this.saved();
    this.formatKey.set(definition.key);
    this.options.set(
      saved?.format === definition.key
        ? { ...saved.options }
        : Object.fromEntries(definition.options.map((option) => [option.key, option.default])),
    );
  }

  setOption(option: FormatOption, value: string | boolean): void {
    const next = option.type === 'number' || option.type === 'select' ? Number(value) : value;
    this.options.update((current) => ({ ...current, [option.key]: next }));
  }

  preview(): void {
    this.previewing.set(true);
    this.api.previewUrl(this.issuerId(), this.documentKey(), this.payload()).subscribe({
      next: (url) => {
        this.previewing.set(false);
        openInvoicePdfViewer(this.dialog, url, `Muestra · ${this.document()?.label ?? ''}`);
      },
      error: (error) => {
        this.previewing.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir la muestra'));
      },
    });
  }

  save(): void {
    if (!this.canEdit || this.saving() || !this.dirty()) return;
    this.saving.set(true);
    this.api.save(this.issuerId(), this.documentKey(), this.payload()).subscribe({
      next: (data) => {
        this.saving.set(false);
        this.data.set(data);
        this.restore();
        this.toast.success(`Formato guardado para ${this.issuer()?.name ?? 'la razón social'}.`);
      },
      error: (error) => {
        this.saving.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo guardar el formato'));
      },
    });
  }

  private payload() {
    return { format: this.formatKey(), options: this.options() };
  }

  private definition(key: string): FormatDefinition | undefined {
    return this.document()?.formats.find((item) => item.key === key);
  }

  /** Vuelve a lo guardado. */
  private restore(): void {
    this.formatKey.set(this.saved()?.format ?? '');
    this.options.set({ ...(this.saved()?.options ?? {}) });
  }
}
