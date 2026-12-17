import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AiAssistantAction, AiService } from '../../../../core/services/ai.service';
import { AuthService } from '../../../../core/services/auth.service';
import { SUBMODULES } from '../../../../core/config/submodules';
import { ToastService } from '../../../../core/services/toast.service';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { ShippingService } from '../../../logistics/services/shipping.service';
import { ProductService } from '../../../settings/services/product.service';
import { firstValueFrom } from 'rxjs';
import { downscaleImage } from '../../../../core/utils/image-downscale.util';
import { chatMarkdownToHtml } from '../../utils/chat-markdown.util';

type DriverAction = Extract<AiAssistantAction, { type: 'create_driver' }>;
type PhotoAction = Extract<AiAssistantAction, { type: 'assign_product_photo' }>;
type PhotoStatus = 'uploading' | 'done' | 'error';

/** Foto que mandó el usuario (ya reducida), para poder subirla después desde una tarjeta. */
interface SentImage {
  blob: Blob;
  name: string;
  url: string;
}

/** Tarjeta de una acción dentro de un mensaje: estado propio (contraseña, guardando, listo). */
interface ActionCard {
  action: AiAssistantAction;
  password: string;
  saving: boolean;
  done: boolean;
  error: string | null;
  /** Foto a productos: ids marcados y estado de cada subida. */
  selected: string[];
  status: Record<string, PhotoStatus>;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  /** Respuesta del asistente ya convertida (negritas, listas). */
  html?: string;
  files: string[];
  /** Fotos del mensaje del usuario. */
  images?: SentImage[];
  cards: ActionCard[];
  error?: boolean;
}

interface PendingFile {
  file: File;
  kind: 'image' | 'pdf';
  preview: string | null;
}

const SUGGESTIONS = [
  '¿Cuántas órdenes tuve hoy?',
  '¿Cuánto vendí esta semana?',
  'Dame el estatus de la orden OSV-',
  'Crea un chofer (adjunta la licencia)',
  'Sube esta foto al producto… (adjunta la foto)',
];

/**
 * Asistente IA central (submódulo «Asistente IA»). El chat vive en la pantalla; cada mensaje va al
 * backend con el historial en texto. Las altas llegan como tarjetas y se guardan con los endpoints de siempre.
 */
@Component({
  selector: 'app-assistant-page',
  standalone: true,
  imports: [PageHeaderComponent],
  templateUrl: './assistant-page.component.html',
  styleUrls: ['./assistant-page.component.scss'],
})
export class AssistantPageComponent {
  private readonly ai = inject(AiService);
  private readonly auth = inject(AuthService);
  private readonly shipping = inject(ShippingService);
  private readonly products = inject(ProductService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly input = viewChild<ElementRef<HTMLTextAreaElement>>('input');

  /** Submódulo prendido y usuario administrador (el backend lo vuelve a revisar). */
  readonly enabled = this.auth.hasFeature(SUBMODULES.aiAssistant) && this.auth.hasAnyAdminRole();
  readonly suggestions = SUGGESTIONS;
  readonly messages = signal<ChatMessage[]>([]);
  readonly draft = signal('');
  readonly files = signal<PendingFile[]>([]);
  readonly sending = signal(false);
  readonly canSend = computed(() => !this.sending() && (!!this.draft().trim() || this.files().length > 0));

  private nextId = 1;

  useSuggestion(text: string): void {
    this.draft.set(text);
    this.input()?.nativeElement.focus();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  pickFiles(event: Event): void {
    const target = event.target as HTMLInputElement;
    const picked = Array.from(target.files ?? []);
    target.value = '';
    const next = [...this.files()];
    for (const file of picked) {
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf';
      if (!isImage && !isPdf) {
        this.toast.show('Solo fotos o PDF', 'error');
        continue;
      }
      if (next.length >= 4) break;
      next.push({ file, kind: isImage ? 'image' : 'pdf', preview: isImage ? URL.createObjectURL(file) : null });
    }
    this.files.set(next);
  }

  removeFile(index: number): void {
    const list = [...this.files()];
    const [removed] = list.splice(index, 1);
    if (removed?.preview) URL.revokeObjectURL(removed.preview);
    this.files.set(list);
  }

  clearChat(): void {
    this.messages().forEach((m) => m.images?.forEach((img) => URL.revokeObjectURL(img.url)));
    this.messages.set([]);
    this.draft.set('');
  }

  async send(): Promise<void> {
    if (!this.canSend()) return;
    const text = this.draft().trim();
    const pending = this.files();
    const history = this.messages()
      .filter((m) => !m.error && m.text)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMessageId = this.nextId++;
    this.messages.update((list) => [
      ...list,
      { id: userMessageId, role: 'user', text, files: pending.filter((p) => p.kind === 'pdf').map((p) => p.file.name), images: [], cards: [] },
    ]);
    this.draft.set('');
    this.files.set([]);
    this.sending.set(true);
    this.scrollDown();

    let blobs: { blob: Blob; name: string }[];
    try {
      blobs = await Promise.all(
        pending.map(async (p) => ({
          blob: p.kind === 'image' ? await downscaleImage(p.file, 1800, 0.85) : p.file,
          name: p.kind === 'image' ? p.file.name.replace(/\.[^.]+$/, '') + '.jpg' : p.file.name,
        })),
      );
    } catch {
      blobs = pending.map((p) => ({ blob: p.file, name: p.file.name }));
    }
    pending.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
    // Las fotos se quedan en el mensaje (miniaturas y para subirlas a productos desde una tarjeta).
    const images: SentImage[] = blobs
      .filter((_, i) => pending[i].kind === 'image')
      .map((item) => ({ blob: item.blob, name: item.name, url: URL.createObjectURL(item.blob) }));
    if (images.length) {
      this.messages.update((list) => list.map((m) => (m.id === userMessageId ? { ...m, images } : m)));
    }

    this.ai.assistantTurn({ message: text, files: blobs, history }).subscribe({
      next: (result) => {
        this.sending.set(false);
        this.messages.update((list) => [
          ...list,
          {
            id: this.nextId++,
            role: 'assistant',
            text: result.reply || 'Listo.',
            html: chatMarkdownToHtml(result.reply || 'Listo.'),
            files: [],
            cards: (result.actions ?? []).map((action) => ({
              action,
              password: '',
              saving: false,
              done: false,
              error: null,
              selected: action.type === 'assign_product_photo' ? action.products.filter((p) => p.suggested).map((p) => p.id) : [],
              status: {},
            })),
          },
        ]);
        this.scrollDown();
      },
      error: (error) => {
        this.sending.set(false);
        this.messages.update((list) => [
          ...list,
          {
            id: this.nextId++,
            role: 'assistant',
            text: error?.error?.message || 'No pude responder. Intenta otra vez.',
            files: [],
            cards: [],
            error: true,
          },
        ]);
        this.scrollDown();
      },
    });
  }

  // ---------------------------------------------------------------- Tarjetas

  asDriver(card: ActionCard): DriverAction['data'] | null {
    return card.action.type === 'create_driver' ? card.action.data : null;
  }

  asNavigate(card: ActionCard): Extract<AiAssistantAction, { type: 'navigate' }> | null {
    return card.action.type === 'navigate' ? card.action : null;
  }

  setPassword(messageId: number, index: number, value: string): void {
    this.patchCard(messageId, index, { password: value });
  }

  confirmDriver(messageId: number, index: number, card: ActionCard): void {
    const data = this.asDriver(card);
    if (!data || card.saving || card.done) return;
    if (card.password.length < 6) {
      this.patchCard(messageId, index, { error: 'La contraseña debe tener al menos 6 caracteres' });
      return;
    }
    this.patchCard(messageId, index, { saving: true, error: null });
    this.shipping
      .createDriver({
        first_name: data.first_name,
        last_name: data.last_name || undefined,
        email: data.email,
        phone: data.phone || undefined,
        password: card.password,
        driver_license_number: data.driver_license_number,
        driver_rfc: data.driver_rfc,
      })
      .subscribe({
        next: () => {
          this.patchCard(messageId, index, { saving: false, done: true, password: '' });
          this.toast.show('Chofer creado', 'success');
        },
        error: (error) => {
          const message = error?.error?.message;
          this.patchCard(messageId, index, {
            saving: false,
            error: Array.isArray(message) ? message.join('. ') : message || 'No se pudo crear el chofer',
          });
        },
      });
  }

  asPhoto(card: ActionCard): PhotoAction | null {
    return card.action.type === 'assign_product_photo' ? card.action : null;
  }

  /** Foto que va a subir la tarjeta: la indicada del último mensaje del usuario con fotos antes de esta respuesta. */
  photoFor(messageId: number, action: PhotoAction): SentImage | null {
    const list = this.messages();
    const at = list.findIndex((m) => m.id === messageId);
    for (let i = at - 1; i >= 0; i--) {
      const images = list[i].role === 'user' ? list[i].images ?? [] : [];
      if (images.length) return images[Math.min(images.length, Math.max(1, action.image_number)) - 1];
    }
    return null;
  }

  isSelected(card: ActionCard, productId: string): boolean {
    return card.selected.includes(productId);
  }

  toggleProduct(messageId: number, index: number, card: ActionCard, productId: string): void {
    if (card.saving || card.status[productId] === 'done') return;
    const selected = this.isSelected(card, productId)
      ? card.selected.filter((id) => id !== productId)
      : [...card.selected, productId];
    this.patchCard(messageId, index, { selected, error: null });
  }

  toggleAll(messageId: number, index: number, card: ActionCard): void {
    const action = this.asPhoto(card);
    if (!action || card.saving) return;
    const pending = action.products.filter((p) => card.status[p.id] !== 'done').map((p) => p.id);
    const allOn = pending.every((id) => card.selected.includes(id));
    this.patchCard(messageId, index, { selected: allOn ? [] : pending });
  }

  pendingCount(card: ActionCard): number {
    return card.selected.filter((id) => card.status[id] !== 'done').length;
  }

  doneCount(card: ActionCard): number {
    return Object.values(card.status).filter((s) => s === 'done').length;
  }

  /** Sube la foto a cada producto marcado, uno por uno, con el endpoint de siempre. */
  async uploadPhotos(messageId: number, index: number, card: ActionCard): Promise<void> {
    const action = this.asPhoto(card);
    const image = action ? this.photoFor(messageId, action) : null;
    if (!action || card.saving) return;
    if (!image) {
      this.patchCard(messageId, index, { error: 'No encontré la foto. Adjúntala de nuevo en el chat.' });
      return;
    }
    const targets = card.selected.filter((id) => card.status[id] !== 'done');
    if (!targets.length) {
      this.patchCard(messageId, index, { error: 'Marca al menos un producto' });
      return;
    }
    this.patchCard(messageId, index, { saving: true, error: null });
    const file = new File([image.blob], image.name || 'foto.jpg', { type: image.blob.type || 'image/jpeg' });
    let failed = 0;
    for (const id of targets) {
      this.setPhotoStatus(messageId, index, id, 'uploading');
      try {
        await firstValueFrom(this.products.uploadProductPhoto(id, file));
        this.setPhotoStatus(messageId, index, id, 'done');
      } catch {
        failed++;
        this.setPhotoStatus(messageId, index, id, 'error');
      }
    }
    const ok = targets.length - failed;
    this.patchCard(messageId, index, {
      saving: false,
      done: failed === 0,
      error: failed ? `${failed === 1 ? '1 no se pudo subir' : `${failed} no se pudieron subir`}. Intenta otra vez.` : null,
    });
    if (ok) this.toast.show(ok === 1 ? 'Foto subida a 1 producto' : `Foto subida a ${ok} productos`, 'success');
  }

  private setPhotoStatus(messageId: number, index: number, productId: string, value: PhotoStatus): void {
    this.messages.update((list) =>
      list.map((message) =>
        message.id !== messageId
          ? message
          : {
              ...message,
              cards: message.cards.map((card, i) =>
                i === index ? { ...card, status: { ...card.status, [productId]: value } } : card,
              ),
            },
      ),
    );
  }

  openLink(card: ActionCard): void {
    const nav = this.asNavigate(card);
    if (nav) this.router.navigate([nav.url], { queryParams: nav.query ?? {} });
  }

  private patchCard(messageId: number, index: number, patch: Partial<ActionCard>): void {
    this.messages.update((list) =>
      list.map((message) =>
        message.id !== messageId
          ? message
          : { ...message, cards: message.cards.map((card, i) => (i === index ? { ...card, ...patch } : card)) },
      ),
    );
  }

  private scrollDown(): void {
    setTimeout(() => {
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
