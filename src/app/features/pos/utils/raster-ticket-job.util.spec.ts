import { describe, expect, it } from 'vitest';
import { buildEscPosPrintLines } from './escpos-preview.util';
import { buildEscPosTicketHtml } from './escpos-ticket-html.util';
import { parseTicketSize, rasterTicketConfig, rasterTicketData } from './raster-ticket-job.util';

const bytes = new TextEncoder().encode('\x1b@\x1ba\x01\x1b!\x30LA GONDOLA\n\x1b!\x00\x1ba\x00AMERICANO CALIENTE        $18.00\n');

describe('rasterTicketJob', () => {
  it('normal: mismo trabajo de siempre (72 mm, sin reescalar)', () => {
    expect(rasterTicketConfig('Ticket')).toEqual({
      jobName: 'Ticket',
      units: 'mm',
      margins: 0,
      scaleContent: false,
      colorType: 'blackwhite',
      interpolation: 'nearest-neighbor',
    });
    expect(rasterTicketData(bytes)).toEqual({
      type: 'pixel',
      format: 'html',
      flavor: 'plain',
      data: buildEscPosTicketHtml(buildEscPosPrintLines(bytes)),
      options: { pageWidth: 72 },
    });
  });

  it('ajustar: mismo HTML; QZ lo agranda al ancho de la hoja', () => {
    expect(rasterTicketConfig('Ticket', 'fit').scaleContent).toBe(true);
    expect(rasterTicketData(bytes, 'fit')).toEqual(rasterTicketData(bytes));
  });

  it('doble y triple: letra y ancho crecen juntos y caben en hoja carta', () => {
    const double = rasterTicketData(bytes, 'double') as { data: string; options: { pageWidth: number } };
    expect(double.options.pageWidth).toBe(144);
    expect(double.data).toContain('width:144mm');
    expect(double.data).toContain('font-size:4.9mm');
    const triple = rasterTicketData(bytes, 'triple') as { options: { pageWidth: number } };
    expect(triple.options.pageWidth).toBeLessThan(215);
  });

  it('un valor guardado desconocido se ignora', () => {
    expect(parseTicketSize('fit')).toBe('fit');
    expect(parseTicketSize('x')).toBeNull();
    expect(parseTicketSize(null)).toBeNull();
  });
});
