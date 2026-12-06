import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, signal } from '@angular/core';
import { ToastService } from '../../../../core/services/toast.service';
import { VersionDetail } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import { shortDate } from '../../utils/price-update-calc';
import { addDaysIso, todayIso } from '../../utils/version-status';

/** Confirmar publicación: vigencia final y resumen de lo que cambia. */
@Component({
  selector: 'app-publish-dialog',
  standalone: true,
  templateUrl: './publish-dialog.component.html',
  styleUrl: './publish-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublishDialogComponent implements OnInit {
  @Input({ required: true }) detail!: VersionDetail;
  @Input() currentName: string | null = null;
  @Output() closed = new EventEmitter<void>();
  @Output() published = new EventEmitter<VersionDetail>();

  readonly validFrom = signal(todayIso());
  readonly validTo = signal('');
  readonly saving = signal(false);
  readonly rangeInvalid = computed(() => !!this.validTo() && this.validTo() < this.validFrom());

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
  ) {}

  ngOnInit(): void {
    const version = this.detail.version;
    this.validFrom.set(version.valid_from || todayIso());
    this.validTo.set(version.valid_to || addDaysIso(this.validFrom(), 6));
  }

  changedLists() {
    return this.detail.lists.filter((list) => list.changed_count > 0);
  }

  short(value: string): string {
    return shortDate(value);
  }

  submit(): void {
    if (this.saving() || !this.validFrom() || this.rangeInvalid()) return;
    this.saving.set(true);
    this.api
      .publish(this.detail.version.id, { valid_from: this.validFrom(), valid_to: this.validTo() || null })
      .subscribe({
        next: (detail) => {
          this.saving.set(false);
          this.published.emit(detail);
        },
        error: (err) => {
          this.saving.set(false);
          this.toast.show(err?.error?.message || 'No se pudo publicar', 'error');
        },
      });
  }
}
