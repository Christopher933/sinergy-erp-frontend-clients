import { describe, expect, it } from 'vitest';
import { buildEscPosTicketHtml } from './escpos-ticket-html.util';
import { EscPosPreviewLine } from './escpos-preview.util';

const line = (text: string, extra: Partial<EscPosPreviewLine> = {}) => ({ kind: 'text', text, ...extra }) as EscPosPreviewLine;

describe('buildEscPosTicketHtml', () => {
  it('PassPRNT: el renglón de importe va en dos columnas (el precio no se parte)', () => {
    const html = buildEscPosTicketHtml([line(`EXTRA 1/2 SHOT${' '.repeat(28)}$25.00`)], { target: 'passprnt' });
    expect(html).toContain('<span class="k">EXTRA 1/2 SHOT</span><span class="v">$25.00</span>');
  });

  it('QZ y renglones centrados se quedan como texto', () => {
    expect(buildEscPosTicketHtml([line('A    $1.00')], { target: 'qz' })).not.toContain('class="k"');
    expect(buildEscPosTicketHtml([line('15 dic 2026,  4:06 pm', { align: 'center' })], { target: 'passprnt' })).not.toContain(
      'class="k"',
    );
  });
});
