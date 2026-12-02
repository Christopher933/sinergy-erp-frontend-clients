import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Info, LucideAngularModule } from 'lucide-angular';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { Guide, GuideSection, WHATSAPP_GUIDES } from './whatsapp-integration-guide.content';

interface InlineSegment {
  kind: 'text' | 'code' | 'bold' | 'link';
  text: string;
  href?: string;
}

const INLINE_PATTERN = /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*)/g;

/**
 * Guías para usar WhatsApp desde otro proyecto. El contenido se genera desde los .md del backend
 * (src/api/whatsapp/docs) con `node scripts/generate-whatsapp-guide.js`.
 */
@Component({
  selector: 'app-whatsapp-integration-guide',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, LucideAngularModule, PageHeaderComponent],
  templateUrl: './whatsapp-integration-guide.component.html',
  styleUrl: './whatsapp-integration-guide.component.scss',
})
export class WhatsappIntegrationGuideComponent {
  readonly ArrowLeft = ArrowLeft;
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly Copy = Copy;
  readonly Info = Info;

  readonly guides: Guide[] = WHATSAPP_GUIDES;
  readonly guideId = signal<string>(WHATSAPP_GUIDES[0].id);
  readonly sectionId = signal<string>(WHATSAPP_GUIDES[0].sections[0].id);

  private readonly inlineCache = new Map<string, InlineSegment[]>();

  constructor(private interceptor: InterceptorService) {}

  readonly guide = computed<Guide>(() => this.guides.find((g) => g.id === this.guideId()) ?? this.guides[0]);

  readonly active = computed<GuideSection>(() => {
    const sections = this.guide().sections;
    return sections.find((s) => s.id === this.sectionId()) ?? sections[0];
  });

  /** Sección anterior y siguiente para navegar al pie de la guía. */
  private readonly activeIndex = computed(() => this.guide().sections.indexOf(this.active()));
  readonly prevSection = computed<GuideSection | null>(() => this.guide().sections[this.activeIndex() - 1] ?? null);
  readonly nextSection = computed<GuideSection | null>(() => this.guide().sections[this.activeIndex() + 1] ?? null);

  selectGuide(id: string): void {
    const guide = this.guides.find((g) => g.id === id);
    if (!guide) return;
    this.guideId.set(guide.id);
    this.sectionId.set(guide.sections[0].id);
  }

  selectSection(id: string): void {
    this.sectionId.set(id);
    // Al cambiar de sección se vuelve al inicio del documento.
    document.querySelector('.wig-page')?.scrollIntoView({ block: 'start' });
  }

  /** Convierte `código`, **negritas** y [enlaces](url) en segmentos para la plantilla. */
  inline(text: string): InlineSegment[] {
    const cached = this.inlineCache.get(text);
    if (cached) return cached;

    const segments = text
      .split(INLINE_PATTERN)
      .filter((part) => part !== '')
      .map((part): InlineSegment => {
        if (part.startsWith('`')) return { kind: 'code', text: part.slice(1, -1) };
        if (part.startsWith('**')) return { kind: 'bold', text: part.slice(2, -2) };
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (link) return { kind: 'link', text: link[1], href: link[2] };
        return { kind: 'text', text: part };
      });
    this.inlineCache.set(text, segments);
    return segments;
  }

  async copy(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.interceptor.openSnackbar({ type: 'success', title: 'Copiado', message: 'Código copiado al portapapeles' });
    } catch {
      this.interceptor.openSnackbar({ type: 'error', title: 'Error', message: 'No se pudo copiar el código' });
    }
  }
}
