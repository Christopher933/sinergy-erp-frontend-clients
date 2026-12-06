import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  computed,
  signal,
} from '@angular/core';
import { VersionList } from '../../models/price-list-version.model';

/**
 * Engrane "Listas": por lista, el ojo la muestra u oculta en la hoja (preferencia local)
 * y el lápiz la deja modificar en el borrador (se guarda en la versión).
 */
@Component({
  selector: 'app-list-picker',
  standalone: true,
  templateUrl: './list-picker.component.html',
  styleUrl: './list-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListPickerComponent {
  @Input({ required: true }) set lists(value: VersionList[]) {
    this.listsSig.set(value);
  }
  @Input({ required: true }) set visible(value: ReadonlySet<string>) {
    this.visibleSig.set(value);
  }
  /** Si es false (versión publicada) solo se elige qué ver. */
  @Input() canEditLists = false;
  @Input() saving = false;
  @Output() visibleChange = new EventEmitter<ReadonlySet<string>>();
  @Output() editableChange = new EventEmitter<string[]>();

  readonly open = signal(false);
  readonly query = signal('');
  readonly listsSig = signal<VersionList[]>([]);
  readonly visibleSig = signal<ReadonlySet<string>>(new Set());

  readonly filtered = computed(() => {
    const term = normalize(this.query());
    if (!term) return this.listsSig();
    return this.listsSig().filter((list) => normalize(`${list.label} ${list.name}`).includes(term));
  });
  readonly visibleCount = computed(() => this.listsSig().filter((list) => this.visibleSig().has(list.id)).length);
  readonly editableCount = computed(() => this.listsSig().filter((list) => list.editable).length);

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  @HostListener('document:mousedown', ['$event'])
  onDocument(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.open.set(false);
  }

  toggleOpen(): void {
    this.open.update((value) => !value);
  }

  isVisible(id: string): boolean {
    return this.visibleSig().has(id);
  }

  toggleVisible(id: string): void {
    const next = new Set(this.visibleSig());
    if (next.has(id)) {
      if (next.size === 1) return; // Siempre queda al menos una lista a la vista.
      next.delete(id);
    } else {
      next.add(id);
    }
    this.visibleChange.emit(next);
  }

  toggleEditable(list: VersionList): void {
    if (!this.canEditLists || this.saving) return;
    const ids = this.listsSig()
      .filter((item) => (item.id === list.id ? !item.editable : item.editable))
      .map((item) => item.id);
    this.editableChange.emit(ids);
    // Lo que se modifica debe verse.
    if (!list.editable && !this.visibleSig().has(list.id)) {
      this.visibleChange.emit(new Set([...this.visibleSig(), list.id]));
    }
  }

  showAll(): void {
    this.visibleChange.emit(new Set(this.listsSig().map((list) => list.id)));
  }

  showEditableOnly(): void {
    const ids = this.listsSig().filter((list) => list.editable).map((list) => list.id);
    if (ids.length) this.visibleChange.emit(new Set(ids));
  }

  marginText(list: VersionList): string {
    return list.margin_percent == null ? 'Sin margen' : `Margen ${Number(list.margin_percent)}%`;
  }
}

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
}
