import { Component, Inject, Injector, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe, NgComponentOutlet } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ExternalLink, LucideAngularModule, X } from 'lucide-angular';
import { LeadService } from '../../../../core/services/leads.service';
import { PhoneComponent } from '../../../../core/components/phone/phone.component';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { LeadEditDialog } from '../lead-edit-dialog/lead-edit-dialog';
import { EmailThreadsSection } from '../email-threads/email-threads-section';

export interface LeadQuickViewData {
  /** Fila del listado: se muestra al instante mientras llega el detalle. */
  lead: any;
}

type QuickTab = 'summary' | 'edit' | 'emails';

/**
 * Vista rápida de un lead (modal con pestañas): Resumen · Editar · Correos.
 * Al cerrar devuelve `true` si hubo cambios, para que el listado se recargue.
 */
@Component({
  selector: 'app-lead-quick-view',
  standalone: true,
  imports: [CommonModule, DatePipe, NgComponentOutlet, LucideAngularModule, PhoneComponent, SpinnerComponent, EmailThreadsSection],
  templateUrl: './lead-quick-view.component.html',
  styleUrl: './lead-quick-view.component.scss',
})
export class LeadQuickViewComponent implements OnInit {
  readonly X = X;
  readonly ExternalLink = ExternalLink;
  readonly LeadEditDialog = LeadEditDialog;

  readonly lead = signal<any>(null);
  readonly loading = signal(true);
  readonly tab = signal<QuickTab>('summary');
  /** Formulario de edición embebido: se crea con datos frescos cada vez que se abre la pestaña. */
  editInjector: Injector | null = null;
  private changed = false;

  readonly tabs: { id: QuickTab; label: string }[] = [
    { id: 'summary', label: 'Resumen' },
    { id: 'edit', label: 'Editar' },
    { id: 'emails', label: 'Correos' },
  ];

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: LeadQuickViewData,
    private dialogRef: MatDialogRef<LeadQuickViewComponent, boolean>,
    private leadService: LeadService,
    private injector: Injector,
    private router: Router,
  ) {
    this.lead.set(data?.lead ?? null);
  }

  ngOnInit(): void {
    this.reload();
  }

  setTab(tab: QuickTab): void {
    if (tab === this.tab()) return;
    if (tab === 'edit') {
      this.editInjector = this.buildEditInjector();
      // El formulario guarda sin cerrar: al volver a Resumen se recarga y, al cerrar,
      // el listado también.
      this.changed = true;
    }
    if (tab === 'summary' && this.changed) {
      this.reload();
    }
    this.tab.set(tab);
  }

  openFullDetail(): void {
    const id = this.lead()?.id;
    this.dialogRef.close(this.changed);
    if (id) this.router.navigate(['/leads/detail', id]);
  }

  close(): void {
    this.dialogRef.close(this.changed);
  }

  fullName(lead: any): string {
    return [lead?.name, lead?.lastname].filter(Boolean).join(' ') || 'Lead sin nombre';
  }

  websiteUrl(site: string | null | undefined): string {
    if (!site) return '';
    return site.startsWith('http') ? site : `https://${site}`;
  }

  private reload(): void {
    const id = this.lead()?.id;
    if (!id) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.leadService.getDetail(id).subscribe({
      next: (detail) => {
        this.lead.set({ ...this.lead(), ...detail });
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  /**
   * El formulario existente (LeadEditDialog) espera vivir en un diálogo: le damos los
   * datos del lead y un "dialogRef" propio para usarlo dentro de la pestaña.
   */
  private buildEditInjector(): Injector {
    const markChanged = () => {
      this.changed = true;
    };
    return Injector.create({
      parent: this.injector,
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { ...this.lead() } },
        {
          provide: MatDialogRef,
          useValue: {
            close: (updated?: unknown) => {
              const saved = typeof updated === 'function' ? (updated as () => boolean)() : !!updated;
              if (saved) markChanged();
              this.setTab('summary');
            },
          },
        },
      ],
    });
  }
}
