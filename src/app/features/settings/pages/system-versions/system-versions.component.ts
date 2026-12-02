import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, ArrowLeft, ChevronDown } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { SystemVersionsService } from '../../services/system-versions.service';
import {
  SystemVersion,
  SystemVersionChannel,
} from '../../models/system-version.model';

interface VersionGroup {
  label: string;
  messages: string[];
}

/** Versión ya preparada para la plantilla (grupos por módulo y fecha). */
interface VersionEntry {
  item: SystemVersion;
  groups: VersionGroup[];
  date: Date | null;
  changeCount: number;
}

@Component({
  selector: 'app-system-versions',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule, SearchComponent, PageHeaderComponent],
  templateUrl: './system-versions.component.html',
  styleUrl: './system-versions.component.scss',
})
export class SystemVersionsComponent implements OnInit, OnDestroy {
  readonly ArrowLeft = ArrowLeft;
  readonly ChevronDown = ChevronDown;
  readonly pageSize = 8;

  // Estado que lee la plantilla (la app no usa zone.js): signals.
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly searchQuery = signal('');
  readonly page = signal(1);
  readonly totalPages = signal(0);
  readonly entries = signal<VersionEntry[]>([]);
  /** Versiones con las notas abiertas (la más reciente abre sola). */
  readonly expanded = signal<ReadonlySet<string>>(new Set());

  private request?: Subscription;
  private searchTimer = 0;

  constructor(private systemVersionsService: SystemVersionsService) {}

  ngOnInit(): void {
    this.fetch(1);
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    window.clearTimeout(this.searchTimer);
  }

  /** app-search ya espera 600ms antes de emitir; aquí solo se evita repetir la misma búsqueda. */
  onSearch(value: string): void {
    const next = value ?? '';
    if (next === this.searchQuery()) return;
    this.searchQuery.set(next);
    window.clearTimeout(this.searchTimer);
    this.searchTimer = window.setTimeout(() => this.fetch(1), 0);
  }

  clearSearch(): void {
    if (!this.searchQuery()) return;
    this.onSearch('');
  }

  previousPage(): void {
    if (this.page() <= 1 || this.loading()) {
      return;
    }
    this.fetch(this.page() - 1);
  }

  nextPage(): void {
    if (this.page() >= this.totalPages() || this.loading()) {
      return;
    }
    this.fetch(this.page() + 1);
  }

  isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  toggle(id: string): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** El título solo se muestra si dice algo más que "Versión X" (ya está en la etiqueta). */
  hasOwnTitle(item: SystemVersion): boolean {
    const title = (item.title || '').trim();
    return !!title && title.toLowerCase() !== `versión ${item.version}`.toLowerCase();
  }

  channelLabel(channel: SystemVersionChannel): string {
    if (channel === 'backend') return 'Servidor';
    if (channel === 'full') return 'Plataforma';
    return 'Aplicación';
  }

  /** Fecha y hora completas (tooltip de la fecha corta). */
  formatReleasedAt(value: string): string {
    const date = this.parseDate(value);
    if (!date) {
      return value;
    }
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }

  private groups(item: SystemVersion): VersionGroup[] {
    const groups: VersionGroup[] = [];
    const index = new Map<string, VersionGroup>();
    for (const change of item.changes ?? []) {
      const label = change.module_label || 'Plataforma';
      let group = index.get(label);
      if (!group) {
        group = { label, messages: [] };
        index.set(label, group);
        groups.push(group);
      }
      const message = (change.message || '').trim();
      if (message) {
        group.messages.push(message);
      }
    }
    return groups;
  }

  private parseDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const normalized = value.includes('T') ? value : value.replace(' ', 'T');
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private fetch(page: number): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set('');
    this.entries.set([]);
    this.request = this.systemVersionsService.page(page, this.pageSize, this.searchQuery()).subscribe({
      next: (response) => {
        const entries = (response?.data ?? []).map((item) => {
          const groups = this.groups(item);
          return {
            item,
            groups,
            date: this.parseDate(item.released_at),
            changeCount: groups.reduce((total, group) => total + Math.max(1, group.messages.length), 0),
          };
        });
        this.entries.set(entries);
        this.page.set(response?.page || page);
        this.totalPages.set(response?.totalPages || 0);
        // Con búsqueda se abren todas (para ver la coincidencia); sin ella, solo la más reciente
        // de la primera página.
        const open = this.searchQuery().trim()
          ? entries.map((entry) => entry.item.id)
          : (this.page() === 1 && entries[0] ? [entries[0].item.id] : []);
        this.expanded.set(new Set(open));
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.entries.set([]);
        const status = error?.status;
        this.errorMessage.set(status === 403
          ? 'Tu organización no tiene acceso al módulo de versiones.'
          : (error?.error?.message || 'No se pudo cargar el historial de versiones.'));
      },
    });
  }
}
