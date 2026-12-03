import { Component, DestroyRef, Input, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { LucideAngularModule, ChevronRight, Sparkles, TrendingUp } from 'lucide-angular';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { PolluxErrorStateComponent } from '../../../../core/components/pollux-error-state/pollux-error-state.component';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { ProductDetailModalComponent } from '../../../settings/components/product-detail-modal/product-detail-modal.component';
import { AuthService } from '../../../../core/services/auth.service';
import { CustomerProductInsightsService } from '../../services/customer-product-insights.service';
import {
  MostPurchasedProduct,
  ProductInsightBase,
  RecommendedProduct,
} from '../../models/customer-product-insights.model';

/** Fila de "más comprados" ya preparada para la plantilla (ranking + participación). */
export interface PurchasedRankRow {
  item: MostPurchasedProduct;
  rank: number;
  /** Participación 0–100 sobre el total (monto; si no hay montos, cantidad). */
  share: number;
}

/** Tonos suaves para el avatar con iniciales cuando no hay foto. */
const AVATAR_TONES = ['blue', 'violet', 'emerald', 'amber', 'rose', 'cyan', 'slate'] as const;

@Component({
  selector: 'app-customer-product-insights',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, SpinnerComponent, PolluxErrorStateComponent],
  templateUrl: './customer-product-insights.component.html',
  styleUrl: './customer-product-insights.component.scss',
})
export class CustomerProductInsightsComponent implements OnInit {
  @Input({ required: true }) customerId!: string | number;

  readonly TrendingUp = TrendingUp;
  readonly Sparkles = Sparkles;
  readonly ChevronRight = ChevronRight;

  loading = signal(true);
  error = signal(false);
  mostPurchased = signal<MostPurchasedProduct[]>([]);
  recommended = signal<RecommendedProduct[]>([]);
  photoErrors = signal<ReadonlySet<string>>(new Set());

  /** Monto total de los productos listados (cabecera de la tarjeta). */
  readonly purchasedTotalAmount = computed(() =>
    this.mostPurchased().reduce((sum, p) => sum + (p.total_amount || 0), 0)
  );

  /** Ranking con barra proporcional. */
  readonly purchasedRows = computed<PurchasedRankRow[]>(() => {
    const list = this.mostPurchased();
    const byAmount = list.some((p) => p.total_amount > 0);
    const metric = (p: MostPurchasedProduct) => (byAmount ? p.total_amount : p.total_quantity) || 0;
    const max = Math.max(0, ...list.map(metric));
    return list.map((item, i) => ({
      item,
      rank: i + 1,
      share: max > 0 ? Math.max(4, Math.round((metric(item) / max) * 100)) : 0,
    }));
  });

  private readonly insightsService = inject(CustomerProductInsightsService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.loadInsights();
  }

  loadInsights(): void {
    if (this.customerId == null || this.customerId === '') return;
    if (!this.authService.hasPermission('customers:ComprasFrecuentes')) {
      this.mostPurchased.set([]);
      this.recommended.set([]);
      this.loading.set(false);
      this.error.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(false);

    this.insightsService
      .getInsights(this.customerId, {
        most_purchased_limit: 8,
        recommended_limit: 8,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.mostPurchased.set(data.most_purchased);
          this.recommended.set(data.recommended);
          this.photoErrors.set(new Set());
          this.loading.set(false);
        },
        error: () => {
          this.mostPurchased.set([]);
          this.recommended.set([]);
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }

  productName(item: ProductInsightBase): string {
    return item.name?.trim() || item.sku?.trim() || 'Producto';
  }

  /** Iniciales (máx. 2) para el avatar sin foto. */
  initials(item: ProductInsightBase): string {
    const words = this.productName(item)
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) return 'P';
    const first = words[0][0] ?? '';
    const second = words.length > 1 ? words[1][0] ?? '' : words[0][1] ?? '';
    return (first + second).toUpperCase();
  }

  /** Tono estable por producto para el avatar. */
  avatarTone(item: ProductInsightBase): string {
    const key = item.product_id || this.productName(item);
    let hash = 0;
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
    return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
  }

  timesLabel(item: MostPurchasedProduct): string {
    return item.times_ordered === 1 ? '1 compra' : `${item.times_ordered} compras`;
  }

  quantityLabel(item: MostPurchasedProduct): string {
    return `${this.formatQuantity(item.total_quantity)} uds`;
  }

  /** Texto anterior (se conserva para compatibilidad). */
  timesOrderedLabel(item: MostPurchasedProduct): string {
    const times = item.times_ordered;
    const timesText = times === 1 ? '1 vez' : `${times} veces`;
    if (!item.total_quantity) return timesText;
    return `${timesText} · ${this.formatQuantity(item.total_quantity)} uds`;
  }

  /** Categoría más específica disponible para el renglón secundario. */
  categoryLabel(item: ProductInsightBase): string | null {
    return item.subcategory_name || item.category_name || null;
  }

  formatMoney(value: number | null | undefined): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value ?? 0));
  }

  recommendedEmptyMessage(): string {
    return this.mostPurchased().length > 0
      ? 'No hay sugerencias por categoría por ahora'
      : 'Aún no hay compras registradas';
  }

  isSubcategoryReason(item: RecommendedProduct): boolean {
    return item.reason === 'same_subcategory';
  }

  hasPhoto(item: ProductInsightBase): boolean {
    return !!item.photo && !this.photoErrors().has(item.product_id);
  }

  onPhotoError(productId: string): void {
    const next = new Set(this.photoErrors());
    next.add(productId);
    this.photoErrors.set(next);
  }

  openProduct(item: ProductInsightBase): void {
    if (!item.product_id) return;
    this.dialog.open(ProductDetailModalComponent, {
      ...PRODUCT_DETAIL_DIALOG_CONFIG,
      data: {
        product: {
          id: item.product_id,
          name: item.name ?? undefined,
          sku: item.sku ?? undefined,
        },
        isNew: false,
      },
    });
  }

  private formatQuantity(value: number): string {
    if (!Number.isFinite(value)) return '0';
    if (Number.isInteger(value)) return String(value);
    return value.toLocaleString('es-MX', { maximumFractionDigits: 2 });
  }
}
