import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';

/**
 * The rows of a spreadsheet as Excel shows them, to print them in a PDF (José 25/12). Only the cell values and
 * the common number formats: no colors, merges or charts. An xlsx is read with jszip and xmldom (no spreadsheet
 * library: the one we could use pulls an unzipper with a known flaw).
 */
export type SheetTable = { name: string; rows: string[][]; totalRows: number };
export type SheetLimits = { maxRows: number; maxColumns: number };

export const SHEET_LIMITS: SheetLimits = { maxRows: 3000, maxColumns: 40 };

const ANY_NS = '*';
const LETTERS = 26;
const CHAR_A = 65;
/** Excel's day 0 (it counts 1900 as a leap year, so day 60 is the gap). */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;
const MINUTES_PER_DAY = 1440;
const PERCENT = 100;
const SIGNIFICANT_DIGITS = 12;
const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]);
const BUILTIN_TIME_FORMATS = new Set([18, 19, 20, 21, 22, 45, 46, 47]);
const PERCENT_WHOLE = 9;
const PERCENT_TWO_DECIMALS = 10;
const BUILTIN_PERCENT_FORMATS = new Set([PERCENT_WHOLE, PERCENT_TWO_DECIMALS]);
const BUILTIN_TWO_DECIMALS = new Set([2, 4, 7, 8, 39, 40]);
const BUILTIN_THOUSANDS = new Set([3, 4, 37, 38, 39, 40]);

type NumberStyle = { date: boolean; time: boolean; percent: boolean; decimals: number | null; thousands: boolean };
const PLAIN: NumberStyle = { date: false, time: false, percent: false, decimals: null, thousands: false };

const children = (node: Element | Document | null | undefined, tag: string): Element[] => (node ? Array.from(node.getElementsByTagNameNS(ANY_NS, tag)) as Element[] : []);
const textOf = (node: Element): string => children(node, 't').map((one) => one.textContent ?? '').join('');
const parse = (xml: string): Document => new DOMParser().parseFromString(xml, 'text/xml') as unknown as Document;

/** `AB12` → 27. */
export function columnIndexOf(reference: string): number {
  const letters = /^[A-Z]+/i.exec(reference)?.[0]?.toUpperCase() ?? 'A';
  let index = 0;
  for (const letter of letters) index = index * LETTERS + (letter.charCodeAt(0) - CHAR_A + 1);
  return index - 1;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** An Excel serial as «dd/mm/aaaa», with «hh:mm» when the format has a time. */
export function excelSerialToText(serial: number, withTime: boolean): string {
  const at = new Date(EXCEL_EPOCH_MS + Math.round(serial * MINUTES_PER_DAY) * (MS_PER_DAY / MINUTES_PER_DAY));
  const day = `${pad(at.getUTCDate())}/${pad(at.getUTCMonth() + 1)}/${at.getUTCFullYear()}`;
  return withTime ? `${day} ${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}` : day;
}

/** What a custom format code says, read loosely: quoted text and `[colors]` are left out. */
function styleOfCode(code: string): NumberStyle {
  const bare = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  const percent = bare.includes('%');
  const date = /[yd]/i.test(bare);
  const time = /h/i.test(bare);
  const decimals = /0\.(0+)/.exec(bare)?.[1]?.length ?? (/[0#]/.test(bare) ? 0 : null);
  return { date, time, percent, decimals: date || time ? null : decimals, thousands: /#,##|0,0/.test(bare) };
}

function styleOfId(id: number, custom: Map<number, string>): NumberStyle {
  const code = custom.get(id);
  if (code) return styleOfCode(code);
  return {
    date: BUILTIN_DATE_FORMATS.has(id),
    time: BUILTIN_TIME_FORMATS.has(id),
    percent: BUILTIN_PERCENT_FORMATS.has(id),
    decimals: BUILTIN_TWO_DECIMALS.has(id) || id === PERCENT_TWO_DECIMALS ? 2 : id === PERCENT_WHOLE ? 0 : null,
    thousands: BUILTIN_THOUSANDS.has(id),
  };
}

/** The number style of each cell style index (`s="3"`). */
function numberStyles(stylesXml: string | null): NumberStyle[] {
  if (!stylesXml) return [];
  const doc = parse(stylesXml);
  const custom = new Map(children(doc, 'numFmt').map((one) => [Number(one.getAttribute('numFmtId')), one.getAttribute('formatCode') ?? ''] as const));
  const cellXfs = children(doc, 'cellXfs')[0];
  return children(cellXfs, 'xf').map((xf) => styleOfId(Number(xf.getAttribute('numFmtId') ?? 0), custom));
}

function formatNumber(value: number, style: NumberStyle): string {
  if (style.date || style.time) return excelSerialToText(value, style.time);
  const shown = style.percent ? value * PERCENT : value;
  const suffix = style.percent ? '%' : '';
  if (style.decimals === null) return `${Number(shown.toPrecision(SIGNIFICANT_DIGITS))}${suffix}`;
  return `${shown.toLocaleString('en-US', { minimumFractionDigits: style.decimals, maximumFractionDigits: style.decimals, useGrouping: style.thousands })}${suffix}`;
}

function cellText(cell: Element, shared: string[], styles: NumberStyle[]): string {
  const type = cell.getAttribute('t') ?? 'n';
  const raw = children(cell, 'v')[0]?.textContent ?? '';
  if (type === 's') return shared[Number(raw)] ?? '';
  if (type === 'inlineStr') return children(cell, 'is').map(textOf).join('');
  if (type === 'b') return raw === '1' ? 'VERDADERO' : 'FALSO';
  if (type === 'str' || type === 'e' || raw === '') return raw;
  const value = Number(raw);
  return Number.isFinite(value) ? formatNumber(value, styles[Number(cell.getAttribute('s') ?? 0)] ?? PLAIN) : raw;
}

function sheetTable(name: string, xml: string, shared: string[], styles: NumberStyle[], limits: SheetLimits): SheetTable {
  const rowNodes = children(parse(xml), 'row');
  const rows: string[][] = [];
  let width = 0;
  for (const row of rowNodes.slice(0, limits.maxRows)) {
    const cells: string[] = [];
    for (const cell of children(row, 'c')) {
      const column = cell.getAttribute('r') ? columnIndexOf(cell.getAttribute('r')!) : cells.length;
      if (column < limits.maxColumns) cells[column] = cellText(cell, shared, styles);
    }
    width = Math.max(width, cells.length);
    rows.push(cells);
  }
  return { name, rows: rows.map((cells) => Array.from({ length: width }, (_, index) => cells[index] ?? '')), totalRows: rowNodes.length };
}

const sheetPath = (target: string): string => (target.startsWith('/') ? target.slice(1) : `xl/${target}`);

/** The visible sheets of an xlsx, in the workbook's order. Throws when it is not one. */
export async function xlsxSheets(bytes: Buffer, limits: Partial<SheetLimits> = {}): Promise<SheetTable[]> {
  const caps = { ...SHEET_LIMITS, ...limits };
  const zip = await JSZip.loadAsync(bytes);
  const read = (path: string) => zip.file(path)?.async('string') ?? Promise.resolve(null);
  const [workbookXml, relsXml, sharedXml, stylesXml] = await Promise.all([read('xl/workbook.xml'), read('xl/_rels/workbook.xml.rels'), read('xl/sharedStrings.xml'), read('xl/styles.xml')]);
  if (!workbookXml || !relsXml) throw new Error('not an xlsx workbook');
  const targets = new Map(children(parse(relsXml), 'Relationship').map((one) => [one.getAttribute('Id') ?? '', one.getAttribute('Target') ?? ''] as const));
  const shared = sharedXml ? children(parse(sharedXml), 'si').map((item) => children(item, 'r').length ? children(item, 'r').map(textOf).join('') : textOf(item)) : [];
  const styles = numberStyles(stylesXml);
  const tables: SheetTable[] = [];
  for (const sheet of children(parse(workbookXml), 'sheet')) {
    if (sheet.getAttribute('state') === 'hidden' || sheet.getAttribute('state') === 'veryHidden') continue;
    const target = targets.get(sheet.getAttributeNS(sheet.lookupNamespaceURI('r') ?? '', 'id') ?? sheet.getAttribute('r:id') ?? '');
    const xml = target ? await read(sheetPath(target)) : null;
    if (xml) tables.push(sheetTable(sheet.getAttribute('name') ?? 'Hoja', xml, shared, styles, caps));
  }
  return tables;
}

const QUOTE = '"';

/** `,` or the `;` a Spanish Excel writes: whichever the first line uses more. */
function csvSeparatorOf(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  return (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
}

/** Where a quoted field ends, and its text with `""` read as one quote. */
function quotedField(text: string, start: number): { value: string; next: number } {
  let value = '';
  let index = start;
  while (index < text.length) {
    if (text[index] !== QUOTE) value += text[index++];
    else if (text[index + 1] === QUOTE) (value += QUOTE), (index += 2);
    else return { value, next: index + 1 };
  }
  return { value, next: index };
}

/** A CSV's rows (RFC 4180): quoted fields may hold separators, quotes and line breaks. */
export function csvRows(text: string): string[][] {
  const separator = csvSeparatorOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (char === QUOTE) {
      const quoted = quotedField(text, index + 1);
      field += quoted.value;
      index = quoted.next;
      continue;
    }
    if (char === separator) row.push(field), (field = '');
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field), rows.push(row), (row = []), (field = '');
    } else field += char;
    index += 1;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows;
}
