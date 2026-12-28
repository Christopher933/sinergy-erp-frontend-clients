import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucideAngularModule, Building2, Search, User, X } from 'lucide-angular';
import { Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { CustomerFilterOption, CustomerOptions } from '../../models/sales-order.model';
import { SalesOrderService } from '../../services/sales-order.service';

interface OptionRow {
  key: string;
  isRazon: boolean;
  title: string;
  detail: string;
  value: CustomerFilterOption;
}

/** Un solo campo: razón social (todos sus clientes), nombre, teléfono, RFC o correo. */
@Component({
  selector: 'app-customer-filter',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './customer-filter.component.html',
  styleUrl: './customer-filter.component.scss',
})
export class CustomerFilterComponent {
  readonly value = input<CustomerFilterOption | null>(null);
  readonly picked = output<CustomerFilterOption | null>();

  readonly SearchIcon = Search;
  readonly RazonIcon = Building2;
  readonly CustomerIcon = User;
  readonly ClearIcon = X;

  readonly text = signal('');
  readonly state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly active = signal(0);
  private readonly options = signal<CustomerOptions>({ groups: [], customers: [] });

  readonly rows = computed<OptionRow[]>(() => {
    const { groups, customers } = this.options();
    return [
      ...groups.map((group) => ({
        key: `r:${group.razon}`,
        isRazon: true,
        title: group.razon,
        detail: [`Razón social · ${group.customers} clientes`, group.rfc].filter(Boolean).join(' · '),
        value: { id: null, razon: group.razon, label: group.razon },
      })),
      ...customers.map((customer) => ({
        key: `c:${customer.id}`,
        isRazon: false,
        title: customer.name,
        detail: [customer.razon, customer.phone].filter(Boolean).join(' · '),
        value: { id: String(customer.id), razon: null, label: customer.name },
      })),
    ];
  });

  private readonly orders = inject(SalesOrderService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private readonly typed = new Subject<string>();

  constructor() {
    this.typed
      .pipe(
        tap((text) => this.state.set(text.length < 2 ? 'idle' : 'loading')),
        debounceTime(250),
        switchMap((text) =>
          text.length < 2
            ? of(null)
            : this.orders.searchCustomerOptions(text).pipe(
                catchError(() => {
                  this.state.set('error');
                  return of(null);
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((options) => {
        this.options.set(options ?? { groups: [], customers: [] });
        this.active.set(0);
        if (options) this.state.set('ready');
      });
  }

  onInput(value: string): void {
    this.text.set(value);
    this.typed.next(value.trim());
  }

  onKey(event: KeyboardEvent): void {
    const total = this.rows().length;
    if (event.key === 'Escape' && this.text()) {
      event.preventDefault();
      event.stopPropagation();
      this.reset();
      return;
    }
    if (this.state() !== 'ready' || !total) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((index) => (index + (event.key === 'ArrowDown' ? 1 : -1) + total) % total);
      setTimeout(() => this.host.nativeElement.querySelector('.cf-option.is-active')?.scrollIntoView({ block: 'nearest' }));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.pick(this.rows()[this.active()]);
    }
  }

  pick(row: OptionRow): void {
    this.reset();
    this.picked.emit(row.value);
  }

  clear(): void {
    this.picked.emit(null);
    setTimeout(() => this.box()?.nativeElement.focus());
  }

  private reset(): void {
    this.text.set('');
    this.typed.next('');
    this.options.set({ groups: [], customers: [] });
  }
}
