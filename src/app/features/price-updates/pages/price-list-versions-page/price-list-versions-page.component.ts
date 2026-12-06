import { ChangeDetectionStrategy, Component, OnInit, computed, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { NewVersionDialogComponent } from '../../components/new-version-dialog/new-version-dialog.component';
import { PriceListGuideComponent } from '../../components/price-list-guide/price-list-guide.component';
import { PRICE_UPDATE_PERMISSIONS } from '../../config/permissions.config';
import {
  PriceListOption,
  VersionDetail,
  VersionDisplayStatus,
  VersionSummary,
} from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import { shortDate, validityText } from '../../utils/price-update-calc';
import { VERSION_STATUS } from '../../utils/version-status';

type Tab = 'versions' | 'guide';
type StatusFilter = VersionDisplayStatus | null;

/** Listado de versiones de listas de precio y pestaña de instrucciones. */
@Component({
  selector: 'app-price-list-versions-page',
  standalone: true,
  imports: [PageHeaderComponent, StatStripComponent, NewVersionDialogComponent, PriceListGuideComponent],
  templateUrl: './price-list-versions-page.component.html',
  styleUrl: './price-list-versions-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListVersionsPageComponent implements OnInit {
  readonly versions = signal<VersionSummary[]>([]);
  readonly priceLists = signal<PriceListOption[]>([]);
  readonly loading = signal(true);
  readonly tab = signal<Tab>('versions');
  readonly filter = signal<StatusFilter>(null);
  readonly showNew = signal(false);
  readonly canEdit: boolean;
  readonly status = VERSION_STATUS;

  readonly current = computed(() => this.versions().find((row) => row.status === 'published') ?? null);
  readonly draft = computed(() => this.versions().find((row) => row.status === 'draft') ?? null);
  readonly rows = computed(() => {
    const filter = this.filter();
    if (!filter) return this.versions();
    return this.versions().filter((row) =>
      filter === 'active' ? row.status === 'published' : row.display_status === filter,
    );
  });

  readonly stats = computed<StatStripItem[]>(() => {
    const current = this.current();
    const draft = this.draft();
    const history = this.versions().filter((row) => row.status === 'superseded').length;
    return [
      {
        key: null,
        label: 'Versiones',
        count: this.versions().length,
        meta: `${this.priceLists().length} listas activas`,
      },
      {
        key: 'active',
        label: current?.display_status === 'expired' ? 'Vigente · vencida' : 'Vigente',
        count: current ? `#${current.number}` : '—',
        amount: current ? current.name : 'Sin publicar',
        meta: current ? validityText(current.valid_from, current.valid_to) : 'Publica tu primera versión',
        tone: current?.display_status === 'expired' ? 'late' : 'good',
      },
      {
        key: 'draft',
        label: 'Borrador',
        count: draft ? 1 : 0,
        amount: draft ? draft.name : null,
        meta: draft ? `${draft.changed_products} productos con cambio` : 'Sin borrador abierto',
      },
      {
        key: 'superseded',
        label: 'Historial',
        count: history,
        meta: current ? `${current.customers_sent} clientes recibieron la vigente` : 'Versiones reemplazadas',
      },
    ];
  });

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    auth: AuthService,
  ) {
    this.canEdit = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.update);
  }

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('tab') === 'guide') this.tab.set('guide');
    this.load();
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'guide' ? 'guide' : null },
      replaceUrl: true,
    });
  }

  applyFilter(key: string | null): void {
    this.filter.set(this.filter() === key ? null : (key as StatusFilter));
  }

  primaryAction(): void {
    const draft = this.draft();
    if (draft) {
      this.open(draft);
      return;
    }
    this.showNew.set(true);
  }

  onCreated(detail: VersionDetail): void {
    this.showNew.set(false);
    this.toast.show(`Borrador "${detail.version.name}" listo`, 'success');
    this.router.navigate(['/price-updates', detail.version.id]);
  }

  open(row: VersionSummary): void {
    this.router.navigate(['/price-updates', row.id]);
  }

  short(value: string | null): string {
    return shortDate(value);
  }

  validity(row: VersionSummary): string {
    return validityText(row.valid_from, row.valid_to);
  }

  listsText(row: VersionSummary): string {
    const n = row.price_list_ids.length;
    if (row.status === 'draft') return `${row.editable_list_ids.length} de ${n} en edición`;
    return `${n} ${n === 1 ? 'lista' : 'listas'}`;
  }

  dateLine(row: VersionSummary): string {
    if (row.status === 'draft') {
      return `Creada ${shortDate(row.created_at)}${row.created_by_name ? ` · ${row.created_by_name}` : ''}`;
    }
    return `Publicada ${shortDate(row.published_at)}${row.published_by_name ? ` · ${row.published_by_name}` : ''}`;
  }

  private load(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (response) => {
        this.versions.set(response.data);
        this.priceLists.set(response.price_lists);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.show('No se pudieron cargar las versiones', 'error');
      },
    });
  }
}
