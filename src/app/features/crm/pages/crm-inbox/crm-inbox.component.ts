import { CommonModule, formatDate } from '@angular/common';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs';
import { LucideAngularModule, ChevronDown, ChevronRight, Download, Search, X } from 'lucide-angular';
import {
  ReportPeriod,
  ReportPeriodSelectorComponent,
} from '../../../../core/components/report-period-selector/report-period-selector.component';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { ApiDatePipe } from '../../../../core/pipes/api-date.pipe';
import { CUSTOMER_ACTIVITY_FORM_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { AuthService } from '../../../../core/services/auth.service';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { CustomerActivityFormDialogComponent } from '../../../customers/components/customer-activity-form-dialog/customer-activity-form-dialog.component';
import { ActivityOutcome, ActivityStatus, ActivityType, CustomerActivity } from '../../../customers/models/customer-group.model';
import {
  getActivityOutcomeLabel,
  getActivityStatusClass,
  getActivityStatusLabel,
  getActivityTypeClass,
  getActivityTypeLabel,
} from '../../../customers/utils/activity-label.util';
import { CRM_PERMISSIONS } from '../../config/permissions.config';
import {
  CrmActivity,
  CrmActivityAuthor,
  CrmActivityStatsResponse,
  CrmAttentionFilter,
} from '../../models/crm-inbox.model';
import { CrmInboxService } from '../../services/crm-inbox.service';

type CrmFilterChip = 'attention' | 'search' | 'type' | 'status' | 'outcome' | 'author';

const ATTENTION_LABELS: Record<CrmAttentionFilter, string> = {
  call_pending: 'Llamadas pendientes',
  follow_up_pending: 'Seguimientos pendientes',
  follow_up_overdue: 'Seguimientos vencidos',
  task_pending: 'Tareas pendientes',
};

const ALL_AUTHORS: CrmActivityAuthor = {
  id: '',
  first_name: null,
  last_name: null,
  email: null,
  display_name: 'Todos los vendedores',
  activity_count: 0,
};

@Component({
  selector: 'app-crm-inbox',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatAutocompleteModule,
    ReportPeriodSelectorComponent,
    SpinnerComponent,
    ApiDatePipe,
    LucideAngularModule,
  ],
  templateUrl: './crm-inbox.component.html',
  styleUrl: './crm-inbox.component.scss',
})
export class CrmInboxComponent implements OnInit, OnDestroy {
  readonly ChevronDown = ChevronDown;
  readonly ChevronRightIcon = ChevronRight;
  readonly SearchIcon = Search;
  readonly DownloadIcon = Download;
  readonly XIcon = X;
  readonly activityTypes = Object.values(ActivityType);
  readonly activityStatuses = Object.values(ActivityStatus);
  readonly activityOutcomes = Object.values(ActivityOutcome);
  readonly skeletonSlots = [0, 1, 2, 3];

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly typeControl = new FormControl('', { nonNullable: true });
  readonly statusControl = new FormControl('', { nonNullable: true });
  readonly outcomeControl = new FormControl('', { nonNullable: true });
  readonly authorSearchControl = new FormControl('', { nonNullable: true });

  datePreset: ReportPeriod = 'month';
  customDateFrom = '';
  customDateTo = '';

  activities = signal<CrmActivity[]>([]);
  stats = signal<CrmActivityStatsResponse | null>(null);
  authors = signal<CrmActivityAuthor[]>([]);
  authorTerm = signal('');
  selectedAuthor = signal<CrmActivityAuthor | null>(null);
  attention = signal<CrmAttentionFilter | null>(null);
  isCrmAdmin = signal(false);
  loading = signal(false);
  exporting = signal(false);
  statsLoading = signal(false);
  total = signal(0);
  page = signal(1);
  readonly pageSize = 20;

  private readonly destroy$ = new Subject<void>();

  readonly authorSearchTerm = computed(() => this.authorTerm().trim().toLowerCase());

  readonly filteredAuthors = computed(() => {
    const term = this.authorSearchTerm();
    const rows = this.authors();
    if (!term || this.selectedAuthor()) {
      return rows;
    }
    return rows.filter((author) => this.authorMatches(author, term));
  });

  get rangeIncomplete(): boolean {
    return this.datePreset === 'range' && (!this.customDateFrom || !this.customDateTo);
  }

  constructor(
    private readonly crmInboxService: CrmInboxService,
    private readonly dialog: MatDialog,
    private readonly interceptorService: InterceptorService,
    private readonly authService: AuthService,
    private readonly router: Router,
  ) {}

  get canUpdate(): boolean {
    return this.authService.hasPermission(CRM_PERMISSIONS.updateActivity);
  }

  ngOnInit(): void {
    this.isCrmAdmin.set(this.authService.isCrmAdminUser());
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.reload(1));

    this.typeControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.reload(1));
    this.statusControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.reload(1));
    this.outcomeControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => this.reload(1));
    this.authorSearchControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((value) => {
      if (value && typeof value !== 'string') {
        return;
      }
      const text = value ?? '';
      this.authorTerm.set(text);
      const selected = this.selectedAuthor();
      if (selected && text !== selected.display_name) {
        this.selectedAuthor.set(null);
        this.reload(1);
      }
    });

    this.loadAuthors();
    this.reload(1);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onPeriodChange(preset: ReportPeriod): void {
    this.datePreset = preset;
    if (preset !== 'range') {
      this.customDateFrom = '';
      this.customDateTo = '';
      this.reload(1);
    }
  }

  onRangeChange(range: { dateFrom: string; dateTo: string }): void {
    this.customDateFrom = range.dateFrom;
    this.customDateTo = range.dateTo;
    this.datePreset = 'range';
    this.reload(1);
  }

  onAuthorSearchFocus(): void {
    const selected = this.selectedAuthor();
    const raw = this.authorSearchControl.value;
    const text = typeof raw === 'string' ? raw : '';
    this.authorTerm.set(selected ? '' : text);
  }

  onAuthorSelected(value: CrmActivityAuthor): void {
    if (!value?.id) {
      this.clearAuthor();
      return;
    }
    this.selectedAuthor.set(value);
    this.authorTerm.set(value.display_name);
    this.authorSearchControl.setValue(value.display_name, { emitEvent: false });
    this.reload(1);
  }

  displayAuthor = (author: CrmActivityAuthor | string | null): string => {
    if (!author) {
      return '';
    }
    if (typeof author === 'string') {
      return author;
    }
    return author.display_name;
  };

  clearAuthor(): void {
    this.selectedAuthor.set(null);
    this.authorTerm.set('');
    this.authorSearchControl.setValue('', { emitEvent: false });
    this.reload(1);
  }

  downloadExcel(): void {
    if (this.exporting() || this.rangeIncomplete) {
      return;
    }

    this.exporting.set(true);
    this.crmInboxService
      .downloadExcel(this.currentQuery())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ blob, filename }) => {
          triggerBrowserDownload(blob, filename);
          this.exporting.set(false);
          this.interceptorService.openSnackbar({
            type: 'success',
            title: 'Éxito',
            message: 'Excel descargado',
          });
        },
        error: (err: Error) => {
          this.exporting.set(false);
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: err.message || 'No se pudo descargar el Excel',
          });
        },
      });
  }

  setAttention(filter: CrmAttentionFilter | null): void {
    this.attention.set(this.attention() === filter ? null : filter);
    this.reload(1);
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.typeControl.setValue('', { emitEvent: false });
    this.statusControl.setValue('', { emitEvent: false });
    this.outcomeControl.setValue('', { emitEvent: false });
    this.attention.set(null);
    this.clearAuthor();
  }

  get hasActiveFilters(): boolean {
    return Boolean(
      this.searchControl.value ||
        this.typeControl.value ||
        this.statusControl.value ||
        this.outcomeControl.value ||
        this.selectedAuthor() ||
        this.attention(),
    );
  }

  get activeChips(): { type: CrmFilterChip; label: string }[] {
    const chips: { type: CrmFilterChip; label: string }[] = [];
    const attention = this.attention();
    if (attention) {
      chips.push({ type: 'attention', label: ATTENTION_LABELS[attention] ?? attention });
    }
    const search = this.searchControl.value.trim();
    if (search) {
      chips.push({ type: 'search', label: `"${search}"` });
    }
    if (this.typeControl.value) {
      chips.push({ type: 'type', label: this.getTypeLabel(this.typeControl.value) });
    }
    if (this.statusControl.value) {
      chips.push({ type: 'status', label: this.getStatusLabel(this.statusControl.value) });
    }
    if (this.outcomeControl.value) {
      chips.push({
        type: 'outcome',
        label: this.outcomeControl.value === 'none' ? 'Sin resultado' : this.getOutcomeLabel(this.outcomeControl.value),
      });
    }
    const author = this.selectedAuthor();
    if (author) {
      chips.push({ type: 'author', label: author.display_name });
    }
    return chips;
  }

  removeChip(type: CrmFilterChip): void {
    switch (type) {
      case 'attention':
        this.attention.set(null);
        this.reload(1);
        break;
      case 'search':
        this.searchControl.setValue('');
        break;
      case 'type':
        this.typeControl.setValue('');
        break;
      case 'status':
        this.statusControl.setValue('');
        break;
      case 'outcome':
        this.outcomeControl.setValue('');
        break;
      case 'author':
        this.clearAuthor();
        break;
    }
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  goToPrevPage(): void {
    if (this.page() > 1) {
      this.loadActivities(this.page() - 1);
    }
  }

  goToNextPage(): void {
    if (this.page() < this.totalPages) {
      this.loadActivities(this.page() + 1);
    }
  }

  openCustomer(activity: CrmActivity): void {
    void this.router.navigate(['/customers/detail', activity.customer_id]);
  }

  openEdit(activity: CrmActivity): void {
    if (!this.canUpdate) {
      return;
    }
    const dialogRef = this.dialog.open(CustomerActivityFormDialogComponent, {
      ...CUSTOMER_ACTIVITY_FORM_DIALOG_CONFIG,
      data: {
        customerId: activity.customer_id,
        activity: this.toCustomerActivity(activity),
      },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Actividad actualizada correctamente',
        });
        this.reload();
      }
    });
  }

  getTypeLabel = getActivityTypeLabel;
  getStatusLabel = getActivityStatusLabel;
  getOutcomeLabel = getActivityOutcomeLabel;
  getStatusClass = getActivityStatusClass;
  getTypeClass = getActivityTypeClass;

  /** Fecha de la API como Date local (sin desplazar fechas de calendario por UTC). */
  toDate(value: string | null | undefined): Date | null {
    return parseApiDateTime(value);
  }

  /** Tono de lp-status para el estado de la actividad. */
  statusTone(status: string): 'good' | 'info' | 'warn' | 'neutral' {
    const tones: Record<string, 'good' | 'info' | 'warn' | 'neutral'> = {
      completed: 'good',
      scheduled: 'info',
      in_progress: 'warn',
    };
    return tones[status] ?? 'neutral';
  }

  /** Línea gris de la tarjeta móvil: fecha · vendedor · resultado · notas. */
  activityCardMeta(activity: CrmActivity): string {
    const date = parseApiDateTime(activity.activity_date);
    const parts = [
      date ? formatDate(date, 'MMM d yy', 'en-US') : '',
      this.sellerName(activity),
      activity.outcome ? this.getOutcomeLabel(activity.outcome) : '',
      activity.notes || activity.description || '',
    ].filter(Boolean);
    return parts.join(' · ');
  }

  sellerName(activity: CrmActivity): string {
    if (activity.seller) {
      return this.userDisplayName(activity.seller);
    }
    return (
      this.userDisplayName(activity.user) ||
      this.userDisplayName(activity.customer?.assigned_seller) ||
      this.userDisplayName(activity.customer?.created_by)
    );
  }

  private reload(page = this.page()): void {
    if (this.rangeIncomplete) {
      return;
    }
    this.loadStats();
    this.loadActivities(page);
  }

  private loadAuthors(): void {
    this.crmInboxService
      .getAuthors()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isCrmAdmin.set(response.is_crm_admin);
          this.authors.set(response.authors ?? []);
        },
        error: () => {
          this.authors.set([]);
        },
      });
  }

  private loadStats(): void {
    this.statsLoading.set(true);
    this.crmInboxService
      .getStats(this.currentQuery())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.stats.set(response);
          this.isCrmAdmin.set(response.is_crm_admin);
          this.statsLoading.set(false);
        },
        error: () => {
          this.statsLoading.set(false);
        },
      });
  }

  private loadActivities(page: number): void {
    this.loading.set(true);
    this.page.set(page);
    this.crmInboxService
      .getActivities({ ...this.currentQuery(), page, limit: this.pageSize })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const rows = (response.activities ?? []).map((row) => this.normalizeActivity(row));
          this.activities.set(rows);
          this.total.set(response.total ?? 0);
          this.isCrmAdmin.set(response.is_crm_admin);
          this.mergeAuthorsFromActivities(rows);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.interceptorService.openSnackbar({
            type: 'error',
            title: 'Error',
            message: 'No se pudieron cargar las actividades',
          });
        },
      });
  }

  private currentQuery() {
    return {
      search: this.searchControl.value.trim() || undefined,
      type: this.typeControl.value || undefined,
      status: this.statusControl.value || undefined,
      outcome: this.outcomeControl.value || undefined,
      user_id: this.selectedAuthor()?.id || undefined,
      period: this.datePreset,
      date_from: this.datePreset === 'range' ? this.customDateFrom : undefined,
      date_to: this.datePreset === 'range' ? this.customDateTo : undefined,
      attention: this.attention() ?? undefined,
    };
  }

  private normalizeActivity(activity: CrmActivity): CrmActivity {
    if (!activity.user) {
      return activity;
    }
    return {
      ...activity,
      user: {
        ...activity.user,
        display_name: this.userDisplayName(activity.user),
      },
    };
  }

  private mergeAuthorsFromActivities(rows: CrmActivity[]): void {
    if (this.authors().length > 0) {
      return;
    }
    const byId = new Map<string, CrmActivityAuthor>();
    for (const row of rows) {
      if (!row.user?.id) {
        continue;
      }
      const current = byId.get(row.user.id);
      byId.set(row.user.id, {
        id: row.user.id,
        first_name: row.user.first_name,
        last_name: row.user.last_name,
        email: row.user.email,
        display_name: this.userDisplayName(row.user),
        activity_count: (current?.activity_count ?? 0) + 1,
      });
    }
    if (byId.size > 0) {
      this.authors.set([...byId.values()]);
    }
  }

  private userDisplayName(user: CrmActivity['user'] | null | undefined): string {
    if (!user) {
      return '';
    }
    const named = (user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ')).trim();
    return named || user.email || '';
  }

  private authorMatches(author: CrmActivityAuthor, term: string): boolean {
    return [author.display_name, author.first_name, author.last_name, author.email]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(term));
  }

  private toCustomerActivity(activity: CrmActivity): CustomerActivity {
    return {
      id: activity.id,
      customer_id: activity.customer_id,
      type: activity.type as ActivityType,
      status: activity.status as ActivityStatus,
      title: activity.title,
      description: activity.description ?? undefined,
      notes: activity.notes ?? undefined,
      activity_date: activity.activity_date,
      follow_up_date: activity.follow_up_date ?? undefined,
      duration_minutes: activity.duration_minutes ?? undefined,
      outcome: activity.outcome as CustomerActivity['outcome'],
      created_at: activity.created_at,
      updated_at: activity.updated_at,
    };
  }

  readonly allAuthorsOption = ALL_AUTHORS;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
