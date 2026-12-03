import { Component, signal, computed, viewChild, NO_ERRORS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideAngularModule,
  Pencil,
  UserPlus,
  User,
  MapPin,
  Plus,
  Mail,
  Phone,
  Users,
  CheckSquare,
  StickyNote,
  CalendarClock,
  RotateCw,
  Activity,
  ExternalLink,
} from 'lucide-angular';
import { LEAD_FORM_DIALOG_CONFIG, LeadEditDialog } from '../../components/lead-edit-dialog/lead-edit-dialog';
import { LeadService } from '../../../../core/services/leads.service';
import { LeadActivityDialog } from '../../components/lead-activity-dialog/lead-activity-dialog';
import { LeadAddressDialog } from '../../components/lead-address-dialog/lead-address-dialog';
import { LeadConvertDialog } from '../../components/lead-convert-dialog/lead-convert-dialog';
import { EmailThreadsSection } from '../../components/email-threads/email-threads-section';
import { PhoneComponent } from '../../../../core/components/phone/phone.component';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';

type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';

const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  call: 'Llamada',
  email: 'Correo',
  meeting: 'Reunión',
  note: 'Nota',
  task: 'Tarea',
  follow_up: 'Seguimiento',
};

const ADDRESS_TYPE_LABELS: Record<string, string> = {
  billing: 'Facturación',
  shipping: 'Envío',
  home: 'Casa',
  office: 'Oficina',
  work: 'Trabajo',
  other: 'Otra',
};

const STATUS_LABELS: Record<string, string> = {
  completed: 'Completada',
  done: 'Completada',
  pending: 'Pendiente',
  scheduled: 'Programada',
  in_progress: 'En curso',
  cancelled: 'Cancelada',
  canceled: 'Cancelada',
};

@Component({
  selector: 'app-lead-detail',
  standalone: true,
  schemas: [NO_ERRORS_SCHEMA],
  imports: [CommonModule, RouterLink, LucideAngularModule, EmailThreadsSection, PhoneComponent, SpinnerComponent],
  templateUrl: 'lead-detail.html',
  styleUrl: 'lead-detail.scss',
})
export class LeadDetail {
  readonly PencilIcon = Pencil;
  readonly UserPlusIcon = UserPlus;
  readonly UserIcon = User;
  readonly MapPinIcon = MapPin;
  readonly PlusIcon = Plus;
  readonly MailIcon = Mail;
  readonly ExternalLinkIcon = ExternalLink;

  lead_id = signal(null);
  lead: any = signal({});
  activities: any = signal([]);
  loading = signal(true);

  /** Sección de correos: se usa para abrir el redactor desde el encabezado de la tarjeta. */
  threads = viewChild(EmailThreadsSection);

  loaded = computed(() => !!this.lead()?.id);

  fullName = computed(() => {
    const l = this.lead();
    return [l?.name, l?.lastname].filter(Boolean).join(' ') || 'Lead';
  });

  initials = computed(() => {
    const l = this.lead();
    const a = (l?.name || '').trim().charAt(0);
    const b = (l?.lastname || '').trim().charAt(0);
    return (a + b).toUpperCase() || '?';
  });

  /** Estado de contacto (mismo criterio que app-status-badge). */
  contactStatus = computed<{ label: string; tone: Tone } | null>(() => {
    const l = this.lead();
    if (!l?.id) return null;
    if (l.email_contacted && l.customer_answered) return { label: 'Respondido', tone: 'good' };
    if (l.email_contacted) return { label: 'Contactado', tone: 'info' };
    return { label: 'No contactado', tone: 'neutral' };
  });

  addresses = computed<any[]>(() => this.lead()?.addresses ?? []);
  leadActivities = computed<any[]>(() => this.lead()?.activities ?? []);

  constructor(public dialog: MatDialog, public leads_service: LeadService, public route: ActivatedRoute, private router: Router) {
    this.lead_id.set(this.route.snapshot.paramMap.get('id'));
  }

  ngOnInit() {
    this.getDetail();
  }

  openConvert() {
    this.dialog.open(LeadConvertDialog, {
      data: { lead: this.lead() },
    }).afterClosed().subscribe(res => {
      if (res?.customer_id) {
        this.router.navigate(['/customers/detail', res.customer_id]);
      }
    });
  }

  openCustomer() {
    const id = this.lead()?.customer_id;
    if (id) this.router.navigate(['/customers/detail', id]);
  }

  openEdit() {
    this.dialog.open(LeadEditDialog, {
      ...LEAD_FORM_DIALOG_CONFIG,
      data: this.lead(),
    }).afterClosed().subscribe(res => {
      if (res) {
        this.getDetail();
      }
    });
  }

  openCompose() {
    this.threads()?.openComposeModal();
  }

  getDetail() {
    this.leads_service.getDetail(this.lead_id()).subscribe({
      next: res => {
        this.lead.set(res);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  createActivity() {
    this.dialog.open(LeadActivityDialog, {
      width: '640px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      autoFocus: false,
      data: {
        lead_id: this.lead_id()
      }
    }).afterClosed().subscribe(res => {
      if (res) {
        this.getDetail();
      }
    });
  }

  createAddress() {
    this.dialog.open(LeadAddressDialog, {
      width: '640px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      autoFocus: false,
      data: {
        lead_id: this.lead_id()
      }
    }).afterClosed().subscribe(res => {
      if (res) {
        this.getDetail();
      }
    });
  }

  mapsUrl(address): string {
    const parts = [
      address.street_address,
      address.city,
      address.state,
      address.postal_code,
      address.country,
    ].filter(Boolean);

    const query = parts.join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  websiteUrl(website?: string): string {
    if (!website) return '';
    return website.startsWith('http') ? website : `https://${website}`;
  }

  addressLocation(address: any): string {
    return [address?.city, address?.state, address?.postal_code, address?.country].filter(Boolean).join(', ');
  }

  addressTypeLabel(type?: string): string {
    if (!type) return '';
    return ADDRESS_TYPE_LABELS[type.toLowerCase()] ?? this.humanize(type);
  }

  activityTypeLabel(type?: string): string {
    if (!type) return 'Actividad';
    return ACTIVITY_TYPE_LABELS[type.toLowerCase()] ?? this.humanize(type);
  }

  activityIcon(type?: string) {
    switch ((type || '').toLowerCase()) {
      case 'call': return Phone;
      case 'email': return Mail;
      case 'meeting': return Users;
      case 'note': return StickyNote;
      case 'task': return CheckSquare;
      case 'follow_up': return RotateCw;
      default: return type ? CalendarClock : Activity;
    }
  }

  activityStatusLabel(status?: string): string {
    if (!status) return '';
    return STATUS_LABELS[status.toLowerCase()] ?? this.humanize(status);
  }

  activityStatusTone(status?: string): Tone {
    switch ((status || '').toLowerCase()) {
      case 'completed':
      case 'done':
        return 'good';
      case 'pending':
      case 'scheduled':
        return 'warn';
      case 'in_progress':
        return 'info';
      case 'cancelled':
      case 'canceled':
        return 'bad';
      default:
        return 'neutral';
    }
  }

  humanize(value?: string): string {
    if (!value) return '';
    const s = value.replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
}
