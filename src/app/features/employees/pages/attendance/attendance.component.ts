import { ChangeDetectionStrategy, Component, DestroyRef, LOCALE_ID, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { PageHeaderComponent } from '../../../../core/components/list-page/page-header.component';
import { StatStripComponent, StatStripItem } from '../../../../core/components/list-page/stat-strip.component';
import { FilterChip, FilterChipsComponent } from '../../../../core/components/list-page/filter-chips.component';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { EMPLOYEE_PERMISSIONS } from '../../config/permissions.config';
import { AttendanceService } from '../../services/attendance.service';
import { time12h } from '../../utils/attendance.util';
import { ATTENDANCE_TIMEZONES, DEFAULT_ATTENDANCE_TIMEZONE, timezoneLabel } from '../../utils/attendance-timezones';
import { AttendanceDay, AttendanceDailyResponse, AttendanceDevice } from '../../models/attendance.model';

type RangeKey = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

/** Checadas del reloj ZKTeco por empleado y día, y alta de relojes. */
@Component({
  selector: 'app-attendance',
  standalone: true,
  imports: [DatePipe, FormsModule, PageHeaderComponent, StatStripComponent, FilterChipsComponent, FilterClearButtonComponent],
  templateUrl: './attendance.component.html',
  styleUrls: ['./attendance.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceComponent implements OnInit {
  private readonly api = inject(AttendanceService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);

  readonly tabs = [
    { id: 'employees', title: 'Empleados' },
    { id: 'requests', title: 'Solicitudes' },
    { id: 'overtime', title: 'Horas extras' },
    { id: 'attendance', title: 'Checadas' },
  ];
  readonly ranges: { key: RangeKey; label: string }[] = [
    { key: 'today', label: 'Hoy' },
    { key: 'yesterday', label: 'Ayer' },
    { key: 'week', label: 'Últimos 7 días' },
    { key: 'month', label: 'Este mes' },
    { key: 'custom', label: 'Personalizado' },
  ];
  readonly pageSize = 50;
  /**
   * Dirección que se captura en el reloj (Servidor en la nube). El MB160 solo acepta IP y HTTP:
   * nginx atiende /iclock por el puerto 80 en esta IP (bloque default_server).
   */
  readonly serverHost = '3.13.89.156';

  readonly canSeeAll = this.auth.hasPermission(EMPLOYEE_PERMISSIONS.viewList) || this.auth.hasAdminRole();
  readonly canManageDevices = this.auth.hasPermission(EMPLOYEE_PERMISSIONS.update) || this.auth.hasAdminRole();
  readonly canDeleteDevices = this.auth.hasPermission(EMPLOYEE_PERMISSIONS.delete) || this.auth.hasAdminRole();

  // Filtros
  readonly range = signal<RangeKey>('today');
  readonly from = signal(toIsoDate(new Date()));
  readonly to = signal(toIsoDate(new Date()));
  readonly search = signal('');
  readonly deviceId = signal('');
  readonly unlinked = signal(false);
  readonly page = signal(1);

  // Datos
  readonly loading = signal(false);
  readonly result = signal<AttendanceDailyResponse | null>(null);
  readonly rows = computed<AttendanceDay[]>(() => this.result()?.data ?? []);
  readonly totalPages = computed(() => Math.max(1, Math.ceil((this.result()?.total ?? 0) / this.pageSize)));

  // Relojes
  readonly devices = signal<AttendanceDevice[]>([]);
  readonly showDevices = signal(false);
  readonly savingDevice = signal(false);
  readonly newSerial = signal('');
  readonly newName = signal('');
  readonly newLocation = signal('');
  readonly newTimezone = signal(DEFAULT_ATTENDANCE_TIMEZONE);
  readonly timezones = ATTENDANCE_TIMEZONES;
  readonly timezoneLabel = timezoneLabel;

  private readonly search$ = new Subject<string>();

  readonly stats = computed<StatStripItem[]>(() => {
    const s = this.result()?.stats;
    return [
      { key: null, label: 'Checadas', count: s?.punches ?? 0, meta: this.rangeLabel() },
      { key: 'employees', label: 'Empleados', count: s?.employees ?? 0, meta: 'Con al menos una checada', clickable: false },
      {
        key: 'unlinked',
        label: 'Sin empleado',
        count: s?.unlinked ?? 0,
        meta: 'ID del reloj sin número de empleado',
        hint: 'El ID de usuario del reloj no coincide con ningún Número de empleado. Captúralo en el empleado y se liga solo.',
        tone: (s?.unlinked ?? 0) > 0 ? 'late' : 'default',
        clickable: this.canSeeAll,
      },
      { key: 'days', label: 'Días', count: s?.days ?? 0, meta: 'Con checadas en el periodo', clickable: false },
    ];
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    if (this.search().trim()) chips.push({ key: 'search', label: `Buscar: ${this.search().trim()}` });
    if (this.deviceId()) {
      const d = this.devices().find((x) => x.id === this.deviceId());
      chips.push({ key: 'device', label: `Reloj: ${d?.name ?? '—'}` });
    }
    if (this.unlinked()) chips.push({ key: 'unlinked', label: 'Sin empleado' });
    if (this.range() !== 'today') chips.push({ key: 'range', label: this.rangeLabel() });
    return chips;
  });

  ngOnInit(): void {
    this.search$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.page.set(1);
        this.load();
      });
    this.load();
    if (this.canSeeAll) this.loadDevices();
  }

  onTab(id: string): void {
    if (id === 'attendance') return;
    this.router.navigate(['/employees'], { queryParams: id === 'employees' ? {} : { tab: id } });
  }

  load(): void {
    this.loading.set(true);
    this.api
      .getDaily({
        from: this.from(),
        to: this.to(),
        search: this.search(),
        device_id: this.deviceId() || undefined,
        unlinked: this.unlinked(),
        page: this.page(),
        limit: this.pageSize,
      })
      .subscribe({
        next: (res) => {
          this.result.set(res);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.toast.error(err?.error?.message || 'No se pudieron cargar las checadas');
        },
      });
  }

  onSearch(value: string): void {
    this.search.set(value);
    this.search$.next(value);
  }

  setRange(key: RangeKey): void {
    this.range.set(key);
    const today = new Date();
    const d = (offset: number) => {
      const x = new Date(today);
      x.setDate(x.getDate() + offset);
      return toIsoDate(x);
    };
    if (key === 'today') this.setDates(d(0), d(0));
    else if (key === 'yesterday') this.setDates(d(-1), d(-1));
    else if (key === 'week') this.setDates(d(-6), d(0));
    else if (key === 'month') this.setDates(toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)), d(0));
    else return; // Personalizado: se usan los campos de fecha.
    this.reload();
  }

  onDateChange(which: 'from' | 'to', value: string): void {
    if (!value) return;
    this.range.set('custom');
    if (which === 'from') this.from.set(value);
    else this.to.set(value);
    if (this.from() > this.to()) {
      if (which === 'from') this.to.set(value);
      else this.from.set(value);
    }
    this.reload();
  }

  onDevice(id: string): void {
    this.deviceId.set(id);
    this.reload();
  }

  onStat(key: string | null): void {
    if (key === 'unlinked') {
      this.unlinked.update((v) => !v);
      this.reload();
    } else if (key === null && this.unlinked()) {
      this.unlinked.set(false);
      this.reload();
    }
  }

  clearFilter(key: string): void {
    if (key === 'search') {
      this.search.set('');
      this.search$.next('');
      return;
    }
    if (key === 'device') this.deviceId.set('');
    if (key === 'unlinked') this.unlinked.set(false);
    if (key === 'range') {
      this.setRange('today');
      return;
    }
    this.reload();
  }

  clearAll(): void {
    this.search.set('');
    this.search$.next('');
    this.deviceId.set('');
    this.unlinked.set(false);
    this.setRange('today');
  }

  goPage(delta: number): void {
    const next = Math.min(this.totalPages(), Math.max(1, this.page() + delta));
    if (next === this.page()) return;
    this.page.set(next);
    this.load();
  }

  openEmployee(row: AttendanceDay): void {
    if (row.employee_id) this.router.navigate(['/employees', row.employee_id]);
  }

  // ── Presentación ───────────────────────────────────────────────────────────

  /** 'YYYY-MM-DD' como fecha local (sin desfase por UTC). */
  localDate(value: string | null): Date | null {
    if (!value) return null;
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    return y ? new Date(y, m - 1, d) : null;
  }

  /** Hora de 12 horas ("8:05 a. m."), no militar. */
  readonly time12h = time12h;

  /** Tiempo entre la primera y la última checada del día. */
  worked(row: AttendanceDay): string {
    if (row.punch_count < 2) return '—';
    const a = new Date(row.first_punch.replace(' ', 'T')).getTime();
    const b = new Date(row.last_punch.replace(' ', 'T')).getTime();
    const mins = Math.max(0, Math.round((b - a) / 60000));
    return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
  }

  rangeLabel(): string {
    const r = this.ranges.find((x) => x.key === this.range());
    if (r && r.key !== 'custom') return r.label;
    const fmt = (v: string) => formatDate(this.localDate(v) ?? v, 'MMM d yy', this.locale);
    return this.from() === this.to() ? fmt(this.from()) : `${fmt(this.from())} – ${fmt(this.to())}`;
  }

  // ── Relojes ────────────────────────────────────────────────────────────────

  loadDevices(): void {
    this.api.getDevices().subscribe({
      next: (list) => this.devices.set(list),
      error: () => this.devices.set([]),
    });
  }

  toggleDevices(): void {
    this.showDevices.update((v) => !v);
    if (this.showDevices()) this.loadDevices();
  }

  deviceStatus(d: AttendanceDevice): { tone: string; label: string } {
    if (!d.is_active) return { tone: 'neutral', label: 'Desactivado' };
    if (d.seconds_since_seen === null) return { tone: 'warn', label: 'Nunca se ha conectado' };
    if (d.seconds_since_seen <= 300) return { tone: 'ok', label: 'Conectado' };
    return { tone: 'bad', label: `Sin conexión · hace ${ago(d.seconds_since_seen)}` };
  }

  addDevice(): void {
    const serial_number = this.newSerial().trim().toUpperCase();
    const name = this.newName().trim();
    if (!serial_number || !name) {
      this.toast.warning('Captura el número de serie y un nombre');
      return;
    }
    this.savingDevice.set(true);
    this.api
      .createDevice({ serial_number, name, location: this.newLocation().trim() || null, timezone: this.newTimezone() })
      .subscribe({
        next: () => {
          this.savingDevice.set(false);
          this.newSerial.set('');
          this.newName.set('');
          this.newLocation.set('');
          this.toast.success('Reloj registrado');
          this.loadDevices();
        },
        error: (err) => {
          this.savingDevice.set(false);
          this.toast.error(firstMessage(err) || 'No se pudo registrar el reloj');
        },
      });
  }

  /** Cambia la zona del reloj; el reloj la toma solo en su siguiente conexión (sin apagarlo). */
  changeTimezone(d: AttendanceDevice, timezone: string): void {
    if (!timezone || timezone === d.timezone) return;
    this.api.updateDevice(d.id, { timezone }).subscribe({
      next: () => {
        this.toast.success(`Zona horaria: ${timezoneLabel(timezone)}. El reloj ajusta su hora en unos minutos.`);
        this.loadDevices();
      },
      error: (err) => {
        this.toast.error(firstMessage(err) || 'No se pudo cambiar la zona horaria');
        this.loadDevices();
      },
    });
  }

  toggleActive(d: AttendanceDevice): void {
    this.api.updateDevice(d.id, { is_active: !d.is_active }).subscribe({
      next: () => this.loadDevices(),
      error: (err) => this.toast.error(firstMessage(err) || 'No se pudo actualizar el reloj'),
    });
  }

  removeDevice(d: AttendanceDevice): void {
    if (!confirm(`¿Eliminar el reloj "${d.name}"?`)) return;
    this.api.deleteDevice(d.id).subscribe({
      next: () => {
        this.toast.success('Reloj eliminado');
        this.loadDevices();
      },
      error: (err) => this.toast.error(firstMessage(err) || 'No se pudo eliminar el reloj'),
    });
  }

  private setDates(from: string, to: string): void {
    this.from.set(from);
    this.to.set(to);
  }

  private reload(): void {
    this.page.set(1);
    this.load();
  }
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function ago(seconds: number): string {
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 86400)} días`;
}

function firstMessage(err: any): string {
  const m = err?.error?.message;
  return Array.isArray(m) ? m[0] : m;
}
