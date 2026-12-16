import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, Play, RefreshCw } from 'lucide-angular';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { SALES_ORDER_PERMISSIONS } from '../../../sales-orders/config/permissions.config';
import {
  BackgroundProcess,
  BackgroundProcessLog,
  BackgroundProcessesService,
} from '../../services/background-processes.service';

/** Qué significa cada evento de la bitácora. */
const EVENT_LABEL: Record<string, { label: string; tone: string }> = {
  waiting: { label: 'En espera', tone: 'warn' },
  hold: { label: 'Apartado', tone: 'info' },
  reserved: { label: 'Completa', tone: 'good' },
  released: { label: 'Liberado', tone: 'neutral' },
  run: { label: 'Corrida', tone: 'neutral' },
  error: { label: 'Error', tone: 'bad' },
};

const TRIGGER_LABEL: Record<string, string> = {
  receipt: 'Recepción',
  cron: 'Automático',
  manual: 'Manual',
  cancel: 'Cancelación',
  create: 'Alta de orden',
};

/**
 * Procesos en segundo plano: qué corre solo el sistema y su bitácora.
 * Hoy: «Surtir órdenes en espera» (Ventas · órdenes sin stock).
 */
@Component({
  selector: 'app-background-processes',
  standalone: true,
  imports: [DatePipe, RouterLink, LucideAngularModule, PageHeaderComponent, StatStripComponent, SearchComponent],
  templateUrl: './background-processes.component.html',
  styleUrl: './background-processes.component.scss',
})
export class BackgroundProcessesComponent implements OnInit {
  private readonly api = inject(BackgroundProcessesService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly Play = Play;
  readonly RefreshCw = RefreshCw;

  readonly processes = signal<BackgroundProcess[]>([]);
  readonly logs = signal<BackgroundProcessLog[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly loading = signal(true);
  readonly running = signal<string | null>(null);
  readonly event = signal<string | null>(null);
  readonly search = signal('');
  readonly canRun = signal(false);

  readonly stats = computed<StatStripItem[]>(() => {
    const process = this.processes()[0];
    const day = process?.last_24h ?? {};
    return [
      { key: null, label: 'Todo', count: this.event() === null ? this.total() : null, meta: 'Bitácora completa' },
      { key: 'waiting', label: 'En espera', count: process?.waiting_orders ?? 0, meta: 'Órdenes sin stock completo', tone: (process?.waiting_orders ?? 0) > 0 ? 'late' : 'default' },
      { key: 'hold', label: 'Apartados', count: day['hold'] ?? 0, meta: 'Últimas 24 h' },
      { key: 'reserved', label: 'Completas', count: day['reserved'] ?? 0, meta: 'Pasaron a Reservada · 24 h', tone: 'good' },
      { key: 'error', label: 'Errores', count: day['error'] ?? 0, meta: 'Últimas 24 h', tone: (day['error'] ?? 0) > 0 ? 'late' : 'default' },
    ];
  });

  ngOnInit(): void {
    this.canRun.set(this.auth.hasPermission(SALES_ORDER_PERMISSIONS.update));
    this.loadProcesses();
    this.loadLogs();
  }

  loadProcesses(): void {
    this.api.list().subscribe({
      next: (rows) => this.processes.set(rows ?? []),
      error: () => this.toast.error('No se pudieron cargar los procesos'),
    });
  }

  loadLogs(): void {
    this.loading.set(true);
    this.api
      .logs({ event: this.event() ?? undefined, search: this.search(), page: this.page(), limit: 50 })
      .subscribe({
        next: (res) => {
          this.logs.set(res?.data ?? []);
          this.total.set(res?.total ?? 0);
          this.totalPages.set(Math.max(1, res?.totalPages ?? 1));
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.toast.error('No se pudo cargar la bitácora');
        },
      });
  }

  filterEvent(key: string | null): void {
    this.event.set(key === 'waiting' && this.event() === 'waiting' ? null : key);
    this.page.set(1);
    this.loadLogs();
  }

  onSearch(value: string): void {
    this.search.set(String(value ?? '').trim());
    this.page.set(1);
    this.loadLogs();
  }

  goPage(delta: number): void {
    const next = Math.min(this.totalPages(), Math.max(1, this.page() + delta));
    if (next === this.page()) return;
    this.page.set(next);
    this.loadLogs();
  }

  refresh(): void {
    this.loadProcesses();
    this.loadLogs();
  }

  runNow(process: BackgroundProcess): void {
    if (this.running()) return;
    this.running.set(process.code);
    this.api.run(process.code).subscribe({
      next: (result) => {
        this.running.set(null);
        if (!result.enabled) {
          this.toast.warning('El proceso está apagado para esta organización.');
        } else if (!result.held_orders) {
          this.toast.info(`Sin cambios: ${result.checked} orden(es) en espera y aún no hay inventario para ellas.`);
        } else {
          this.toast.success(
            `${result.held_orders} orden(es) recibieron mercancía` +
              (result.reserved.length ? `; completas: ${result.reserved.join(', ')}` : '.'),
          );
        }
        this.refresh();
      },
      error: (error) => {
        this.running.set(null);
        this.toast.error(error?.error?.message || 'No se pudo correr el proceso');
      },
    });
  }

  eventLabel(event: string): string {
    return EVENT_LABEL[event]?.label ?? event;
  }

  eventTone(event: string): string {
    return EVENT_LABEL[event]?.tone ?? 'neutral';
  }

  triggerLabel(log: BackgroundProcessLog): string {
    const trigger = log.trigger_source ? TRIGGER_LABEL[log.trigger_source] ?? log.trigger_source : '';
    return [trigger, log.source_label].filter(Boolean).join(' · ');
  }

  quantity(log: BackgroundProcessLog): string {
    if (log.quantity === null || log.quantity === undefined) return '';
    const value = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 }).format(Number(log.quantity));
    return `${value}${log.uom ? ' ' + log.uom : ''}`;
  }
}
