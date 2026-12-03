import { CommonModule } from '@angular/common';
import { Component, OnInit, TemplateRef, ViewChild, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ArrowLeft, Bell, Edit2, LucideAngularModule, Plus, Send, Trash2 } from 'lucide-angular';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig, IPaginationEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';
import { NotificationRuleDialogComponent } from '../../components/notification-rule-dialog/notification-rule-dialog.component';
import { NOTIFICATIONS_PERMISSIONS } from '../../config/permissions.config';
import {
  CHANNEL_LABELS,
  DELIVERY_STATUS_LABELS,
  NotificationChannel,
  NotificationDefaults,
  NotificationDelivery,
  NotificationDeliveryStatus,
  NotificationRule,
} from '../../models/notification.model';
import { NotificationsService } from '../../services/notifications.service';

type Tab = 'rules' | 'history';

/**
 * Configuración › Comunicación › Notificaciones.
 * Reglas (recordatorio de pago vencido) y su historial de envíos.
 * Estructura base: src/app/core/docs/UI_LIST_PAGE_STANDARD.md
 */
@Component({
  selector: 'app-notifications-settings',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule, PageHeaderComponent, StatStripComponent, DatatableWrapperComponent],
  templateUrl: './notifications-settings.component.html',
  styleUrl: './notifications-settings.component.scss',
})
export class NotificationsSettingsComponent implements OnInit {
  @ViewChild('rulesTemplate') rulesTemplate!: TemplateRef<unknown>;
  @ViewChild('historyTemplate') historyTemplate!: TemplateRef<unknown>;

  readonly ArrowLeft = ArrowLeft;
  readonly Bell = Bell;
  readonly Edit2 = Edit2;
  readonly Plus = Plus;
  readonly Send = Send;
  readonly Trash2 = Trash2;

  private readonly service = inject(NotificationsService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly canCreate = this.auth.hasPermission(NOTIFICATIONS_PERMISSIONS.create);
  readonly canUpdate = this.auth.hasPermission(NOTIFICATIONS_PERMISSIONS.update);
  readonly canDelete = this.auth.hasPermission(NOTIFICATIONS_PERMISSIONS.delete);
  readonly canSend = this.auth.hasPermission(NOTIFICATIONS_PERMISSIONS.send);

  readonly tab = signal<Tab>('rules');
  readonly rules = signal<NotificationRule[]>([]);
  readonly loading = signal(false);
  readonly defaults = signal<NotificationDefaults | null>(null);
  readonly busyRuleId = signal<string | null>(null);

  readonly deliveries = signal<NotificationDelivery[]>([]);
  readonly statusFilter = signal('');
  readonly channelFilter = signal('');

  readonly rulesTable = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Nombre', prop: 'name', sortable: false, canAutoResize: true, width: 240 },
      { name: 'Canales', prop: 'channels', sortable: false, canAutoResize: true, width: 150 },
      { name: 'Horario', prop: 'schedule', sortable: false, canAutoResize: true, width: 200 },
      { name: 'Estado', prop: 'enabled', sortable: false, canAutoResize: true, width: 120 },
      { name: 'Último envío', prop: 'last_run_at', sortable: false, canAutoResize: true, width: 120 },
      { name: '', prop: 'actions', sortable: false, canAutoResize: false, width: 120 },
    ],
    externalPaging: false,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin notificaciones', subtitle: 'Crea un recordatorio de pago' },
    columnMode: 'force',
    reorderable: false,
  });

  readonly historyTable = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Fecha', prop: 'created_at', sortable: false, canAutoResize: true, width: 120 },
      { name: 'Cliente', prop: 'customer', sortable: false, canAutoResize: true, width: 230 },
      { name: 'Canal', prop: 'channel', sortable: false, canAutoResize: true, width: 100 },
      { name: 'Estado', prop: 'status', sortable: false, canAutoResize: true, width: 220 },
      { name: 'Origen', prop: 'trigger', sortable: false, canAutoResize: true, width: 180 },
      { name: 'Destino', prop: 'recipient', sortable: false, canAutoResize: true, width: 170 },
    ],
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin envíos', subtitle: 'Aquí aparecen los recordatorios enviados' },
    columnMode: 'force',
    reorderable: false,
  });

  readonly stats = computed<StatStripItem[]>(() => {
    const rows = this.rules();
    const active = rows.filter((rule) => rule.enabled);
    const lastRun = rows
      .map((rule) => rule.last_run_at)
      .filter((value): value is string => !!value)
      .sort()
      .pop();
    return [
      { key: 'total', label: 'Notificaciones', count: rows.length, meta: 'Reglas registradas', clickable: false },
      {
        key: 'active',
        label: 'Activas',
        count: active.length,
        meta: active.length ? 'Se envían solas' : 'Ninguna se envía sola',
        tone: active.length ? 'good' : 'default',
        clickable: false,
      },
      {
        key: 'last',
        label: 'Último envío programado',
        amount: lastRun ? this.formatDate(lastRun) : '—',
        meta: lastRun ? 'Hora de Tijuana' : 'Aún no hay envíos programados',
        clickable: false,
      },
    ];
  });

  ngOnInit(): void {
    this.loadRules();
    this.service.defaults().subscribe({
      next: (defaults) => this.defaults.set(defaults),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo cargar la configuración')),
    });
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'history' && !this.deliveries().length) this.loadDeliveries(1);
  }

  loadRules(): void {
    this.loading.set(true);
    this.rulesTable.update((config) => ({ ...config, loading: true }));
    this.service.rules().subscribe({
      next: (response) => {
        this.rules.set(response.data);
        this.loading.set(false);
        this.rulesTable.update((config) => ({ ...config, rows: response.data, totalResults: response.data.length, loading: false }));
      },
      error: (error) => {
        this.loading.set(false);
        this.rulesTable.update((config) => ({ ...config, loading: false }));
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudieron cargar las notificaciones'));
      },
    });
  }

  loadDeliveries(page = this.historyTable().page): void {
    const limit = this.historyTable().limit;
    this.historyTable.update((config) => ({ ...config, loading: true, page }));
    this.service
      .deliveries({ page, limit, status: this.statusFilter(), channel: this.channelFilter() })
      .subscribe({
        next: (response) => {
          this.deliveries.set(response.data);
          this.historyTable.update((config) => ({
            ...config,
            rows: response.data,
            totalResults: response.total,
            hasNext: response.hasNext,
            loading: false,
          }));
        },
        error: (error) => {
          this.historyTable.update((config) => ({ ...config, loading: false }));
          this.toast.error(resolveHttpErrorMessage(error, 'No se pudo cargar el historial'));
        },
      });
  }

  onHistoryPage(event: IPaginationEvent): void {
    this.historyTable.update((config) => ({ ...config, limit: event.limit }));
    this.loadDeliveries(event.page);
  }

  setStatusFilter(value: string): void {
    this.statusFilter.set(value);
    this.loadDeliveries(1);
  }

  setChannelFilter(value: string): void {
    this.channelFilter.set(value);
    this.loadDeliveries(1);
  }

  openEditor(rule: NotificationRule | null = null): void {
    const defaults = this.defaults();
    if (!defaults) return;
    if (rule ? !this.canUpdate : !this.canCreate) return;
    this.dialog
      .open(NotificationRuleDialogComponent, {
        width: '980px',
        maxWidth: '100vw',
        panelClass: 'stm-modal-panel',
        autoFocus: false,
        data: { rule, defaults },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.loadRules();
      });
  }

  toggleEnabled(rule: NotificationRule): void {
    if (!this.canUpdate || this.busyRuleId()) return;
    this.busyRuleId.set(rule.id);
    this.service.updateRule(rule.id, { enabled: !rule.enabled }).subscribe({
      next: (updated) => {
        this.busyRuleId.set(null);
        this.replaceRule(updated);
        this.toast.success(updated.enabled ? 'Notificación activada' : 'Notificación desactivada');
      },
      error: (error) => {
        this.busyRuleId.set(null);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo cambiar el estado'));
      },
    });
  }

  /** "Enviar ahora a todos los vencidos": primero cuenta quién lo recibiría y pide confirmación. */
  sendNow(rule: NotificationRule): void {
    if (!this.canSend || this.busyRuleId()) return;
    this.busyRuleId.set(rule.id);
    this.service.previewRule(rule.id).subscribe({
      next: (preview) => {
        this.busyRuleId.set(null);
        if (!preview.customers) {
          this.toast.info('Hoy no hay clientes con pagos vencidos para esta notificación');
          return;
        }
        const people = preview.customers === 1 ? '1 cliente' : `${preview.customers} clientes`;
        const contracts = preview.contracts === 1 ? '1 contrato' : `${preview.contracts} contratos`;
        const channels = rule.channels
          .filter((channel) => channel !== 'sms')
          .map((channel) => CHANNEL_LABELS[channel])
          .join(' y ');
        const data: ConfirmDialogData = {
          title: 'Enviar a todos los vencidos',
          message:
            `Se enviará el recordatorio a ${people} (${contracts}) por ${channels}. ` +
            `Total vencido: ${preview.totals.map((entry) => entry.total_label).join(' + ')}. ` +
            'Los mensajes de WhatsApp salen en cola, uno por uno.',
          confirmText: `Enviar a ${people}`,
          cancelText: 'Cancelar',
          isDangerous: true,
        };
        this.dialog
          .open(ConfirmDialogComponent, { width: '440px', maxWidth: '95vw', autoFocus: false, data })
          .afterClosed()
          .subscribe((confirmed) => {
            if (confirmed === true) this.executeSendNow(rule);
          });
      },
      error: (error) => {
        this.busyRuleId.set(null);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo consultar a quién se enviaría'));
      },
    });
  }

  deleteRule(rule: NotificationRule): void {
    if (!this.canDelete) return;
    const data: ConfirmDialogData = {
      title: 'Eliminar notificación',
      message: `Se elimina "${rule.name}". El historial de envíos se conserva.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      isDangerous: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { width: '420px', maxWidth: '95vw', autoFocus: false, data })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed !== true) return;
        this.service.deleteRule(rule.id).subscribe({
          next: () => {
            this.toast.success('Notificación eliminada');
            this.loadRules();
          },
          error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo eliminar')),
        });
      });
  }

  channelLabel(channel: NotificationChannel): string {
    return CHANNEL_LABELS[channel] ?? channel;
  }

  statusLabel(status: NotificationDeliveryStatus): string {
    return DELIVERY_STATUS_LABELS[status] ?? status;
  }

  statusTone(status: NotificationDeliveryStatus): string {
    return status === 'sent' ? 'good' : status === 'queued' ? 'info' : status === 'failed' ? 'bad' : 'neutral';
  }

  triggerLabel(delivery: NotificationDelivery): string {
    if (delivery.trigger === 'scheduled') return 'Programado';
    return delivery.rule_id ? 'Manual (a todos)' : 'Manual (contrato)';
  }

  deliveryAmount(delivery: NotificationDelivery): string {
    const payload = delivery.payload;
    if (!payload?.total_due && payload?.total_due !== 0) return '';
    const amount = Number(payload.total_due).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `$${amount} ${payload.currency ?? ''}`.trim();
  }

  /** Acepta 'AAAA-MM-DD HH:mm:ss' (dateStrings del API) e ISO. */
  toDate(value: string | null): Date | null {
    if (!value) return null;
    const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private formatDate(value: string): string {
    const date = this.toDate(value);
    if (!date) return '—';
    const month = date.toLocaleString('en-US', { month: 'short' });
    const time = date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    return `${month} ${date.getDate()} ${String(date.getFullYear()).slice(-2)} · ${time}`;
  }

  private executeSendNow(rule: NotificationRule): void {
    this.busyRuleId.set(rule.id);
    this.service.sendNow(rule.id).subscribe({
      next: (summary) => {
        this.busyRuleId.set(null);
        const ok = summary.queued + summary.sent;
        const parts = [`${ok} en camino`];
        if (summary.failed) parts.push(`${summary.failed} con error`);
        if (summary.skipped) parts.push(`${summary.skipped} omitidos`);
        (summary.failed ? this.toast.warning.bind(this.toast) : this.toast.success.bind(this.toast))(
          `Recordatorios: ${parts.join(' · ')}`,
        );
        this.loadRules();
        if (this.tab() === 'history') this.loadDeliveries(1);
        else this.deliveries.set([]);
      },
      error: (error) => {
        this.busyRuleId.set(null);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo enviar'));
      },
    });
  }

  private replaceRule(updated: NotificationRule): void {
    this.rules.update((list) => list.map((rule) => (rule.id === updated.id ? updated : rule)));
    this.rulesTable.update((config) => ({ ...config, rows: this.rules() }));
  }
}
