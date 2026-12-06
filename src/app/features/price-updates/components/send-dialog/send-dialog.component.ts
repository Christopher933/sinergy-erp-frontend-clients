import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  computed,
  signal,
} from '@angular/core';
import { ToastService } from '../../../../core/services/toast.service';
import { Recipient, SendResult, VersionList, VersionSummary } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import { shortDate, validityText } from '../../utils/price-update-calc';

interface Target {
  key: string;
  customer_id?: string;
  name: string;
  email: string;
  assigned: boolean;
  last_sent_at: string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Enviar una lista por correo: destinatarios (asignados, búsqueda o correo libre), formato y mensaje. */
@Component({
  selector: 'app-send-dialog',
  standalone: true,
  templateUrl: './send-dialog.component.html',
  styleUrl: './send-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SendDialogComponent implements OnInit, OnDestroy {
  @Input({ required: true }) version!: VersionSummary;
  @Input({ required: true }) list!: VersionList;
  @Output() closed = new EventEmitter<void>();
  @Output() sent = new EventEmitter<SendResult>();

  readonly loading = signal(true);
  readonly targets = signal<Target[]>([]);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly search = signal('');
  readonly searching = signal(false);
  readonly results = signal<Recipient[]>([]);
  readonly freeEmail = signal('');
  readonly pdf = signal(true);
  readonly xlsx = signal(false);
  readonly subject = signal('');
  readonly message = signal('');
  readonly sending = signal(false);
  readonly outcome = signal<SendResult | null>(null);

  readonly selectedCount = computed(() => this.selected().size);
  readonly formats = computed(() => {
    const out: Array<'pdf' | 'xlsx'> = [];
    if (this.pdf()) out.push('pdf');
    if (this.xlsx()) out.push('xlsx');
    return out;
  });
  readonly freeEmailValid = computed(() => EMAIL_RE.test(this.freeEmail().trim()));

  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
  ) {}

  ngOnInit(): void {
    this.subject.set(
      `Lista de precios ${this.list.name} · vigente ${validityText(this.version.valid_from, this.version.valid_to)}`,
    );
    this.api.recipients(this.version.id, this.list.id).subscribe({
      next: (response) => {
        const targets: Target[] = [];
        for (const recipient of response.assigned) {
          const email = recipient.email || recipient.additional_email;
          if (!email) continue;
          targets.push(this.toTarget(recipient, email));
        }
        this.targets.set(targets);
        // Se preseleccionan los asignados que aún no la recibieron en esta versión.
        this.selected.set(new Set(targets.filter((t) => !t.last_sent_at).map((t) => t.key)));
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.show('No se pudieron cargar los clientes', 'error');
      },
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
  }

  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    if (value.trim().length < 2) {
      this.results.set([]);
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searching.set(true);
      this.api.recipients(this.version.id, this.list.id, value).subscribe({
        next: (response) => {
          this.results.set(response.results);
          this.searching.set(false);
        },
        error: () => this.searching.set(false),
      });
    }, 280);
  }

  addResult(recipient: Recipient, email: string): void {
    const target = this.toTarget(recipient, email);
    this.addTarget(target);
    this.search.set('');
    this.results.set([]);
  }

  addFreeEmail(): void {
    const email = this.freeEmail().trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return;
    this.addTarget({ key: `email:${email}`, name: email, email, assigned: false, last_sent_at: null });
    this.freeEmail.set('');
  }

  isSelected(key: string): boolean {
    return this.selected().has(key);
  }

  toggle(key: string): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  selectAll(on: boolean): void {
    this.selected.set(new Set(on ? this.targets().map((t) => t.key) : []));
  }

  short(value: string | null): string {
    return shortDate(value);
  }

  submit(): void {
    if (this.sending() || !this.selectedCount() || !this.formats().length) return;
    const recipients = this.targets()
      .filter((target) => this.selected().has(target.key))
      .map((target) => ({ customer_id: target.customer_id, email: target.email }));
    this.sending.set(true);
    this.api
      .send(this.version.id, {
        list_id: this.list.id,
        formats: this.formats(),
        recipients,
        subject: this.subject().trim() || undefined,
        message: this.message().trim() || undefined,
      })
      .subscribe({
        next: (result) => {
          this.sending.set(false);
          this.outcome.set(result);
          this.sent.emit(result);
        },
        error: (err) => {
          this.sending.set(false);
          this.toast.show(err?.error?.message || 'No se pudo enviar', 'error');
        },
      });
  }

  private toTarget(recipient: Recipient, email: string): Target {
    return {
      key: `${recipient.customer_id}:${email.toLowerCase()}`,
      customer_id: recipient.customer_id,
      name: recipient.name,
      email,
      assigned: recipient.assigned,
      last_sent_at: recipient.last_sent_at,
    };
  }

  private addTarget(target: Target): void {
    const exists = this.targets().some((item) => item.email.toLowerCase() === target.email.toLowerCase());
    if (!exists) this.targets.update((list) => [target, ...list]);
    const key = exists
      ? this.targets().find((item) => item.email.toLowerCase() === target.email.toLowerCase())!.key
      : target.key;
    this.selected.update((current) => new Set([...current, key]));
  }
}
