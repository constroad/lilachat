import mammoth from 'mammoth';
import type { SheetTable } from './sheetRows.js';

/**
 * The HTML a document is printed from (José 25/12). Chrome prints it with scripts off, and the page's own policy
 * lets nothing load from outside: a document's link or image can never make the server fetch an address.
 */
const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => ENTITIES[char]!);

/** A Word document's body: headings, paragraphs, lists, tables and its own images (inlined by mammoth). */
export async function docxBodyHtml(bytes: Buffer): Promise<string> {
  const converted = await mammoth.convertToHtml({ buffer: bytes });
  return converted.value;
}

const cellsOf = (row: string[], tag: 'th' | 'td') => row.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join('');

/** Each sheet as a table under its name; the first row is its header. A cut sheet says how much it shows. */
export function sheetsHtml(sheets: readonly SheetTable[]): string {
  const withRows = sheets.filter((sheet) => sheet.rows.length > 0);
  if (withRows.length === 0) return '<p class="note">La hoja está vacía.</p>';
  return withRows
    .map((sheet) => {
      const [header = [], ...rest] = sheet.rows;
      const cut = sheet.totalRows > sheet.rows.length ? `<p class="note">Se muestran las primeras ${sheet.rows.length} filas de ${sheet.totalRows}.</p>` : '';
      const body = rest.map((row) => `<tr>${cellsOf(row, 'td')}</tr>`).join('');
      return `<section class="sheet"><h2>${escapeHtml(sheet.name)}</h2>${cut}<table><thead><tr>${cellsOf(header, 'th')}</tr></thead><tbody>${body}</tbody></table></section>`;
    })
    .join('');
}

const STYLE = `
  body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; font-size: 11pt; line-height: 1.45; color: #1a1a1a; margin: 0; }
  img { max-width: 100%; height: auto; }
  table { border-collapse: collapse; width: 100%; margin: 6pt 0; }
  th, td { border: 0.5pt solid #b5b5b5; padding: 3pt 5pt; vertical-align: top; text-align: left; }
  th { background: #f1f1f1; font-weight: 600; }
  td p, th p { margin: 0; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  .sheet td, .sheet th { font-size: 8.5pt; white-space: pre-wrap; }
  .sheet + .sheet { break-before: page; }
  h2 { font-size: 13pt; margin: 0 0 6pt; }
  .note { color: #666; font-size: 9pt; }
`;

/** A whole page to print: A4, upright for text and sideways for a sheet. */
export function printableHtml(params: { title: string; body: string; landscape: boolean }): string {
  const page = `@page { size: A4${params.landscape ? ' landscape' : ''}; margin: 14mm; }`;
  return [
    '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">`,
    `<title>${escapeHtml(params.title)}</title><style>${page}${STYLE}</style></head>`,
    `<body>${params.body}</body></html>`,
  ].join('');
}
