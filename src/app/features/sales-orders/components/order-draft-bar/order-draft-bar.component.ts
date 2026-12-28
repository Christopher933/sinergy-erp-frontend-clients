import { Component, computed, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs/operators';
import { LucideAngularModule, ChevronDown, FileClock, Sparkles, X } from 'lucide-angular';
import { AlertDialogComponent } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { SalesOrderDraft, SalesOrderDraftService } from '../../services/sales-order-draft.service';
import { SalesOrderAiSessionService } from '../../services/sales-order-ai-session.service';

/** Pantallas de operación donde el aviso taparía botones. */
const HIDDEN_ON = [/^\/pos(\/|$|\?)/, /^\/driver/, /^\/warehouse-control/, /^\/logistics\/driver/];
const AI_ROUTE = '/sales-orders/ai';

/**
 * Ventanita de abajo: «Orden sin terminar». Sale si la captura se cerró sin crear la orden, en
 * cualquier vista. Solo hay borradores en organizaciones con la regla activa, así que en las demás
 * nunca aparece.
 */
@Component({
  selector: 'app-order-draft-bar',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './order-draft-bar.component.html',
  styleUrl: './order-draft-bar.component.scss',
})
export class OrderDraftBarComponent {
  readonly FileClock = FileClock;
  readonly Sparkles = Sparkles;
  readonly X = X;
  readonly ChevronDown = ChevronDown;

  private readonly drafts = inject(SalesOrderDraftService);
  private readonly ai = inject(SalesOrderAiSessionService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  private readonly url = signal(this.router.url);
  readonly expanded = signal(false);
  readonly opening = signal(false);

  readonly rows = computed(() => this.drafts.pending());
  readonly latest = computed(() => this.rows()[0] ?? null);
  readonly others = computed(() => this.rows().slice(1));
  /** La conversación con IA solo se anuncia fuera de su pantalla y si no hay ya una orden abierta de ella. */
  readonly aiPending = computed(
    () =>
      !this.url().startsWith(AI_ROUTE) &&
      (this.ai.messages().length > 0 || this.ai.lines().length > 0) &&
      !this.rows().some((row) => row.fromAi),
  );
  readonly aiDetail = computed(() => {
    const lines = this.ai.lines().length;
    const products = lines ? `${lines} ${lines === 1 ? 'producto' : 'productos'}` : 'conversación guardada';
    return this.ai.sending() ? 'La IA sigue leyendo el pedido…' : products;
  });
  readonly visible = computed(
    () => !HIDDEN_ON.some((rule) => rule.test(this.url())) && (this.rows().length > 0 || this.aiPending()),
  );

  constructor() {
    this.drafts.reload();
    this.ai.attach();
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.url.set(event.urlAfterRedirects);
        this.expanded.set(false);
      });
  }

  detail(draft: SalesOrderDraft): string {
    const products = `${draft.linesCount} ${draft.linesCount === 1 ? 'producto' : 'productos'}`;
    const total = draft.total > 0 ? ` · $${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(draft.total)}` : '';
    return `${products}${total} · ${this.ago(draft.savedAt)}`;
  }

  async resume(draft: SalesOrderDraft): Promise<void> {
    if (this.opening()) return;
    this.opening.set(true);
    try {
      // Se carga hasta que se necesita: el aviso vive en todas las pantallas.
      const { CreateSalesOrderModalComponent } = await import(
        '../create-sales-order-modal/create-sales-order-modal.component'
      );
      this.dialog
        .open(CreateSalesOrderModalComponent, {
          width: '1200px',
          maxWidth: '96vw',
          maxHeight: '92vh',
          panelClass: 'create-purchase-order-modal',
          data: { draftId: draft.id },
        })
        .afterClosed()
        .subscribe((created) => {
          if (!created) return;
          // La lista se refresca sola si ya estaba abierta.
          this.drafts.created$.next();
          if (!this.router.url.startsWith('/sales-orders')) return;
          if (this.router.url.startsWith(AI_ROUTE)) void this.router.navigate(['/sales-orders']);
        });
    } finally {
      this.opening.set(false);
    }
  }

  resumeAi(): void {
    void this.router.navigateByUrl(AI_ROUTE);
  }

  discard(draft: SalesOrderDraft): void {
    this.confirmDiscard(draft.customerName ? `la orden de ${draft.customerName}` : 'esta orden').subscribe((ok) => {
      if (ok) this.drafts.remove(draft.id);
    });
  }

  discardAi(): void {
    this.confirmDiscard('la conversación con la IA y los productos que ya tenía').subscribe((ok) => {
      if (ok) this.ai.clear();
    });
  }

  private confirmDiscard(what: string) {
    return this.dialog
      .open(AlertDialogComponent, {
        width: '400px',
        maxWidth: '92vw',
        data: {
          title: '¿Descartar el borrador?',
          message: `Se borra ${what}. No se puede recuperar.`,
          type: 'danger',
          text_accept: 'Descartar',
          text_cancel: 'Conservar',
        },
      })
      .afterClosed();
  }

  private ago(time: number): string {
    const minutes = Math.floor((Date.now() - time) / 60000);
    if (minutes < 1) return 'hace un momento';
    if (minutes < 60) return `hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `hace ${hours} h`;
    const days = Math.floor(hours / 24);
    return `hace ${days} ${days === 1 ? 'día' : 'días'}`;
  }
}
