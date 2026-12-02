import { Component, Inject, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ButtonComponent } from '../../../../core/components/button/button.component';
import { LeadService } from '../../../../core/services/leads.service';
import { CustomerService } from '../../../../core/services/customer.service';

interface CustomerOption {
  id: number;
  label: string;
  detail: string;
}

@Component({
  selector: 'app-lead-convert-dialog',
  standalone: true,
  styleUrls: ['./lead-convert-dialog.scss'],
  imports: [CommonModule, FormsModule, LucideAngularModule, ButtonComponent],
  templateUrl: 'lead-convert-dialog.html',
})
export class LeadConvertDialog implements OnDestroy {
  readonly X = X;
  mode = signal<'new' | 'existing'>('new');
  saving = signal(false);
  searching = signal(false);
  error = signal('');
  search = '';
  results = signal<CustomerOption[]>([]);
  selectedId = signal<number | null>(null);

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    public dialogRef: MatDialogRef<LeadConvertDialog>,
    @Inject(MAT_DIALOG_DATA) public data: { lead: any },
    private leads: LeadService,
    private customers: CustomerService,
  ) {}

  ngOnDestroy() {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  leadLabel(): string {
    const lead = this.data?.lead || {};
    return [lead.name, lead.lastname].filter(Boolean).join(' ').trim() || 'este lead';
  }

  choose(mode: 'new' | 'existing') {
    this.mode.set(mode);
    this.error.set('');
  }

  onSearch() {
    this.selectedId.set(null);
    this.error.set('');
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const term = this.search.trim();
    if (term.length < 2) {
      this.results.set([]);
      this.searching.set(false);
      return;
    }
    this.searching.set(true);
    this.searchTimer = setTimeout(() => {
      this.customers.getCustomers({ search: term, limit: 8 }).subscribe({
        next: (response) => {
          this.results.set(this.unwrap(response));
          this.searching.set(false);
        },
        error: () => {
          this.results.set([]);
          this.searching.set(false);
          this.error.set('No se pudo buscar clientes.');
        },
      });
    }, 250);
  }

  selectCustomer(id: number) {
    this.selectedId.set(id);
    this.error.set('');
  }

  submit() {
    if (this.saving()) return;
    const leadId = this.data?.lead?.id;
    if (!leadId) return;

    const mode = this.mode();
    if (mode === 'existing' && !this.selectedId()) {
      this.error.set('Selecciona un cliente.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const body = mode === 'existing'
      ? { mode, customer_id: this.selectedId() }
      : { mode };
    this.leads.convert(leadId, body).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.dialogRef.close(res);
      },
      error: (err) => {
        this.saving.set(false);
        const message = err?.error?.message;
        this.error.set(Array.isArray(message) ? message[0] : message || 'No se pudo convertir el lead.');
      },
    });
  }

  private unwrap(response: unknown): CustomerOption[] {
    const rows = Array.isArray(response)
      ? response
      : response && typeof response === 'object' && Array.isArray((response as { data?: unknown }).data)
        ? (response as { data: any[] }).data
        : [];
    return rows.map((row) => {
      const person = [row?.name, row?.lastname].filter(Boolean).join(' ').trim();
      const company = (row?.company_name || '').trim();
      return {
        id: Number(row?.id),
        label: person || company || 'Cliente',
        detail: [company && company !== person ? company : '', row?.email || ''].filter(Boolean).join(' · '),
      };
    }).filter((row) => Number.isFinite(row.id));
  }
}
