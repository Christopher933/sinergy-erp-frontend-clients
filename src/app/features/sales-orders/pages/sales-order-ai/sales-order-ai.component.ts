import { Component, ElementRef, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { Subject, Subscription, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import {
  LucideAngularModule,
  Check,
  CircleAlert,
  CircleHelp,
  ImagePlus,
  Mic,
  MicOff,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
  RotateCcw,
} from 'lucide-angular';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { AiOrderCustomer, AiOrderLine, AiOrderProduct, AiService } from '../../../../core/services/ai.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downscaleImage } from '../../../../core/utils/image-downscale.util';
import { SalesTabsComponent } from '../../components/sales-tabs/sales-tabs.component';
import { CreateSalesOrderModalComponent } from '../../components/create-sales-order-modal/create-sales-order-modal.component';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  /** Vistas previas de las capturas que mandó el usuario. */
  images: string[];
  error?: boolean;
}

interface Attachment {
  file: File;
  url: string;
}

const MAX_ATTACHMENTS = 6;

/** Web Speech API (Chrome/Edge: webkitSpeechRecognition). */
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: any) => void) | null;
};

/**
 * Crear orden con IA: chat con texto, voz y capturas (orden de compra del cliente, Excel, WhatsApp).
 * La IA arma el borrador; cada renglón dice si se encontró en el catálogo, si hay que elegir entre
 * opciones o si no se encontró. Con todo resuelto se abre el alta normal de la orden ya llena.
 */
@Component({
  selector: 'app-sales-order-ai',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, PageHeaderComponent, SalesTabsComponent],
  templateUrl: './sales-order-ai.component.html',
  styleUrl: './sales-order-ai.component.scss',
})
export class SalesOrderAiComponent implements OnDestroy {
  readonly Check = Check;
  readonly CircleAlert = CircleAlert;
  readonly CircleHelp = CircleHelp;
  readonly ImagePlus = ImagePlus;
  readonly Mic = Mic;
  readonly MicOff = MicOff;
  readonly Search = Search;
  readonly Send = Send;
  readonly Sparkles = Sparkles;
  readonly Trash2 = Trash2;
  readonly X = X;
  readonly RotateCcw = RotateCcw;

  private readonly ai = inject(AiService);
  private readonly customers = inject(CustomerService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  @ViewChild('chatLog') chatLog?: ElementRef<HTMLElement>;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild('messageInput') messageInput?: ElementRef<HTMLTextAreaElement>;

  readonly messages = signal<ChatMessage[]>([]);
  readonly lines = signal<AiOrderLine[]>([]);
  readonly draft = signal('');
  readonly attachments = signal<Attachment[]>([]);
  readonly sending = signal(false);
  readonly dragOver = signal(false);

  // Cliente
  readonly customer = signal<AiOrderCustomer | null>(null);
  readonly customerOptions = signal<AiOrderCustomer[]>([]);
  readonly customerHint = signal<string | null>(null);
  readonly customerSearch = signal('');
  readonly customerResults = signal<AiOrderCustomer[]>([]);
  readonly customerPickerOpen = signal(false);

  // Búsqueda manual de producto (un renglón a la vez)
  readonly searchIndex = signal<number | null>(null);
  readonly searchTerm = signal('');
  readonly searchResults = signal<AiOrderProduct[]>([]);
  readonly searching = signal(false);

  // Voz
  readonly speechSupported = !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  readonly recording = signal(false);
  private recognition: SpeechRecognitionLike | null = null;
  private speechBase = '';

  private readonly productSearch$ = new Subject<string>();
  private readonly customerSearch$ = new Subject<string>();
  private readonly subs = new Subscription();

  readonly counts = computed(() => {
    const rows = this.lines();
    return {
      found: rows.filter((line) => line.status === 'found').length,
      ambiguous: rows.filter((line) => line.status === 'ambiguous').length,
      missing: rows.filter((line) => line.status === 'not_found').length,
      noQty: rows.filter((line) => !(Number(line.quantity) > 0)).length,
    };
  });

  /** Qué falta para poder crear la orden (vacío = lista). */
  readonly blockers = computed(() => {
    const out: string[] = [];
    const counts = this.counts();
    if (!this.customer()) out.push('elige el cliente');
    if (!this.lines().length) out.push('agrega productos');
    if (counts.ambiguous) out.push(`elige ${counts.ambiguous === 1 ? '1 producto' : counts.ambiguous + ' productos'}`);
    if (counts.missing) out.push(`busca ${counts.missing === 1 ? '1 producto' : counts.missing + ' productos'} no encontrados`);
    if (counts.noQty) out.push('pon las cantidades que faltan');
    return out;
  });

  constructor() {
    this.subs.add(
      this.productSearch$
        .pipe(
          debounceTime(250),
          distinctUntilChanged(),
          switchMap((term) => {
            if (term.trim().length < 2) return of([] as AiOrderProduct[]);
            this.searching.set(true);
            return this.ai.searchOrderProducts(term.trim()).pipe(catchError(() => of([] as AiOrderProduct[])));
          }),
        )
        .subscribe((rows) => {
          this.searching.set(false);
          this.searchResults.set(rows);
        }),
    );
    this.subs.add(
      this.customerSearch$
        .pipe(
          debounceTime(250),
          distinctUntilChanged(),
          switchMap((term) =>
            term.trim().length < 2
              ? of(null)
              : this.customers.getCustomers({ search: term.trim(), limit: 10 }).pipe(catchError(() => of(null))),
          ),
        )
        .subscribe((response: any) => {
          const rows: any[] = response?.data ?? [];
          this.customerResults.set(rows.map((row) => ({ id: String(row.id), name: customerLabel(row) })));
        }),
    );
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.stopRecording();
    this.attachments().forEach((item) => URL.revokeObjectURL(item.url));
  }

  // ---------- Chat ----------

  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  /** La caja crece con el texto (hasta 200 px). */
  autoGrow(el: HTMLTextAreaElement): void {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  send(): void {
    const text = this.draft().trim();
    const files = this.attachments();
    if (this.sending() || (!text && !files.length)) return;
    this.stopRecording();

    const userMessage: ChatMessage = { role: 'user', text, images: files.map((item) => item.url) };
    const history = this.messages()
      .filter((message) => !message.error && message.text)
      .map((message) => ({ role: message.role, text: message.text }));
    this.messages.update((list) => [...list, userMessage]);
    this.draft.set('');
    this.attachments.set([]);
    this.sending.set(true);
    if (this.messageInput) this.messageInput.nativeElement.style.height = 'auto';
    this.scrollChat();

    void Promise.all(files.map((item) => downscaleImage(item.file, 1800, 0.85))).then((images) => {
      this.ai
        .salesOrderTurn({
          message: text,
          images,
          history,
          lines: this.lines().map((line) => ({
            ref: line.ref,
            quantity: line.quantity,
            unit: line.unit,
            product_id: line.status === 'found' && line.product ? line.product.id : null,
          })),
          customerId: this.customer()?.id ?? null,
        })
        .subscribe({
          next: (result) => {
            this.sending.set(false);
            this.messages.update((list) => [...list, { role: 'assistant', text: result.reply, images: [] }]);
            this.lines.set(result.lines);
            if (!this.customer()) {
              this.customer.set(result.customer.selected);
              this.customerOptions.set(result.customer.options ?? []);
              this.customerHint.set(result.customer.hint);
            }
            this.scrollChat();
            this.focusComposer();
          },
          error: (err) => {
            this.sending.set(false);
            const message = err?.error?.message;
            this.messages.update((list) => [
              ...list,
              {
                role: 'assistant',
                text: (Array.isArray(message) ? message[0] : message) || 'No pude procesar el mensaje. Intenta otra vez.',
                images: [],
                error: true,
              },
            ]);
            this.scrollChat();
          },
        });
    });
  }

  reset(): void {
    if (this.sending()) return;
    this.messages.set([]);
    this.lines.set([]);
    this.customer.set(null);
    this.customerOptions.set([]);
    this.customerHint.set(null);
    this.closeSearch();
    this.focusComposer();
  }

  // ---------- Capturas ----------

  openFilePicker(): void {
    this.fileInput?.nativeElement.click();
  }

  onFilesPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? []));
    input.value = '';
  }

  /** Ctrl+V de una captura en el cuadro de texto. */
  onPaste(event: ClipboardEvent): void {
    const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
    if (!files.length) return;
    event.preventDefault();
    this.addFiles(files);
  }

  onDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragOver.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    this.addFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  removeAttachment(index: number): void {
    const item = this.attachments()[index];
    if (item) URL.revokeObjectURL(item.url);
    this.attachments.update((list) => list.filter((_, i) => i !== index));
  }

  private addFiles(files: File[]): void {
    const images = files.filter((file) => file.type.startsWith('image/'));
    if (images.length < files.length) this.toast.warning('Solo se aceptan imágenes (captura o foto).');
    const room = MAX_ATTACHMENTS - this.attachments().length;
    if (images.length > room) this.toast.warning(`Máximo ${MAX_ATTACHMENTS} imágenes por mensaje.`);
    const added = images.slice(0, Math.max(0, room)).map((file) => ({ file, url: URL.createObjectURL(file) }));
    if (added.length) this.attachments.update((list) => [...list, ...added]);
    this.focusComposer();
  }

  // ---------- Voz ----------

  toggleRecording(): void {
    if (this.recording()) {
      this.stopRecording();
      return;
    }
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) {
      this.toast.warning('Este navegador no permite dictar. Usa Chrome o Edge.');
      return;
    }
    const recognition: SpeechRecognitionLike = new Ctor();
    recognition.lang = 'es-MX';
    recognition.continuous = true;
    recognition.interimResults = true;
    this.speechBase = this.draft().trim() ? this.draft().trim() + ' ' : '';
    recognition.onresult = (event: any) => {
      let finalText = '';
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interim += result[0].transcript;
      }
      this.draft.set((this.speechBase + finalText + interim).replace(/\s+/g, ' ').trimStart());
      if (this.messageInput) this.autoGrow(this.messageInput.nativeElement);
    };
    recognition.onerror = (event: any) => {
      if (event?.error === 'not-allowed') this.toast.error('Permite el micrófono en el navegador para dictar.');
      this.recording.set(false);
    };
    recognition.onend = () => this.recording.set(false);
    this.recognition = recognition;
    recognition.start();
    this.recording.set(true);
  }

  private stopRecording(): void {
    if (!this.recognition) return;
    try {
      this.recognition.stop();
    } catch {
      /* ya se detuvo */
    }
    this.recognition = null;
    this.recording.set(false);
  }

  // ---------- Cliente ----------

  pickCustomer(customer: AiOrderCustomer): void {
    this.customer.set(customer);
    this.customerOptions.set([]);
    this.customerPickerOpen.set(false);
    this.customerSearch.set('');
    this.customerResults.set([]);
  }

  changeCustomer(): void {
    this.customerPickerOpen.set(true);
    this.customerSearch.set('');
    this.customerResults.set([]);
  }

  onCustomerSearch(value: string): void {
    this.customerSearch.set(value);
    this.customerSearch$.next(value);
  }

  // ---------- Renglones ----------

  chooseProduct(index: number, product: AiOrderProduct): void {
    this.lines.update((rows) =>
      rows.map((line, i) => (i === index ? { ...line, status: 'found', source: 'user', product, options: line.options } : line)),
    );
    if (this.searchIndex() === index) this.closeSearch();
  }

  /** Vuelve a mostrar las opciones (para cambiar un producto ya elegido). */
  reopenLine(index: number): void {
    const line = this.lines()[index];
    if (!line) return;
    if (line.options.length) {
      const options = line.product && !line.options.some((o) => o.id === line.product!.id) ? [line.product, ...line.options] : line.options;
      this.lines.update((rows) => rows.map((row, i) => (i === index ? { ...row, status: 'ambiguous', product: null, options } : row)));
    } else {
      this.openSearch(index);
    }
  }

  setQuantity(index: number, value: string | number): void {
    const quantity = Number(value);
    this.lines.update((rows) =>
      rows.map((line, i) => (i === index ? { ...line, quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : null } : line)),
    );
  }

  removeLine(index: number): void {
    this.lines.update((rows) => rows.filter((_, i) => i !== index));
    if (this.searchIndex() === index) this.closeSearch();
  }

  openSearch(index: number): void {
    this.searchIndex.set(index);
    const term = this.lines()[index]?.ref ?? '';
    this.searchTerm.set(term);
    this.searchResults.set([]);
    this.productSearch$.next(term);
    setTimeout(() => (document.getElementById('ai-line-search') as HTMLInputElement | null)?.select(), 0);
  }

  onSearchTerm(value: string): void {
    this.searchTerm.set(value);
    this.productSearch$.next(value);
  }

  closeSearch(): void {
    this.searchIndex.set(null);
    this.searchTerm.set('');
    this.searchResults.set([]);
  }

  sourceLabel(line: AiOrderLine): string {
    switch (line.source) {
      case 'learned':
        return 'Aprendido de pedidos anteriores';
      case 'user':
        return 'Elegido por ti';
      case 'ai':
        return 'Sugerido por la IA';
      case 'catalog':
        return 'Coincide con el catálogo';
      default:
        return '';
    }
  }

  // ---------- Crear ----------

  createOrder(): void {
    const customer = this.customer();
    if (!customer || this.blockers().length) return;
    const lines = this.lines();
    // Se recuerda por cliente qué producto es cada referencia (la próxima vez sale solo).
    this.ai
      .learnOrderAliases(
        customer.id,
        lines.filter((line) => line.product).map((line) => ({ ref: line.ref, product_id: line.product!.id })),
      )
      .subscribe({ error: () => undefined });

    this.dialog
      .open(CreateSalesOrderModalComponent, {
        width: '1200px',
        maxWidth: '96vw',
        maxHeight: '92vh',
        panelClass: 'create-purchase-order-modal',
        data: {
          customerId: customer.id,
          customerName: customer.name,
          aiLines: lines.map((line) => ({
            product_id: line.product!.id,
            sku: line.product!.sku,
            name: line.product!.name,
            quantity: Number(line.quantity),
          })),
        },
      })
      .afterClosed()
      .subscribe((order) => {
        if (!order) return;
        this.toast.success('Orden creada desde el chat de IA.');
        this.reset();
        void this.router.navigate(['/sales-orders']);
      });
  }

  private scrollChat(): void {
    setTimeout(() => {
      const el = this.chatLog?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 30);
  }

  private focusComposer(): void {
    setTimeout(() => this.messageInput?.nativeElement.focus(), 0);
  }
}

function customerLabel(row: any): string {
  const company = String(row?.company_name ?? '').trim();
  if (company) return company;
  const name = [row?.name, row?.lastname].map((part) => String(part ?? '').trim()).filter(Boolean).join(' ');
  return name || String(row?.fiscal_razon_social ?? 'Cliente');
}
