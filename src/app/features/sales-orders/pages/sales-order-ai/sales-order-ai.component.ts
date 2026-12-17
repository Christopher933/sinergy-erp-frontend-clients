import { Component, ElementRef, HostListener, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import {
  LucideAngularModule,
  Check,
  CircleAlert,
  CircleHelp,
  FileSpreadsheet,
  FileText,
  Mic,
  MicOff,
  Paperclip,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
  RotateCcw,
} from 'lucide-angular';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { AiOrderCustomer, AiOrderLine, AiOrderProduct, AiService } from '../../../../core/services/ai.service';
import { AuthService } from '../../../../core/services/auth.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downscaleImage } from '../../../../core/utils/image-downscale.util';
import { Branch } from '../../../settings/models/branch.model';
import { BranchService } from '../../../settings/services/branch.service';
import { FiscalConfigurationService } from '../../../settings/services/fiscal-configuration.service';
import { SalesTabsComponent } from '../../components/sales-tabs/sales-tabs.component';
import { CreateSalesOrderModalComponent } from '../../components/create-sales-order-modal/create-sales-order-modal.component';
import {
  SalesOrderCreationSettings,
  defaultSalesOrderCreationSettings,
  estimatedDateRequired,
  orderRouteRequired,
  showEstimatedDeliveryDate,
  showOrderRoute,
} from '../../models/sales-order-creation-settings.model';
import { SalesOrderSaleScope } from '../../models/sales-order.model';
import { SalesOrderService } from '../../services/sales-order.service';

type FileKind = 'image' | 'pdf' | 'sheet';

interface ChatFile {
  name: string;
  kind: FileKind;
  url: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  files: ChatFile[];
  error?: boolean;
}

interface Attachment extends ChatFile {
  file: File;
}

/** Datos de la orden (los mismos del alta, con las reglas de Configuración › Órdenes de venta). */
export interface AiOrderData {
  expected_delivery_date: string;
  expected_delivery_time: string;
  fiscal_configuration_id: string;
  billing_branch_id: string;
  sale_scope: SalesOrderSaleScope;
  currency: 'MXN' | 'USD';
  requires_selection_assembly: boolean;
  for_shipping: boolean;
  route_id: string;
  notes: string;
}

const MAX_ATTACHMENTS = 6;
const SHEET_RE = /\.(xlsx|xlsm|xls|csv|ods)$/i;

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
 * Crear orden con IA: chat con texto, voz, fotos, PDF y Excel (la orden de compra del cliente).
 * La IA arma el borrador; cada renglón dice si se encontró en el catálogo, si hay que elegir entre
 * opciones o si no se encontró. Los datos de la orden siguen la configuración de la empresa.
 * Con todo resuelto se abre el alta normal ya llena, en Productos.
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
  readonly FileSpreadsheet = FileSpreadsheet;
  readonly FileText = FileText;
  readonly Mic = Mic;
  readonly MicOff = MicOff;
  readonly Paperclip = Paperclip;
  readonly Search = Search;
  readonly Send = Send;
  readonly Sparkles = Sparkles;
  readonly Trash2 = Trash2;
  readonly X = X;
  readonly RotateCcw = RotateCcw;

  private readonly ai = inject(AiService);
  private readonly auth = inject(AuthService);
  private readonly customers = inject(CustomerService);
  private readonly salesOrders = inject(SalesOrderService);
  private readonly fiscalService = inject(FiscalConfigurationService);
  private readonly branchService = inject(BranchService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  @ViewChild('chatLog') chatLog?: ElementRef<HTMLElement>;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild('messageInput') messageInput?: ElementRef<HTMLTextAreaElement>;

  readonly accept = 'image/*,.pdf,application/pdf,.xlsx,.xls,.xlsm,.csv,.ods';

  readonly messages = signal<ChatMessage[]>([]);
  readonly lines = signal<AiOrderLine[]>([]);
  readonly draft = signal('');
  readonly attachments = signal<Attachment[]>([]);
  readonly sending = signal(false);
  readonly dragOver = signal(false);
  /** Foto abierta en grande. */
  readonly preview = signal<string | null>(null);

  // Cliente
  readonly customer = signal<AiOrderCustomer | null>(null);
  readonly customerOptions = signal<AiOrderCustomer[]>([]);
  readonly customerHint = signal<string | null>(null);
  readonly customerSearch = signal('');
  readonly customerResults = signal<AiOrderCustomer[]>([]);
  readonly customerActive = signal(0);
  readonly customerPickerOpen = signal(false);

  // Búsqueda manual de producto (un renglón a la vez)
  readonly searchIndex = signal<number | null>(null);
  readonly searchTerm = signal('');
  readonly searchResults = signal<AiOrderProduct[]>([]);
  readonly searchActive = signal(0);
  readonly searching = signal(false);

  // Datos de la orden
  readonly settings = signal<SalesOrderCreationSettings>(defaultSalesOrderCreationSettings());
  readonly fiscalConfigs = signal<any[]>([]);
  readonly branches = signal<Branch[]>([]);
  readonly order = signal<AiOrderData>({
    expected_delivery_date: todayTijuana(),
    expected_delivery_time: '',
    fiscal_configuration_id: '',
    billing_branch_id: '',
    sale_scope: 'inventory',
    currency: 'MXN',
    requires_selection_assembly: false,
    for_shipping: false,
    route_id: '',
    notes: '',
  });

  // Voz
  readonly speechSupported = !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  readonly recording = signal(false);
  private recognition: SpeechRecognitionLike | null = null;
  private speechBase = '';

  private readonly productSearch$ = new Subject<string>();
  private readonly customerSearch$ = new Subject<string>();
  private readonly subs = new Subscription();
  /** URLs de vista previa (se liberan al salir o empezar otra conversación). */
  private readonly objectUrls = new Set<string>();

  // ---------- Reglas de campos (mismas del alta) ----------
  private readonly fields = computed(() => this.settings().fields);
  readonly showDate = computed(() => showEstimatedDeliveryDate(this.fields(), this.order().for_shipping));
  readonly dateRequired = computed(() => estimatedDateRequired(this.fields(), this.order().for_shipping));
  readonly showBranch = computed(() => !!this.fields().billing_branch_id?.visible && this.branches().length !== 1);
  readonly showScope = computed(() => !!this.fields().sale_scope?.visible);
  readonly showCurrency = computed(() => !!this.fields().currency?.visible);
  readonly showAssembly = computed(
    () => !!this.fields().requires_selection_assembly?.visible && this.order().sale_scope !== 'services',
  );
  readonly showShipping = computed(() => !!this.fields().for_shipping?.visible);
  readonly showRoute = computed(() =>
    showOrderRoute(this.fields(), this.settings().routes_enabled, this.order().for_shipping),
  );
  readonly routeRequired = computed(() =>
    orderRouteRequired(this.fields(), this.settings().routes_enabled, this.order().for_shipping),
  );
  readonly showNotes = computed(() => !!this.fields().notes?.visible);
  readonly notesRequired = computed(() => !!this.fields().notes?.visible && !!this.fields().notes?.required);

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
    const order = this.order();
    if (!this.customer()) out.push('elige el cliente');
    if (!order.fiscal_configuration_id) out.push('elige la razón social');
    if (!order.billing_branch_id) out.push('elige la sucursal');
    if (this.showDate() && this.dateRequired() && !order.expected_delivery_date) out.push('pon la fecha');
    if (this.showRoute() && this.routeRequired() && !order.route_id) out.push('elige la ruta');
    if (this.notesRequired() && !order.notes.trim()) out.push('escribe las notas');
    if (!this.lines().length) out.push('agrega productos');
    if (counts.ambiguous) out.push(`elige ${counts.ambiguous === 1 ? '1 producto' : counts.ambiguous + ' productos'}`);
    if (counts.missing) out.push(`busca ${counts.missing === 1 ? '1 producto' : counts.missing + ' productos'} no encontrados`);
    if (counts.noQty) out.push('pon las cantidades que faltan');
    return out;
  });

  constructor() {
    // Pedido que viene del Asistente IA (?prompt=…): queda escrito, el usuario lo envía.
    const prompt = this.route.snapshot.queryParamMap.get('prompt');
    if (prompt) this.draft.set(prompt);
    this.subs.add(
      this.productSearch$
        .pipe(
          debounceTime(250),
          distinctUntilChanged(),
          switchMap((term) => {
            if (term.trim().length < 2) return of([] as AiOrderProduct[]);
            this.searching.set(true);
            return this.ai
              .searchOrderProducts(term.trim(), this.order().billing_branch_id || null)
              .pipe(catchError(() => of([] as AiOrderProduct[])));
          }),
        )
        .subscribe((rows) => {
          this.searching.set(false);
          this.searchResults.set(rows);
          this.searchActive.set(0);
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
          this.customerResults.set(rows.map(toCustomerOption));
          this.customerActive.set(0);
        }),
    );
    this.loadOrderSetup();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
    this.stopRecording();
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }

  @HostListener('document:keydown.escape')
  closePreview(): void {
    if (this.preview()) this.preview.set(null);
  }

  // ---------- Datos de la orden ----------

  /** Carga configuración y razones sociales, y pone los valores iniciales como el alta. */
  private loadOrderSetup(): void {
    forkJoin([
      this.salesOrders.getCreationSettings().pipe(catchError(() => of(defaultSalesOrderCreationSettings()))),
      this.fiscalService.listFiscalConfigurations({ status: 'active', limit: 100 } as any).pipe(catchError(() => of(null))),
    ]).subscribe(([settings, fiscal]) => {
      this.settings.set(settings);
      const configs: any[] = (fiscal as any)?.data ?? [];
      this.fiscalConfigs.set(configs);

      const f = settings.fields;
      const scope = f.sale_scope?.default_value;
      const currency = f.currency?.default_value;
      this.patchOrder({
        expected_delivery_date: deliveryDefault(f.expected_delivery_date?.default_value ?? null),
        sale_scope: scope === 'services' || scope === 'combined' ? scope : 'inventory',
        currency: currency === 'USD' ? 'USD' : 'MXN',
        requires_selection_assembly: f.requires_selection_assembly?.default_value === true && scope !== 'services',
        for_shipping: f.for_shipping?.default_value === true,
        notes: typeof f.notes?.default_value === 'string' ? f.notes.default_value : '',
      });

      // Razón social: la del usuario; si no, la predeterminada; si no, la primera.
      const mine = this.auth.getDefaultListFiscalConfigurationId() || this.auth.getFiscalConfigurationId();
      const pick =
        configs.find((row) => row.id === mine) ||
        configs.find((row) => row.is_default === true || row.is_default === 1) ||
        configs[0];
      if (pick?.id) this.onFiscalChange(String(pick.id));
    });
  }

  patchOrder(patch: Partial<AiOrderData>): void {
    this.order.update((current) => ({ ...current, ...patch }));
  }

  onFiscalChange(fiscalId: string): void {
    this.patchOrder({ fiscal_configuration_id: fiscalId, billing_branch_id: '' });
    this.branches.set([]);
    if (!fiscalId) return;
    // Mesa de control y Requiere envío propios de la razón social.
    const row = (this.settings().manual_caja ?? []).find((item) => item.id === fiscalId);
    const f = this.fields();
    const assembly = row?.default_selection_assembly ?? f.requires_selection_assembly?.default_value === true;
    const shipping = row?.default_for_shipping ?? f.for_shipping?.default_value === true;
    this.patchOrder({
      requires_selection_assembly: this.order().sale_scope === 'services' ? false : assembly,
      for_shipping: shipping,
    });
    this.branchService
      .getBranches(fiscalId)
      .pipe(catchError(() => of([] as Branch[])))
      .subscribe((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        this.branches.set(list);
        const mine = this.auth.getDefaultListBillingBranchId() || this.auth.getBillingBranchId();
        const hidden = !this.fields().billing_branch_id?.visible;
        const pick =
          list.find((branch) => branch.id === mine) ||
          (list.length === 1 || hidden ? list[0] : null);
        if (pick) this.patchOrder({ billing_branch_id: pick.id });
      });
  }

  onScopeChange(scope: SalesOrderSaleScope): void {
    this.patchOrder({ sale_scope: scope, ...(scope === 'services' ? { requires_selection_assembly: false } : {}) });
  }

  onShippingChange(on: boolean): void {
    const clearRoute = !on && this.fields().route_id?.only_when_shipping !== false;
    this.patchOrder({ for_shipping: on, ...(clearRoute ? { route_id: '' } : {}) });
  }

  branchLabel(branch: Branch): string {
    return branch.code?.trim() || branch.display_name?.trim() || branch.name?.trim() || '—';
  }

  // ---------- Chat ----------

  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  /** La caja crece con el texto (hasta 160 px). */
  autoGrow(el: HTMLTextAreaElement): void {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  send(): void {
    const text = this.draft().trim();
    const files = this.attachments();
    if (this.sending() || (!text && !files.length)) return;
    this.stopRecording();

    const userMessage: ChatMessage = {
      role: 'user',
      text,
      files: files.map(({ name, kind, url }) => ({ name, kind, url })),
    };
    const history = this.messages()
      .filter((message) => !message.error && message.text)
      .map((message) => ({ role: message.role, text: message.text }));
    this.messages.update((list) => [...list, userMessage]);
    this.draft.set('');
    this.attachments.set([]);
    this.sending.set(true);
    if (this.messageInput) this.messageInput.nativeElement.style.height = 'auto';
    this.scrollChat();

    void Promise.all(
      files.map(async (item) => ({
        blob: item.kind === 'image' ? await downscaleImage(item.file, 1800, 0.85) : item.file,
        name: item.kind === 'image' ? item.name.replace(/\.[^.]+$/, '') + '.jpg' : item.name,
      })),
    ).then((payload) => {
      this.ai
        .salesOrderTurn({
          message: text,
          files: payload,
          history,
          lines: this.lines().map((line) => ({
            ref: line.ref,
            quantity: line.quantity,
            unit: line.unit,
            product_id: line.status === 'found' && line.product ? line.product.id : null,
          })),
          customerId: this.customer()?.id ?? null,
          branchId: this.order().billing_branch_id || null,
        })
        .subscribe({
          next: (result) => {
            this.sending.set(false);
            this.messages.update((list) => [...list, { role: 'assistant', text: result.reply, files: [] }]);
            this.lines.set(result.lines);
            // "Para mañana": la IA pone la fecha que pidió el cliente.
            if (result.delivery_date) this.patchOrder({ expected_delivery_date: result.delivery_date });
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
                files: [],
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
    this.attachments.set([]);
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.objectUrls.clear();
    this.closeSearch();
    this.focusComposer();
  }

  // ---------- Archivos ----------

  openFilePicker(): void {
    this.fileInput?.nativeElement.click();
  }

  onFilesPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? []));
    input.value = '';
  }

  /** Ctrl+V de una captura o archivo en el cuadro de texto. */
  onPaste(event: ClipboardEvent): void {
    const files = Array.from(event.clipboardData?.files ?? []);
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
    this.attachments.update((list) => list.filter((_, i) => i !== index));
  }

  /** Abre el archivo: la foto en grande; el PDF en otra pestaña. */
  openFile(file: ChatFile): void {
    if (file.kind === 'image') this.preview.set(file.url);
    else if (file.kind === 'pdf') window.open(file.url, '_blank', 'noopener');
  }

  private addFiles(files: File[]): void {
    const accepted = files
      .map((file) => ({ file, kind: fileKind(file) }))
      .filter((item): item is { file: File; kind: FileKind } => item.kind !== null);
    if (accepted.length < files.length) this.toast.warning('Solo se aceptan fotos, PDF y Excel (o CSV).');
    const room = MAX_ATTACHMENTS - this.attachments().length;
    if (accepted.length > room) this.toast.warning(`Máximo ${MAX_ATTACHMENTS} archivos por mensaje.`);
    const added = accepted.slice(0, Math.max(0, room)).map(({ file, kind }) => {
      const url = URL.createObjectURL(file);
      this.objectUrls.add(url);
      return { file, kind, name: file.name || 'archivo', url };
    });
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
    if (customer.default_route_id && !this.order().route_id) this.patchOrder({ route_id: customer.default_route_id });
  }

  changeCustomer(): void {
    this.customerPickerOpen.set(true);
    this.customerSearch.set('');
    this.customerResults.set([]);
    setTimeout(() => (document.getElementById('ai-customer-search') as HTMLInputElement | null)?.focus(), 0);
  }

  onCustomerSearch(value: string): void {
    this.customerSearch.set(value);
    this.customerSearch$.next(value);
  }

  /** Flechas para moverse en la lista de clientes; Enter elige; Esc cierra. */
  onCustomerKeydown(event: KeyboardEvent): void {
    const rows = this.customerResults();
    if (event.key === 'Escape') {
      this.customerResults.set([]);
      if (this.customer()) this.customerPickerOpen.set(false);
      return;
    }
    if (!rows.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.customerActive.set((this.customerActive() + step + rows.length) % rows.length);
      scrollActiveIntoView('.sai-results--customer');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = rows[this.customerActive()];
      if (row) this.pickCustomer(row);
    }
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

  setNote(index: number, value: string): void {
    const note = String(value ?? '');
    this.lines.update((rows) => rows.map((line, i) => (i === index ? { ...line, note: note || null } : line)));
  }

  /** Unidad abreviada a la derecha de la cantidad ("kilos" → "kg", "cajas" → "cja"). */
  unitShort(unit: string | null | undefined): string {
    const raw = String(unit ?? '').trim().toLowerCase();
    if (!raw) return '';
    const key = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\.$/, '');
    const map: Record<string, string> = {
      kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogramo: 'kg', kilogramos: 'kg',
      g: 'g', gr: 'g', gramo: 'g', gramos: 'g',
      caja: 'cja', cajas: 'cja', cja: 'cja',
      pieza: 'pza', piezas: 'pza', pza: 'pza', pzas: 'pza', pz: 'pza',
      manojo: 'mjo', manojos: 'mjo',
      litro: 'L', litros: 'L', lt: 'L', l: 'L',
      bolsa: 'bol', bolsas: 'bol', paquete: 'paq', paquetes: 'paq',
      docena: 'doc', docenas: 'doc', costal: 'cos', costales: 'cos',
      arpilla: 'arp', arpillas: 'arp', rollo: 'rol', rollos: 'rol',
    };
    return map[key] ?? (raw.length > 4 ? raw.slice(0, 3) : raw);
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

  /** Flechas en los resultados del producto; Enter elige; Esc cierra. */
  onProductSearchKeydown(event: KeyboardEvent, index: number): void {
    if (event.key === 'Escape') {
      this.closeSearch();
      return;
    }
    const rows = this.searchResults();
    if (!rows.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.searchActive.set((this.searchActive() + step + rows.length) % rows.length);
      scrollActiveIntoView('.sai-results--product');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const row = rows[this.searchActive()];
      if (row) this.chooseProduct(index, row);
    }
  }

  closeSearch(): void {
    this.searchIndex.set(null);
    this.searchTerm.set('');
    this.searchResults.set([]);
  }

  /** Nombre del producto en formato título ("MANZANA VERDE" → "Manzana Verde"). */
  pname(name: string | null | undefined): string {
    return titleCase(name);
  }

  /** "Stock 659 kilo" / "Sin stock". */
  stockLabel(product: AiOrderProduct | null | undefined): string {
    const qty = Number(product?.stock ?? 0);
    if (!(qty > 0)) return 'Sin stock';
    const formatted = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(qty);
    return `Stock ${formatted}${product?.stock_uom ? ' ' + product.stock_uom.toLowerCase() : ''}`;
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

    const order = this.order();
    this.dialog
      .open(CreateSalesOrderModalComponent, {
        width: '1200px',
        maxWidth: '96vw',
        maxHeight: '92vh',
        panelClass: 'create-purchase-order-modal',
        data: {
          customerId: customer.id,
          customerName: customer.name,
          aiOrder: {
            ...order,
            expected_delivery_date: this.showDate() ? order.expected_delivery_date : '',
            expected_delivery_time: this.showDate() ? order.expected_delivery_time : '',
            route_id: this.showRoute() ? order.route_id : '',
          },
          aiLines: lines.map((line) => ({
            product_id: line.product!.id,
            sku: line.product!.sku,
            name: line.product!.name,
            quantity: Number(line.quantity),
            note: (line.note || '').trim() || null,
          })),
        },
      })
      .afterClosed()
      .subscribe((created) => {
        if (!created) return;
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

function fileKind(file: File): FileKind | null {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (SHEET_RE.test(file.name) || /spreadsheet|excel|csv/i.test(file.type)) return 'sheet';
  return null;
}

/** Cliente de la búsqueda: su nombre primero; la empresa como detalle. */
function toCustomerOption(row: any): AiOrderCustomer {
  const fullName = [row?.name, row?.lastname].map((part) => String(part ?? '').trim()).filter(Boolean).join(' ');
  const company = String(row?.company_name ?? '').trim() || String(row?.fiscal_razon_social ?? '').trim();
  const name = fullName || company || 'Cliente';
  return {
    id: String(row.id),
    name,
    detail: company && company.toLowerCase() !== name.toLowerCase() ? company : null,
    default_route_id: row?.default_route_id ?? null,
  };
}

/** "MANZANA VERDE #1" → "Manzana Verde #1"; conectores en minúscula. */
function titleCase(value: string | null | undefined): string {
  const small = new Set(['de', 'del', 'la', 'el', 'y', 'en', 'con', 'sin', 'para', 'por', 'a', 'al', 'los', 'las']);
  return String(value ?? '')
    .toLowerCase()
    .split(/(\s+)/)
    .map((word, index) => {
      if (!word.trim() || (index > 0 && small.has(word))) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join('');
}

function todayTijuana(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Igual que el alta: fecha fija de la configuración o, si no, hoy. */
function deliveryDefault(value: string | boolean | null): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return todayTijuana();
}

function scrollActiveIntoView(listSelector: string): void {
  setTimeout(() => document.querySelector(`${listSelector} .is-active`)?.scrollIntoView({ block: 'nearest' }), 0);
}
