import { Component, Input, OnChanges, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiDatePipe } from '../../../../core/pipes/api-date.pipe';
import { MatDialog } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ChevronRight, LucideAngularModule, Plus } from 'lucide-angular';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { AuthService } from '../../../../core/services/auth.service';
import { CustomerActivityService } from '../../services/customer-activity.service';
import {
  ActivitySummary,
  ActivityStatus,
  ActivityType,
  CustomerActivity,
  CustomerActivityUser,
  CustomerAssignedSellerUser,
  CustomerRegisteredByUser,
} from '../../models/customer-group.model';
import { CustomerActivityFormDialogComponent } from '../customer-activity-form-dialog/customer-activity-form-dialog.component';
import { CUSTOMER_ACTIVITY_FORM_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import {
  getActivityOutcomeLabel,
  getActivityStatusClass,
  getActivityStatusLabel,
  getActivityTypeClass,
  getActivityTypeLabel,
} from '../../utils/activity-label.util';

@Component({
  selector: 'app-customer-activities',
  standalone: true,
  imports: [CommonModule, ApiDatePipe, LucideAngularModule, FilterClearButtonComponent, SpinnerComponent],
  templateUrl: './customer-activities.component.html',
  styleUrl: './customer-activities.component.scss',
})
export class CustomerActivitiesComponent implements OnInit, OnChanges, OnDestroy {
  @Input({ required: true }) customerId!: number | string;
  /** Si la actividad no trae autor, se muestra el vendedor del cliente o quien lo registró. */
  @Input() fallbackSeller: CustomerAssignedSellerUser | CustomerRegisteredByUser | null = null;

  activities = signal<CustomerActivity[]>([]);
  summary = signal<ActivitySummary | null>(null);
  loading = signal(false);
  summaryLoading = signal(false);
  total = signal(0);
  page = signal(1);
  readonly pageSize = 10;

  readonly PlusIcon = Plus;
  readonly ChevronRightIcon = ChevronRight;

  readonly activityTypes = Object.values(ActivityType);
  readonly activityStatuses = Object.values(ActivityStatus);

  selectedType = signal<string>('');
  selectedStatus = signal<string>('');

  private destroy$ = new Subject<void>();

  constructor(
    private activityService: CustomerActivityService,
    private dialog: MatDialog,
    private interceptorService: InterceptorService,
    private authService: AuthService,
  ) {}

  get canUpdateCustomer(): boolean {
    return this.authService.hasEntityPermission('customers', 'Update');
  }

  ngOnInit(): void {
    this.reloadIfReady();
  }

  ngOnChanges(): void {
    this.reloadIfReady();
  }

  /** Cliente ya cargado: ngOnChanges corre antes de ngOnInit y cargaba todo dos veces. */
  private loadedCustomerId: string | number | null = null;

  private reloadIfReady(): void {
    if (this.customerId == null || this.customerId === '') {
      return;
    }
    if (this.loadedCustomerId === this.customerId) {
      return;
    }
    this.loadedCustomerId = this.customerId;
    this.loadActivities(1);
    this.loadSummary();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get numericCustomerId(): number {
    return Number(this.customerId);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.total() / this.pageSize));
  }

  get hasPrevPage(): boolean {
    return this.page() > 1;
  }

  get hasNextPage(): boolean {
    return this.page() < this.totalPages;
  }

  loadActivities(page = this.page()): void {
    this.loading.set(true);
    this.page.set(page);

    const filters: Record<string, string> = {
      sort_by: 'activity_date',
      sort_order: 'DESC',
    };
    if (this.selectedType()) filters['type'] = this.selectedType();
    if (this.selectedStatus()) filters['status'] = this.selectedStatus();

    this.activityService
      .getActivities(this.numericCustomerId, page, this.pageSize, filters)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.activities.set(response.activities);
          this.total.set(response.total);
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

  loadSummary(): void {
    this.summaryLoading.set(true);

    this.activityService
      .getActivitySummary(this.numericCustomerId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (summary) => {
          this.summary.set(summary);
          this.summaryLoading.set(false);
        },
        error: () => {
          this.summaryLoading.set(false);
        },
      });
  }

  onFilterChange(): void {
    this.loadActivities(1);
  }

  clearFilters(): void {
    this.selectedType.set('');
    this.selectedStatus.set('');
    this.loadActivities(1);
  }

  goToPrevPage(): void {
    if (this.hasPrevPage) {
      this.loadActivities(this.page() - 1);
    }
  }

  goToNextPage(): void {
    if (this.hasNextPage) {
      this.loadActivities(this.page() + 1);
    }
  }

  openCreateModal(): void {
    if (!this.canUpdateCustomer) return;
    const dialogRef = this.dialog.open(CustomerActivityFormDialogComponent, {
      ...CUSTOMER_ACTIVITY_FORM_DIALOG_CONFIG,
      data: { customerId: this.numericCustomerId },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Actividad registrada correctamente',
        });
        this.loadActivities(1);
        this.loadSummary();
      }
    });
  }

  openEditModal(activity: CustomerActivity): void {
    if (!this.canUpdateCustomer) return;
    const dialogRef = this.dialog.open(CustomerActivityFormDialogComponent, {
      ...CUSTOMER_ACTIVITY_FORM_DIALOG_CONFIG,
      data: { customerId: this.numericCustomerId, activity },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Actividad actualizada correctamente',
        });
        this.loadActivities();
        this.loadSummary();
      }
    });
  }

  getTypeLabel = getActivityTypeLabel;
  getStatusLabel = getActivityStatusLabel;
  getOutcomeLabel = getActivityOutcomeLabel;
  getStatusClass = getActivityStatusClass;
  getTypeClass = getActivityTypeClass;

  sellerName(activity: CustomerActivity): string {
    return this.personName(activity.user) || this.personName(this.fallbackSeller);
  }

  private personName(
    user: CustomerActivityUser | CustomerAssignedSellerUser | CustomerRegisteredByUser | null | undefined,
  ): string {
    if (!user) {
      return '';
    }
    const record = user as {
      display_name?: string | null;
      first_name?: string | null;
      last_name?: string | null;
      email?: string | null;
    };
    const named = (
      record.display_name || [record.first_name, record.last_name].filter(Boolean).join(' ')
    ).trim();
    return named || (record.email ?? '').trim();
  }
}
