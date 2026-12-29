import { ENTRY_TYPES } from '../config/labels.config';
import type { LedgerEntryDetail } from '../models/general-ledger.model';
import { formatDay } from './ledger-format.util';

const amount = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const escape = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const cell = (value: unknown, css = ''): string => `<td class="${css}">${escape(value)}</td>`;

/** Hoja de la póliza: movimientos, total y comprobantes, en el orden que usa el contador. */
export function entryPrintHtml(entry: LedgerEntryDetail, company: string, rfc: string): string {
  const lines = entry.lines
    .map(
      (line) =>
        `<tr>${cell(line.line_number)}${cell(line.reference)}${cell(line.account_code)}<td>${escape(line.account_name)}${
          line.description && line.description !== line.account_name ? `<small>${escape(line.description)}</small>` : ''
        }</td>${cell(line.branch)}${cell(line.debit ? amount.format(line.debit) : '', 'n')}${cell(
          line.credit ? amount.format(line.credit) : '',
          'n',
        )}</tr>`,
    )
    .join('');
  const documents = entry.documents
    .map(
      (document) =>
        `<tr>${cell(formatDay(document.date))}${cell(document.folio)}${cell(document.invoice_folio)}${cell(
          document.uuid,
        )}${cell(document.rfc)}${cell(document.name)}${cell(amount.format(document.total), 'n')}</tr>`,
    )
    .join('');
  const title = `Póliza de ${ENTRY_TYPES[entry.type]} ${entry.number ?? '(borrador)'}`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escape(title)}</title><style>
    @page{size:letter;margin:12mm}*{box-sizing:border-box}
    body{margin:0;color:#111;font:10px/1.35 Arial,sans-serif}
    header{display:flex;justify-content:space-between;gap:20px;padding-bottom:8px;border-bottom:2px solid #111}
    h1{margin:0;font-size:14px}h2{margin:16px 0 4px;font-size:11px}p{margin:2px 0}
    table{width:100%;border-collapse:collapse}thead{display:table-header-group}
    th{padding:4px;border-bottom:1px solid #111;text-align:left}td{padding:3px 4px;border-bottom:1px solid #ddd;vertical-align:top}
    tr{break-inside:avoid}.n{text-align:right;white-space:nowrap}small{display:block;color:#555}
    tfoot td{border-top:1px solid #111;font-weight:bold}</style></head><body>
    <header><div><h1>${escape(company)}</h1><p>${escape(rfc)}</p></div>
    <div class="n"><h1>${escape(title)}</h1><p>${formatDay(entry.date)}${
      entry.status === 'cancelled' ? ' · CANCELADA' : ''
    }</p></div></header>
    <p><b>Concepto:</b> ${escape(entry.concept)}</p>
    <table><thead><tr><th>No.</th><th>Refer.</th><th>Cuenta</th><th>Nombre</th><th>Sucursal</th><th class="n">Cargos</th><th class="n">Abonos</th></tr></thead>
    <tbody>${lines}</tbody><tfoot><tr><td colspan="5">Total póliza</td><td class="n">${amount.format(
      entry.total_debit,
    )}</td><td class="n">${amount.format(entry.total_credit)}</td></tr></tfoot></table>
    ${
      documents
        ? `<h2>Documentos y facturas de la póliza</h2><table><thead><tr><th>Fecha</th><th>Folio</th><th>Factura</th><th>UUID</th><th>RFC</th><th>Razón social</th><th class="n">Total</th></tr></thead><tbody>${documents}</tbody></table>`
        : ''
    }</body></html>`;
}

/** false = el navegador bloqueó la ventana. */
export function printEntry(entry: LedgerEntryDetail, company: string, rfc: string): boolean {
  const popup = window.open('', '_blank', 'width=900,height=700');
  if (!popup) return false;
  popup.document.write(entryPrintHtml(entry, company, rfc));
  popup.document.close();
  popup.focus();
  popup.print();
  return true;
}
