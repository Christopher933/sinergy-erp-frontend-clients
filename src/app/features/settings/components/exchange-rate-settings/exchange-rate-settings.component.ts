import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ArrowLeft, LucideAngularModule } from 'lucide-angular';
import { of } from 'rxjs';
import { catchError, finalize, timeout } from 'rxjs/operators';
import { SETTINGS_PERMISSIONS } from '../../config/permissions.config';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import {
  DailyExchangeRate,
  ExchangeRateService
} from '../../../../core/services/exchange-rate.service';

/** Fila del historial con la variación contra el registro anterior. */
interface ExchangeRateRow extends DailyExchangeRate {
  change: number | null;
}

@Component({
  selector: 'app-exchange-rate-settings',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    LucideAngularModule,
    SpinnerComponent,
    DatatableWrapperComponent,
    PageHeaderComponent,
    StatStripComponent,
  ],
  templateUrl: './exchange-rate-settings.component.html',
  styleUrl: './exchange-rate-settings.component.scss'
})
export class ExchangeRateSettingsComponent implements OnInit {
  readonly ArrowLeft = ArrowLeft;

  readonly canRead: boolean;
  readonly canUpdate: boolean;

  // Estado que lee la plantilla (la app no usa zone.js): signals.
  readonly loadingCurrent = signal(false);
  readonly loadingHistory = signal(false);
  readonly saving = signal(false);
  readonly formValid = signal(true);

  form!: ReturnType<ExchangeRateSettingsComponent['createForm']>;

  readonly todaysRate = signal<DailyExchangeRate | null>(null);
  readonly history = signal<DailyExchangeRate[]>([]);
  readonly statusMessage = signal('');
  readonly errorMessage = signal('');
  readonly todayLoadError = signal('');
  readonly historyLoadError = signal('');

  private readonly destroyRef = inject(DestroyRef);

  /** Historial ordenado (más reciente arriba) con la variación contra el día anterior. */
  readonly rows = computed<ExchangeRateRow[]>(() => {
    const sorted = [...this.history()].sort((a, b) => (a.rate_date < b.rate_date ? 1 : -1));
    return sorted.map((item, index) => {
      const previous = sorted[index + 1];
      const change = previous && Number.isFinite(Number(previous.exchange_rate))
        ? Number(item.exchange_rate) - Number(previous.exchange_rate)
        : null;
      return { ...item, change };
    });
  });

  readonly table_config = computed<IDatatableConfig>(() => ({
    rows: this.rows(),
    columns: [
      { name: 'Fecha', prop: 'rate_date', sortable: false, canAutoResize: true, width: 110 },
      { name: 'USD → MXN', prop: 'exchange_rate', sortable: false, canAutoResize: true, width: 120 },
      { name: 'Variación', prop: 'change', sortable: false, canAutoResize: true, width: 110 },
      { name: 'Notas', prop: 'notes', sortable: false, canAutoResize: true, width: 260 },
      { name: 'Actualizado', prop: 'updated_at', sortable: false, canAutoResize: true, width: 110 },
    ],
    externalPaging: false,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: this.rows().length,
    loading: this.loadingHistory(),
    emptyState: { title: 'Sin registros', subtitle: 'Aún no hay tipos de cambio capturados' },
    columnMode: 'force',
    reorderable: false,
  }));

  /** Stats con lo ya cargado (hoy + historial); sin llamadas extra al API. */
  readonly stats = computed<StatStripItem[]>(() => {
    const today = this.todaysRate();
    const rows = this.rows();
    const latest = rows[0] ?? null;
    const lastUpdate = latest ? (latest.updated_at || latest.created_at || latest.rate_date) : null;
    const weekChange = this.weekChange(rows);

    return [
      {
        key: 'today',
        label: 'Hoy · USD/MXN',
        amount: today ? Number(today.exchange_rate).toFixed(4) : 'Sin captura',
        meta: today ? 'Capturado para hoy' : 'Aún no hay tipo de cambio de hoy',
        tone: today ? 'good' : 'late',
        clickable: false,
      },
      {
        key: 'last',
        label: 'Última actualización',
        amount: lastUpdate ? this.shortDate(lastUpdate) : '—',
        meta: latest ? `Fecha del tipo: ${this.shortDate(latest.rate_date)}` : 'Sin registros',
        clickable: false,
      },
      {
        key: 'week',
        label: 'Cambio 7 días',
        amount: weekChange ? `${weekChange.diff >= 0 ? '+' : ''}${weekChange.diff.toFixed(4)}` : '—',
        meta: weekChange
          ? `${weekChange.pct >= 0 ? '+' : ''}${weekChange.pct.toFixed(2)}% vs ${this.shortDate(weekChange.from)}`
          : 'Faltan registros para comparar',
        clickable: false,
      },
    ];
  });

  constructor(
    private exchangeRateService: ExchangeRateService,
    private authService: AuthService,
    private fb: FormBuilder
  ) {
    this.form = this.createForm();

    this.canRead =
      this.authService.hasPermission(SETTINGS_PERMISSIONS.exchangeRate.viewMenu) ||
      this.authService.hasPermission(SETTINGS_PERMISSIONS.exchangeRate.view) ||
      this.authService.hasPermission(SETTINGS_PERMISSIONS.exchangeRate.update);
    this.canUpdate = this.authService.hasPermission(SETTINGS_PERMISSIONS.exchangeRate.update);

    // Sin permiso de captura el formulario queda de solo lectura.
    if (!this.canUpdate) {
      this.form.disable({ emitEvent: false });
    }

    this.form.statusChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.formValid.set(!this.form.invalid));
  }

  ngOnInit(): void {
    if (this.canRead) {
      this.loadTodayRate();
      this.loadHistory();
    }
  }

  saveDailyRate(): void {
    if (!this.canUpdate || this.form.invalid || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.errorMessage.set('');
    this.statusMessage.set('');
    const formValue = this.form.getRawValue();
    this.form.disable({ emitEvent: false });

    this.exchangeRateService.upsertDailyExchangeRate({
      rate_date: formValue.rate_date || undefined,
      exchange_rate: Number(formValue.exchange_rate),
      notes: formValue.notes?.trim() || undefined
    }).pipe(
      finalize(() => {
        this.saving.set(false);
        this.form.enable({ emitEvent: false });
      })
    ).subscribe({
      next: (saved) => {
        this.todaysRate.set(saved);
        this.statusMessage.set('Tipo de cambio guardado correctamente.');
        this.applyRateToForm(saved);
        this.loadHistory();
      },
      error: (error) => {
        this.errorMessage.set(error?.error?.message || 'No se pudo guardar el tipo de cambio.');
      }
    });
  }

  /** Tono de la variación: sube (rojo, el peso se debilita) / baja (verde). */
  changeTone(change: number | null): string {
    if (change == null || Math.abs(change) < 0.00005) return 'flat';
    return change > 0 ? 'up' : 'down';
  }

  formatChange(change: number | null): string {
    if (change == null) return '—';
    if (Math.abs(change) < 0.00005) return '0.0000';
    return `${change > 0 ? '+' : ''}${change.toFixed(4)}`;
  }

  /** Fecha `YYYY-MM-DD` como fecha local (sin corrimiento por zona horaria). */
  asLocalDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const plain = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value;
    const date = new Date(plain);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private shortDate(value: string): string {
    const date = this.asLocalDate(value);
    if (!date) return value;
    const month = date.toLocaleString('en-US', { month: 'short' });
    return `${month} ${date.getDate()} ${String(date.getFullYear()).slice(-2)}`;
  }

  /** Último registro contra el más cercano a 7 días antes (o el más viejo disponible). */
  private weekChange(rows: ExchangeRateRow[]): { diff: number; pct: number; from: string } | null {
    if (rows.length < 2) return null;
    const latest = rows[0];
    const latestDate = this.asLocalDate(latest.rate_date);
    if (!latestDate) return null;
    const limit = new Date(latestDate);
    limit.setDate(limit.getDate() - 7);
    const base = rows.find((row) => {
      const date = this.asLocalDate(row.rate_date);
      return date != null && date <= limit;
    }) ?? rows[rows.length - 1];
    const baseRate = Number(base.exchange_rate);
    if (!baseRate || base === latest) return null;
    const diff = Number(latest.exchange_rate) - baseRate;
    return { diff, pct: (diff / baseRate) * 100, from: base.rate_date };
  }

  private loadTodayRate(): void {
    this.loadingCurrent.set(true);
    this.todayLoadError.set('');
    this.exchangeRateService.getDailyExchangeRate().pipe(
      timeout(12000),
      catchError((error) => {
        this.todayLoadError.set(error?.error?.message || 'No se pudo consultar el tipo de cambio de hoy.');
        return of(null);
      })
    ).subscribe((rate) => {
      this.loadingCurrent.set(false);

      if (!rate || !Number.isFinite(rate.exchange_rate)) {
        this.todaysRate.set(null);
        return;
      }

      this.todaysRate.set(rate);
      this.applyRateToForm(rate);
    });
  }

  private loadHistory(): void {
    this.loadingHistory.set(true);
    this.historyLoadError.set('');
    this.exchangeRateService.getExchangeRateHistory({ page: 1, limit: 20 }).pipe(
      timeout(12000),
      catchError((error) => {
        this.historyLoadError.set(error?.error?.message || 'No se pudo cargar el historial.');
        return of({ data: [] as DailyExchangeRate[] });
      })
    ).subscribe((response) => {
      this.loadingHistory.set(false);
      this.history.set(Array.isArray(response.data) ? response.data : []);
    });
  }

  private getTodayDate(): string {
    return new Date().toISOString().split('T')[0];
  }

  private createForm() {
    return this.fb.group({
      rate_date: [this.getTodayDate(), Validators.required],
      exchange_rate: [17.0000, [Validators.required, Validators.min(0.0001)]],
      notes: ['']
    });
  }

  private applyRateToForm(rate: DailyExchangeRate): void {
    this.form.patchValue({
      exchange_rate: rate.exchange_rate,
      rate_date: rate.rate_date || this.form.controls.rate_date.value,
      notes: rate.notes || ''
    });
  }
}
