import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ToastService } from '../../../../core/services/toast.service';
import { CONCEPT_GROUPS, ENTRY_TYPES, GROUPINGS, RULES } from '../../config/labels.config';
import type { EntryType, LedgerRule, LedgerSettings } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import { LedgerContextService } from '../../services/ledger-context.service';
import { previewConcept } from '../../utils/ledger-format.util';

type Section = 'rules' | 'accounts' | 'general';

/** Reglas de pólizas, cuentas que usan y opciones generales. Se guarda todo junto. */
@Component({
  selector: 'app-ledger-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ledger-settings.component.html',
  styleUrl: './ledger-settings.component.scss',
})
export class LedgerSettingsComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly toast = inject(ToastService);
  readonly context = inject(LedgerContextService);

  readonly sections: Array<[Section, string]> = [
    ['rules', 'Reglas de pólizas'],
    ['accounts', 'Cuentas'],
    ['general', 'General'],
  ];
  readonly types = Object.entries(ENTRY_TYPES) as Array<[EntryType, string]>;
  readonly rules = RULES;
  readonly groupings = GROUPINGS;
  readonly conceptGroups = CONCEPT_GROUPS;
  readonly preview = previewConcept;

  readonly section = signal<Section>('rules');
  readonly draft = signal<LedgerSettings | null>(null);
  readonly saving = signal(false);
  readonly dirty = computed(() => JSON.stringify(this.draft()) !== JSON.stringify(this.context.settings()));
  /** Las subcuentas de clientes y proveedores no se eligen aquí. */
  readonly accounts = computed(() => this.context.postable().filter((account) => !account.party_type));

  constructor() {
    effect(() => {
      const settings = this.context.settings();
      untracked(() => this.draft.set(settings));
    });
  }

  set<K extends keyof LedgerSettings>(field: K, value: LedgerSettings[K]): void {
    this.draft.update((draft) => draft && { ...draft, [field]: value });
  }

  setRule<K extends keyof LedgerRule>(key: string, field: K, value: LedgerRule[K]): void {
    this.draft.update(
      (draft) =>
        draft && { ...draft, rules: draft.rules.map((rule) => (rule.key === key ? { ...rule, [field]: value } : rule)) },
    );
  }

  setAccount(concept: string, id: string): void {
    this.draft.update((draft) => draft && { ...draft, accounts: { ...draft.accounts, [concept]: id } });
  }

  reset(): void {
    this.draft.set(this.context.settings());
  }

  save(): void {
    const draft = this.draft();
    if (!draft || this.saving()) return;
    this.saving.set(true);
    const { cost_method, numbering, customer_accounts, vendor_accounts, accounts, rules, auto_generate } = draft;
    this.api
      .saveSettings(this.context.fiscalId(), { cost_method, numbering, customer_accounts, vendor_accounts, accounts, rules, auto_generate })
      .subscribe({
        next: (settings) => {
          this.saving.set(false);
          this.context.settings.set(settings);
          this.toast.success('Configuración guardada. Aplica a las pólizas que generes desde ahora');
        },
        error: (error) => {
          this.saving.set(false);
          this.context.showError(error, 'No se pudo guardar la configuración');
        },
      });
  }
}
