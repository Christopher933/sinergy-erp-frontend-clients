import { Component, ElementRef, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export type ReportPeriod = 'today' | 'week' | 'month' | 'year' | 'range';

const MONTH_LABELS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

@Component({
  selector: 'app-report-period-selector',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div
      class="zn-period-bar"
      [class.zn-period-bar--drop]="dropsDown"
      [class.zn-period-bar--open]="dropsDown && dayPanelOpen"
      role="search"
      [attr.aria-label]="ariaLabel">
      <div
        class="zn-period-panel"
        [class.zn-period-panel--range]="period === 'range' && !dropsDown">
        <div class="zn-period-toggle" role="group">
          @for (opt of visibleOptions; track opt.value) {
            @if (opt.value === 'month' && !monthAsServerPreset) {
              <div class="zn-period-toggle__month-wrap">
                <button
                  type="button"
                  class="zn-period-toggle__btn zn-period-toggle__btn--month"
                  [class.zn-period-toggle__btn--active]="isMonthActive"
                  [attr.aria-pressed]="isMonthActive"
                  [attr.aria-expanded]="monthDropdownOpen"
                  aria-haspopup="listbox"
                  (click)="toggleMonthDropdown($event)">
                  <span>{{ opt.label }}</span>
                  <svg
                    class="zn-period-toggle__chevron"
                    [class.zn-period-toggle__chevron--open]="monthDropdownOpen"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
                @if (monthDropdownOpen) {
                  <div class="zn-period-month-menu" role="listbox" aria-label="Seleccionar mes">
                    @for (m of monthOptions; track m.index) {
                      <button
                        type="button"
                        class="zn-period-month-menu__item"
                        role="option"
                        [class.zn-period-month-menu__item--active]="isMonthOptionSelected(m.index)"
                        [attr.aria-selected]="isMonthOptionSelected(m.index)"
                        (click)="onSelectMonth(m.index)">
                        {{ m.label }}
                      </button>
                    }
                  </div>
                }
              </div>
            } @else {
              <button
                type="button"
                class="zn-period-toggle__btn"
                [class.zn-period-toggle__btn--active]="period === opt.value"
                [attr.aria-pressed]="period === opt.value"
                (click)="onSelectPeriod(opt.value)">
                {{ opt.label }}
              </button>
            }
          }
          @if (dayOnly) {
            <button
              type="button"
              class="zn-period-toggle__btn zn-period-toggle__btn--range"
              [class.zn-period-toggle__btn--active]="period === 'range'"
              [attr.aria-pressed]="period === 'range'"
              [attr.aria-label]="customDayAriaLabel()"
              (click)="onSelectPeriod('range')">
              <svg
                class="zn-period-toggle__icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
              <span>{{ rangeButtonLabel() }}</span>
            </button>
          } @else {
            <button
              type="button"
              class="zn-period-toggle__btn zn-period-toggle__btn--range"
              [class.zn-period-toggle__btn--active]="period === 'range'"
              [attr.aria-pressed]="period === 'range'"
              [attr.aria-label]="customRangeAriaLabel()"
              (click)="onSelectPeriod('range')">
              <svg
                class="zn-period-toggle__icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
              <span>{{ rangeButtonLabel() }}</span>
            </button>
          }
        </div>

        @if (period === 'range' && !dropsDown) {
          <ng-container [ngTemplateOutlet]="dateFields" />
        }
      </div>

      @if (dayPanelOpen && dropsDown) {
        <ng-container [ngTemplateOutlet]="dateFields" />
      }
    </div>

    <ng-template #dateFields>
      @if (dayOnly) {
        <div class="zn-date-range zn-date-range--single" aria-label="Seleccionar día">
          <div class="zn-date-range__field">
            <label class="zn-date-range__label" [for]="dateFromId">Fecha</label>
            <div class="zn-date-range__control">
              <input
                [id]="dateFromId"
                type="date"
                class="zn-date-range__input"
                [ngModel]="dateFrom"
                (ngModelChange)="onDateFromChange($event)"
                aria-label="Fecha" />
            </div>
          </div>
        </div>
      } @else {
        <div class="zn-date-range" aria-label="Rango de fechas personalizado">
          <div class="zn-date-range__field">
            <label class="zn-date-range__label" [for]="dateFromId">Inicio</label>
            <div class="zn-date-range__control">
              <input
                [id]="dateFromId"
                type="date"
                class="zn-date-range__input"
                [ngModel]="dateFrom"
                (ngModelChange)="onDateFromChange($event)"
                [max]="dateTo || undefined"
                aria-label="Fecha de inicio" />
            </div>
          </div>
          <span class="zn-date-range__sep" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
          <div class="zn-date-range__field">
            <label class="zn-date-range__label" [for]="dateToId">Fin</label>
            <div class="zn-date-range__control">
              <input
                [id]="dateToId"
                type="date"
                class="zn-date-range__input"
                [ngModel]="dateTo"
                (ngModelChange)="onDateToChange($event)"
                [min]="dateFrom || undefined"
                aria-label="Fecha de fin" />
            </div>
          </div>
        </div>
      }
    </ng-template>
  `,
  styles: [
    `
      .zn-period-bar {
        flex-shrink: 0;
        overflow: visible;
      }
      .zn-period-panel {
        display: inline-flex;
        flex-direction: column;
        align-items: stretch;
        width: fit-content;
        max-width: 100%;
        overflow: visible;
        background: #fff;
        border-radius: 16px;
        padding: 0.25rem;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08), 0 0 0 1px #e2e8f0;
        transition: padding 0.2s ease, min-width 0.2s ease;
      }
      .zn-period-panel--range {
        padding: 0.25rem 0.35rem 0.65rem;
        min-width: min(100%, 22rem);
      }
      .zn-period-toggle {
        display: inline-flex;
        align-items: center;
        flex-wrap: nowrap;
        gap: 0.125rem;
        padding: 0.15rem;
        width: 100%;
        flex-shrink: 0;
      }
      .zn-period-toggle__btn {
        border: none;
        background: transparent;
        color: #475569;
        font-size: 0.8125rem;
        font-weight: 600;
        padding: 0.4rem 0.75rem;
        border-radius: 9999px;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
        white-space: nowrap;
        line-height: 1.25;
        flex-shrink: 0;
      }
      .zn-period-toggle__btn:hover:not(.zn-period-toggle__btn--active) {
        background: #f8fafc;
        color: #334155;
      }
      .zn-period-toggle__btn--active {
        background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
        color: #fff;
        box-shadow: 0 2px 8px rgba(79, 70, 229, 0.35);
      }
      .zn-period-toggle__btn--range,
      .zn-period-toggle__btn--month {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
      }
      .zn-period-toggle__month-wrap {
        position: relative;
        flex-shrink: 0;
      }
      .zn-period-toggle__chevron {
        width: 0.75rem;
        height: 0.75rem;
        flex-shrink: 0;
        opacity: 0.7;
        transition: transform 0.15s ease;
      }
      .zn-period-toggle__chevron--open {
        transform: rotate(180deg);
      }
      .zn-period-month-menu {
        position: absolute;
        top: calc(100% + 0.35rem);
        left: 0;
        z-index: 40;
        display: flex;
        flex-direction: column;
        gap: 0.125rem;
        min-width: 8.5rem;
        max-height: min(18rem, 70vh);
        overflow-y: auto;
        padding: 0.35rem;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        box-shadow: 0 10px 25px rgba(15, 23, 42, 0.12);
      }
      .zn-period-month-menu__item {
        border: none;
        background: transparent;
        color: #475569;
        font-size: 0.8125rem;
        font-weight: 600;
        padding: 0.45rem 0.75rem;
        border-radius: 8px;
        cursor: pointer;
        text-align: left;
        transition: background 0.15s ease, color 0.15s ease;
        white-space: nowrap;
        width: 100%;
      }
      .zn-period-month-menu__item:hover {
        background: #f8fafc;
        color: #334155;
      }
      .zn-period-month-menu__item--active {
        background: #eef2ff;
        color: #4338ca;
      }
      .zn-period-toggle__icon {
        width: 1rem;
        height: 1rem;
        flex-shrink: 0;
      }
      .zn-date-range {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: end;
        gap: 0.5rem 0.4rem;
        width: 100%;
        padding: 0.6rem 0.35rem 0.15rem;
        margin-top: 0.15rem;
        border-top: 1px solid #f1f5f9;
      }
      .zn-date-range__field {
        min-width: 0;
      }
      .zn-date-range__label {
        display: block;
        font-size: 0.6875rem;
        font-weight: 600;
        letter-spacing: 0.03em;
        color: #64748b;
        margin-bottom: 0.35rem;
      }
      .zn-date-range__control {
        display: flex;
        align-items: center;
        min-height: 2.5rem;
        padding: 0 0.65rem;
        background: linear-gradient(180deg, #fafafa 0%, #f4f4f5 100%);
        border: 1px solid #e4e4e7;
        border-radius: 10px;
        transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      }
      .zn-date-range__control:focus-within {
        border-color: #a5b4fc;
        background: #fff;
        box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
      }
      .zn-date-range__input {
        width: 100%;
        min-width: 0;
        padding: 0.45rem 0;
        border: none;
        background: transparent;
        font-size: 0.875rem;
        font-weight: 500;
        color: #1e293b;
        cursor: pointer;
        font-family: var(--app-font) !important;
      }
      .zn-date-range__input:focus {
        outline: none;
      }
      .zn-date-range__input::-webkit-calendar-picker-indicator {
        cursor: pointer;
        opacity: 0.55;
        margin-left: 0.25rem;
      }
      .zn-date-range__sep {
        display: flex;
        align-items: center;
        justify-content: center;
        padding-bottom: 0.65rem;
        color: #cbd5e1;
        flex-shrink: 0;
      }
      .zn-date-range__sep svg {
        width: 1.125rem;
        height: 1.125rem;
      }
      .zn-date-range--single {
        grid-template-columns: 1fr;
      }
      @media (max-width: 640px) {
        .zn-period-toggle__btn {
          padding: 0.35rem 0.55rem;
          font-size: 0.75rem;
        }
        .zn-period-bar,
        .zn-period-panel,
        .zn-period-panel--range {
          width: 100%;
          min-width: 0;
        }
        .zn-date-range {
          grid-template-columns: 1fr;
          gap: 0.5rem;
        }
        .zn-date-range__sep {
          display: none;
        }
      }

      /*
       * El toggle no cambia de lugar. La fecha es hermana del panel (no ítem flex)
       * y sale en absoluto hacia abajo, encima del contenido.
       */
      :host(.zn-period-drop) {
        display: inline-block;
        position: relative;
        align-self: flex-end;
        z-index: 40;
        overflow: visible;
        vertical-align: bottom;
      }
      .zn-period-bar--drop {
        display: inline-block;
        position: relative;
        overflow: visible;
        vertical-align: bottom;
      }
      .zn-period-bar--drop .zn-period-panel {
        position: relative;
        overflow: visible;
      }
      .zn-period-bar--open .zn-period-panel {
        border-bottom-left-radius: 0;
        border-bottom-right-radius: 0;
      }
      .zn-period-bar--open .zn-date-range {
        position: absolute;
        top: 100%;
        bottom: auto;
        left: 0;
        right: auto;
        z-index: 40;
        width: 100%;
        margin: 0;
        padding: 0.55rem 0.7rem 0.7rem;
        background: #fff;
        border-radius: 0 0 16px 16px;
        border-top: 1px solid #f1f5f9;
        box-shadow:
          0 12px 20px rgba(15, 23, 42, 0.1),
          -1px 0 0 #e2e8f0,
          1px 0 0 #e2e8f0,
          0 1px 0 #e2e8f0;
      }
      .zn-period-bar--open .zn-date-range:not(.zn-date-range--single) {
        min-width: 22rem;
      }
      @media (max-width: 640px) {
        :host(.zn-period-drop),
        .zn-period-bar--drop {
          display: block;
          width: 100%;
        }
        .zn-period-bar--open .zn-date-range,
        .zn-period-bar--open .zn-date-range:not(.zn-date-range--single) {
          min-width: 0;
          width: 100%;
        }
      }
    `,
  ],
})
export class ReportPeriodSelectorComponent {
  @Input() period: ReportPeriod = 'month';
  @Input() dateFrom = '';
  @Input() dateTo = '';
  @Input() includeYear = false;
  @Input() dayOnly = false;
  /** Solo Mes y Rango. Oculta Hoy y Semana. */
  @Input() monthAndRange = false;
  /** Mes/Hoy/Semana/Año mandan el preset al servidor, sin date_from/date_to. Solo Rango usa fechas. */
  @Input() monthAsServerPreset = false;
  @Input() ariaLabel = 'Periodo del reporte';
  @Input() dateFromId = 'report-date-from';
  @Input() dateToId = 'report-date-to';

  @Output() periodChange = new EventEmitter<ReportPeriod>();
  @Output() rangeChange = new EventEmitter<{ dateFrom: string; dateTo: string }>();

  monthDropdownOpen = false;
  /** Panel de “Otro día”. Se cierra al clic afuera sin perder la fecha. */
  dayPanelOpen = false;
  /** La fecha cuelga hacia abajo sin empujar la fila (clase del host). */
  readonly dropsDown: boolean;

  constructor(private elementRef: ElementRef<HTMLElement>) {
    this.dropsDown = elementRef.nativeElement.classList.contains('zn-period-drop');
  }

  readonly monthOptions = MONTH_LABELS.map((label, index) => ({ label, index }));

  readonly baseOptions: { label: string; value: Exclude<ReportPeriod, 'range'> }[] = [
    { label: 'Hoy', value: 'today' },
    { label: 'Semana', value: 'week' },
    { label: 'Mes', value: 'month' },
  ];

  get visibleOptions(): { label: string; value: Exclude<ReportPeriod, 'range'> }[] {
    if (this.dayOnly) {
      return [{ label: 'Hoy', value: 'today' }];
    }
    if (this.monthAndRange) {
      // Con includeYear agrega Año (cuentas por pagar: el padre lo convierte en rango 1 ene – 31 dic).
      return this.includeYear
        ? [{ label: 'Mes', value: 'month' }, { label: 'Año', value: 'year' }]
        : [{ label: 'Mes', value: 'month' }];
    }
    if (this.includeYear) {
      return [...this.baseOptions, { label: 'Año', value: 'year' }];
    }
    return this.baseOptions;
  }

  get isMonthActive(): boolean {
    if (this.period === 'month') {
      return true;
    }
    if (this.monthAsServerPreset) {
      return false;
    }
    if (this.period === 'range' && this.dateFrom && this.dateTo) {
      return this.getMonthIndexFromRange(this.dateFrom, this.dateTo) !== null;
    }
    return false;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    if (target && this.elementRef.nativeElement.contains(target)) {
      return;
    }
    this.monthDropdownOpen = false;
    this.dayPanelOpen = false;
  }

  toggleMonthDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.dayPanelOpen = false;
    this.monthDropdownOpen = !this.monthDropdownOpen;
  }

  isMonthOptionSelected(monthIndex: number): boolean {
    if (this.period === 'month') {
      return monthIndex === new Date().getMonth();
    }
    if (this.period === 'range' && this.dateFrom && this.dateTo) {
      return this.getMonthIndexFromRange(this.dateFrom, this.dateTo) === monthIndex;
    }
    return false;
  }

  onSelectMonth(monthIndex: number): void {
    this.monthDropdownOpen = false;
    this.dayPanelOpen = false;

    const now = new Date();
    const year = now.getFullYear();
    const from = new Date(year, monthIndex, 1);
    const lastDay = new Date(year, monthIndex + 1, 0);
    const today = this.startOfDay(now);
    // Mes cerrado: día 1 → último día. Mes actual: día 1 → hoy.
    const to = lastDay > today ? today : lastDay;

    // Siempre rango explícito (evita que period=month use "mes actual" del servidor
    // y que metas se resuelvan en otro mes por timezone).
    const dateFrom = this.toInputDate(from);
    const dateTo = this.toInputDate(to);
    this.dateFrom = dateFrom;
    this.dateTo = dateTo;
    this.periodChange.emit('range');
    this.rangeChange.emit({ dateFrom, dateTo });
  }

  onSelectPeriod(preset: ReportPeriod): void {
    this.monthDropdownOpen = false;

    if (preset !== 'range') {
      this.dayPanelOpen = false;
    }

    if (preset === 'month') {
      if (this.monthAsServerPreset) {
        this.dateFrom = '';
        this.dateTo = '';
        this.periodChange.emit('month');
        return;
      }
      // Mes actual como rango explícito (mismo path que elegir el mes en el dropdown).
      this.onSelectMonth(new Date().getMonth());
      return;
    }

    if (preset === 'range' && this.dayOnly) {
      if (this.period === 'range' && this.dropsDown) {
        this.dayPanelOpen = !this.dayPanelOpen;
        return;
      }
      if (!this.dateFrom) {
        const yesterday = this.startOfDay(new Date());
        yesterday.setDate(yesterday.getDate() - 1);
        this.dateFrom = this.toInputDate(yesterday);
      }
      this.dateTo = this.dateFrom;
      this.dayPanelOpen = true;
      this.periodChange.emit('range');
      this.rangeChange.emit({ dateFrom: this.dateFrom, dateTo: this.dateFrom });
      return;
    }

    if (preset === 'range' && this.dropsDown) {
      this.dayPanelOpen = true;
    }

    if (preset === 'range' && (!this.dateFrom || !this.dateTo)) {
      const to = this.startOfDay(new Date());
      const from = new Date(to);
      from.setDate(from.getDate() - 30);
      this.dateFrom = this.toInputDate(from);
      this.dateTo = this.toInputDate(to);
    }
    this.periodChange.emit(preset);
    if (preset === 'range' && this.dateFrom && this.dateTo) {
      this.rangeChange.emit({ dateFrom: this.dateFrom, dateTo: this.dateTo });
    }
  }

  rangeButtonLabel(): string {
    if (this.period === 'range' && this.dateFrom) {
      if (this.dayOnly || !this.dateTo || this.dateFrom === this.dateTo) {
        return this.shortDay(this.dateFrom);
      }
      return `${this.shortDay(this.dateFrom)} – ${this.shortDay(this.dateTo)}`;
    }
    return this.dayOnly ? 'Otro día' : 'Rango';
  }

  onDateFromChange(value: string): void {
    this.dateFrom = value ?? '';
    if (this.dayOnly) {
      this.onSingleDayInputChange();
      return;
    }
    this.onRangeInputChange();
  }

  onDateToChange(value: string): void {
    this.dateTo = value ?? '';
    this.onRangeInputChange();
  }

  onSingleDayInputChange(): void {
    if (!this.dateFrom) {
      return;
    }
    this.dateTo = this.dateFrom;
    this.rangeChange.emit({ dateFrom: this.dateFrom, dateTo: this.dateFrom });
  }

  onRangeInputChange(): void {
    if (!this.dateFrom || !this.dateTo) {
      return;
    }

    const from = this.parseInputDate(this.dateFrom);
    const to = this.parseInputDate(this.dateTo);
    if (!from || !to) {
      return;
    }

    if (from > to) {
      const tmp = this.dateFrom;
      this.dateFrom = this.dateTo;
      this.dateTo = tmp;
    }

    this.rangeChange.emit({ dateFrom: this.dateFrom, dateTo: this.dateTo });
  }

  customRangeAriaLabel(): string {
    if (this.period === 'range' && this.dateFrom && this.dateTo) {
      return `Rango personalizado: ${this.dateFrom} a ${this.dateTo}`;
    }
    return 'Seleccionar rango de fechas personalizado';
  }

  customDayAriaLabel(): string {
    if (this.period === 'range' && this.dateFrom) {
      return `Día seleccionado: ${this.dateFrom}`;
    }
    return 'Seleccionar otro día';
  }

  private getMonthIndexFromRange(dateFrom: string, dateTo: string): number | null {
    const from = this.parseInputDate(dateFrom);
    const to = this.parseInputDate(dateTo);
    if (!from || !to || from.getFullYear() !== to.getFullYear() || from.getMonth() !== to.getMonth()) {
      return null;
    }

    const year = from.getFullYear();
    const monthIndex = from.getMonth();
    const monthStart = this.toInputDate(new Date(year, monthIndex, 1));
    const monthEnd = this.toInputDate(new Date(year, monthIndex + 1, 0));
    const now = this.startOfDay(new Date());
    const expectedEnd = this.toInputDate(
      new Date(year, monthIndex + 1, 0) > now ? now : new Date(year, monthIndex + 1, 0)
    );

    if (dateFrom !== monthStart) {
      return null;
    }
    if (dateTo !== monthEnd && dateTo !== expectedEnd) {
      return null;
    }

    return monthIndex;
  }

  private shortDay(iso: string): string {
    const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
    if (!year || !month || !day) {
      return iso;
    }
    const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const label = `${day} ${months[month - 1]}`;
    return year === new Date().getFullYear() ? label : `${label} ${year}`;
  }

  private startOfDay(d: Date): Date {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  private toInputDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private parseInputDate(value: string): Date | null {
    const [y, m, d] = value.split('-').map(Number);
    if (!y || !m || !d) {
      return null;
    }
    const date = new Date(y, m - 1, d);
    return Number.isNaN(date.getTime()) ? null : date;
  }
}
