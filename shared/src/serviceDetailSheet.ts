import { moneyOf } from './serviceBilling.js';
import { mimeOf, type ViewableFile } from './fileViewer.js';
import { driverContactOf, type DriverContact } from './driverContact.js';
import { amount, dayAndTimeOf, dayOf, dispatchRow, isDraftStatus, longDayOf, type DetailRow, type DetailStatus, type DetailTabKey, type QuoteItem, type ServiceDetail, type ServiceDispatch, type ServiceOrder, type ServiceQuote, type ServiceReport } from './serviceDetail.js';
/**
 * One order, dispatch, report or quote opened inside Lilachat (José 30/10:
 * sending him to Portal for an order's detail was not useful). Built from
 * what the detail already brought; Portal stays as a secondary link. PURE:
 * app and web.
 */
export type SheetFact = { label: string; value: string };
export type SheetItem = { name: string; line: string; total?: string };
export type SheetFile = { url: string; label: string };
/** `pdfOnDemand`: a report with no PDF stored, asked to Portal when tapped (agentes 30/10, `client.report.requested`). */
/** A photo or video shown as a thumbnail that opens the viewer (a dispatch's, José 30/10 night). */
export type SheetMedia = { url: string; thumbUrl?: string; mime: string; name: string; /** The dispatch's departure, so the viewer does not date the photo «Hoy». */ when?: string };
/** A block of facts with its own title, like a dispatch's «Cubicaje»; `folded` opens behind a button that shows `summary` (José 31/10). */
export type SheetGroup = { title: string; facts: SheetFact[]; summary?: string; folded?: boolean };
/** `file`: a paper of the unit (José 23/12); a generic file of the sheet. */
export type PaperKind = 'vale' | 'guia' | 'cubicaje' | 'file';
/** What the row's chip says the paper is. */
export type PaperChip = 'PDF' | 'Foto' | 'Video' | 'Web' | 'Archivo';
/**
 * A row of «Documentos» (José 23/12, One UI): its title, a line, a chip and the file it opens; `viewer` is Obrix's own
 * viewer (a PDF, a photo), `browser` a page (the signed cubicage certificate). Without `file`, Portal does not have it
 * yet and the row only says so.
 */
export type SheetPaper = { kind: PaperKind; title: string; line?: string; chip?: PaperChip; file?: ViewableFile; opens?: 'viewer' | 'browser' };
/**
 * A dispatch's sheet (prototype Planta, José 23/12): `kicker` «UNIDAD 4 · PLANTA», `timeline` «Salió 02:06 · Llegó
 * 04:01» in Lima, `papers` its voucher, guide and certificate, present or not, and `cubicage` the figures «Ver cubicaje»
 * unfolds.
 */
export type DetailSheet = { title: string; kicker?: string; /** A dispatch's driver, to call or write (José 26/12, pm-02/pm-03): after the times, before the papers. */ driver?: DriverContact; timeline?: { left?: string; arrived?: string }; cubicage?: SheetFact[]; status: DetailStatus; facts: SheetFact[]; related: DetailRow[]; items: SheetItem[]; files: SheetFile[]; papers: SheetPaper[]; media: SheetMedia[]; groups: SheetGroup[]; url?: string; note?: string; pdfOnDemand?: string; /** A draft: Portal's preview, since its final PDF does not exist yet (José 25/11). */ pdfPreview?: boolean };


/** The facts that came, in reading order; a missing one is not a «—». */
const facts = (pairs: [string, string | undefined][]): SheetFact[] => pairs.flatMap(([label, value]) => (value ? [{ label, value }] : []));
const base = (title: string, status: DetailStatus, url?: string) => ({ title, status, related: [], items: [], files: [], papers: [], media: [], groups: [], ...(url ? { url } : {}) });

const money = (value?: number) => (value === undefined ? undefined : moneyOf(value));
const conditionOf = (order: ServiceOrder) => (order.isCredit === undefined ? undefined : order.isCredit ? `Crédito${order.dueAt ? ` · vence el ${longDayOf(order.dueAt)}` : ''}` : 'Contado');

/** Collected is the sum of its payments (there is no per-order «collected»); pending, the total minus that. */
function orderMoney(order: ServiceOrder): [string, string | undefined][] {
  const collected = order.payments?.reduce((sum, payment) => sum + payment.amount, 0);
  const pending = order.total !== undefined && collected !== undefined ? Math.max(0, order.total - collected) : undefined;
  return [['Precio unitario', money(order.unitPrice)], ['Total', money(order.total)], ['Condición', conditionOf(order)], ['Cobrado', money(collected)], ['Por cobrar', money(pending)]];
}

/** José 30/10 night: invoices are money, so they live in «Cobranza»; 01/11: a whole-order guide, in its order's sheet. */
export type InvoiceRow = { id: string; label: string; line: string; url?: string };
export const invoicesOf = (detail: ServiceDetail): InvoiceRow[] =>
  detail.orders.flatMap((order) => (order.invoice || order.invoiceUrl ? [{ id: order.id, label: order.invoice ? `Factura ${order.invoice}` : 'Factura', line: [order.product, order.date && dayOf(order.date)].filter(Boolean).join(' · '), ...(order.invoiceUrl ? { url: order.invoiceUrl } : {}) }] : []));
/** An order with its dispatches inside (José 01/11: a service has several orders, so no «Despachos» tab); each one opens its own sheet. */
function orderSheet(order: ServiceOrder, detail: ServiceDetail): DetailSheet {
  const dispatches = detail.dispatches.filter((one) => one.orderId === order.id);
  const head: [string, string | undefined][] = [['Obra', order.site], ['Cantidad', amount(order.quantity, order.unit)], ['Fecha', order.date && dayOf(order.date)], ['Despachos', String(dispatches.length)]];
  const guides: SheetFile[] = (order.guides ?? []).map((guide) => ({ url: guide.url, label: guide.name }));
  return { ...base(order.product ?? 'Pedido', order.status, order.url), facts: facts([...head, ...orderMoney(order)]), related: dispatches.map(dispatchRow), files: guides };
}

/** What the detail opens with: the sheet of the order a chat's card asked for, when the detail brings it. */
export const openingSheets = (detail: ServiceDetail, orderId?: string): { tab: 'orders'; id: string }[] =>
  orderId && detail.orders.some((order) => order.id === orderId) ? [{ tab: 'orders', id: orderId }] : [];

/** Each photo or video with a name the viewer can show: its own, or «AZJ 910 · foto 2». */
export const dispatchMediaOf = (dispatch: ServiceDispatch): SheetMedia[] =>
  (dispatch.pictures ?? []).map((picture, index) => ({ url: picture.url, ...(picture.thumbUrl ? { thumbUrl: picture.thumbUrl } : {}), mime: picture.mime, name: picture.name ?? `${dispatch.plate ?? 'Despacho'} · ${picture.mime.startsWith('video/') ? 'video' : 'foto'} ${index + 1}`, ...(dispatch.at ? { when: dispatch.at } : {}) }));

const CHIPS: [prefix: string, chip: PaperChip][] = [['application/pdf', 'PDF'], ['image/', 'Foto'], ['video/', 'Video']];
/** The chip of a file the viewer opens, by its mime or its link. */
export const paperChipOf = (file: ViewableFile): PaperChip => CHIPS.find(([prefix]) => mimeOf(file).startsWith(prefix))?.[1] ?? 'Archivo';
/** What a paper Portal does not have yet says; its row wears «Falta» and opens nothing (prototype Planta). */
export const PAPER_MISSING = 'Aún no está';
const PAPER_TITLES = { vale: 'Vale de despacho', guia: 'Guía de remisión', cubicaje: 'Certificado de cubicaje' } as const;
const joinedLine = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

let limaClock: Intl.DateTimeFormat | undefined;
/** «08:20» in Lima, 24 h: the dispatch rows and the sheet's «Salió · Llegó» line. */
export const limaHourOf = (iso: string): string => (limaClock ??= new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })).format(new Date(iso));

/** A paper the viewer opens, named «Vale de despacho · CVB-567» and dated by the departure. */
function viewerPaper(kind: 'vale' | 'guia', dispatch: ServiceDispatch, url: string, line: string | undefined, mime?: string): SheetPaper {
  const file: ViewableFile = { url, name: `${PAPER_TITLES[kind]} · ${dispatch.plate ?? 'Despacho'}`, ...(mime ? { mime } : {}), ...(dispatch.at ? { when: dispatch.at } : {}) };
  return { kind, title: PAPER_TITLES[kind], ...(line ? { line } : {}), chip: paperChipOf(file), opens: 'viewer', file };
}
const missingPaper = (kind: 'vale' | 'guia' | 'cubicaje'): SheetPaper => ({ kind, title: PAPER_TITLES[kind], line: PAPER_MISSING });

/**
 * José 23/12 («cuando toco un despacho no veo el vale, la guía, el PDF de cubicaje»; prototype Planta): the unit's
 * three papers, in the order Portal hands them (`unitDocuments`). One that is not there yet keeps its row and says so.
 */
function dispatchPapers(dispatch: ServiceDispatch): SheetPaper[] {
  const vale = dispatch.valeUrl ? viewerPaper('vale', dispatch, dispatch.valeUrl, dispatch.at && dayAndTimeOf(dispatch.at), 'application/pdf') : missingPaper('vale');
  const guide = dispatch.guideUrl ? viewerPaper('guia', dispatch, dispatch.guideUrl, dispatch.guideNumber && `N.° ${dispatch.guideNumber}`, dispatch.guideMime) : missingPaper('guia');
  const measured = joinedLine([amount(dispatch.cubicage?.m3, 'm³'), dispatch.cubicage?.shape]);
  // The certificate is Portal's signed page, not a file: it opens the way the app opens a link.
  const certificate: SheetPaper = dispatch.certificateUrl
    ? { kind: 'cubicaje', title: PAPER_TITLES.cubicaje, ...(measured ? { line: measured } : {}), chip: 'Web', opens: 'browser', file: { url: dispatch.certificateUrl, name: `${PAPER_TITLES.cubicaje} · ${dispatch.plate ?? 'Despacho'}` } }
    : missingPaper('cubicaje');
  return [vale, guide, certificate];
}

/** Which of its papers a dispatch has, for the three dots of its row (prototype Planta). */
export type PaperPresence = { vale: boolean; guia: boolean; cubicaje: boolean };
export const paperPresenceOf = (dispatch: ServiceDispatch): PaperPresence => ({ vale: Boolean(dispatch.valeUrl), guia: Boolean(dispatch.guideUrl), cubicaje: Boolean(dispatch.certificateUrl) });
/** «2 de 3»: the papers the sheet holds. */
export const papersHeldOf = (sheet: Pick<DetailSheet, 'papers'>): number => sheet.papers.filter((paper) => paper.file).length;

/** «Ver cubicaje» under the certificate: the volume, the hopper and each measure, as tiles. */
const cubicageTilesOf = (dispatch: ServiceDispatch): SheetFact[] => (dispatch.cubicage ? [...facts([['Volumen', amount(dispatch.cubicage.m3, 'm³')], ['Tolva', dispatch.cubicage.shape]]), ...dispatch.cubicage.dimensions] : []);

/** By departure, earliest first; a dispatch without an hour goes last (José 20/11: «ordenado»). */
export const byDeparture = (left: Pick<ServiceDispatch, 'at'>, right: Pick<ServiceDispatch, 'at'>): number => (left.at ? Date.parse(left.at) : Infinity) - (right.at ? Date.parse(right.at) : Infinity) || 0;

/** «UNIDAD 4 · PLANTA»: the unit's place among its order's dispatches by departure, as Portal numbers them. */
function unitKickerOf(dispatch: ServiceDispatch, detail: ServiceDetail): string {
  const siblings = dispatch.orderId ? detail.dispatches.filter((one) => one.orderId === dispatch.orderId).sort(byDeparture) : [];
  const unit = siblings.findIndex((one) => one.id === dispatch.id) + 1;
  return unit ? `UNIDAD ${unit} · PLANTA` : 'PLANTA';
}

function dispatchSheet(dispatch: ServiceDispatch, detail: ServiceDetail): DetailSheet {
  const order = detail.orders.find((one) => one.id === dispatch.orderId);
  const sheetFacts = facts([['Cantidad', amount(dispatch.quantity, dispatch.unit)], ['Pedido', order?.product]]);
  const driver = driverContactOf(dispatch);
  const timeline = dispatch.at || dispatch.arrivedAt ? { ...(dispatch.at ? { left: limaHourOf(dispatch.at) } : {}), ...(dispatch.arrivedAt ? { arrived: limaHourOf(dispatch.arrivedAt) } : {}) } : undefined;
  const cubicage = cubicageTilesOf(dispatch);
  return { ...base(dispatch.plate ?? 'Despacho', dispatch.status, dispatch.url), kicker: unitKickerOf(dispatch, detail), ...(timeline ? { timeline } : {}), ...(driver ? { driver } : {}), facts: sheetFacts, papers: dispatchPapers(dispatch), ...(cubicage.length ? { cubicage } : {}), media: dispatchMediaOf(dispatch) };
}

function reportSheet(report: ServiceReport): DetailSheet {
  const sheet = { ...base(report.title, report.status, report.url), facts: facts([['Tipo', report.typeLabel], ['Fecha', report.date && dayOf(report.date)]]) };
  return report.pdfUrl ? { ...sheet, files: [{ url: report.pdfUrl, label: 'PDF' }] } : { ...sheet, pdfOnDemand: report.id, ...(isDraftStatus(report.status) ? { pdfPreview: true } : {}) };
}

const itemLine = (item: QuoteItem) => [amount(item.quantity, item.unit), item.unitPrice === undefined ? undefined : `${moneyOf(item.unitPrice)} c/u`].filter(Boolean).join(' · ');
const sheetItem = (item: QuoteItem): SheetItem => ({ name: item.name, line: itemLine(item), ...(item.total === undefined ? {} : { total: moneyOf(item.total) }) });

/** Also opened from the client's account (all its quotes, design f-08). */
export function quoteSheet(quote: ServiceQuote): DetailSheet {
  const sheet = { ...base(quote.code ? `Cotización ${quote.code}` : 'Cotización', quote.status, quote.url), facts: facts([['Total', quote.total === undefined ? undefined : moneyOf(quote.total)], ['Fecha', quote.date && longDayOf(quote.date)]]), items: (quote.items ?? []).map(sheetItem) };
  // José 30/10 night: «en cotizaciones me gustaría poder ver el PDF».
  return quote.pdfUrl ? { ...sheet, files: [{ url: quote.pdfUrl, label: 'PDF' }] } : sheet;
}

/** The sheet of one row of a tab; `null` when it is not there (or for «Cobranza», which has its own view). */
export function detailSheet(detail: ServiceDetail, tab: DetailTabKey, id: string): DetailSheet | null {
  if (tab === 'orders') return ((order) => (order ? orderSheet(order, detail) : null))(detail.orders.find((one) => one.id === id));
  if (tab === 'dispatches') return ((dispatch) => (dispatch ? dispatchSheet(dispatch, detail) : null))(detail.dispatches.find((one) => one.id === id));
  if (tab === 'reports') return ((report) => (report ? reportSheet(report) : null))(detail.reports.find((one) => one.id === id));
  return null;
}

/** A file of an order, a report or a quote as a row of «Documentos»: its label is its title («PDF» says what it is). */
const filePaper = (sheet: DetailSheet, file: SheetFile): SheetPaper => {
  const viewable: ViewableFile = { url: file.url, name: `${sheet.title} · ${file.label}` };
  return { kind: 'file', title: file.label === 'PDF' ? 'Documento PDF' : file.label, chip: paperChipOf(viewable), opens: 'viewer', file: viewable };
};

/** Every row of the sheet's «Documentos», the unit's papers first. */
export const sheetDocumentsOf = (sheet: DetailSheet): SheetPaper[] => [...sheet.papers, ...sheet.files.map((file) => filePaper(sheet, file))];

/**
 * Two columns only when both have something (José 23/12: tablet and desktop): the papers, facts and groups at the left;
 * the photos, a quote's items and an order's dispatches at the right.
 */
export function sheetColumnsOf(sheet: DetailSheet): 1 | 2 {
  const main = sheet.papers.length + sheet.files.length + sheet.facts.length + sheet.groups.length;
  const side = sheet.media.length + sheet.items.length + sheet.related.length;
  return main && side ? 2 : 1;
}

/** The phone's bottom sheet stops being one from this width (a tablet, a turned phone). */
const DIALOG_FROM = 600;
/** Two columns of a dialog need this much room. */
const TWO_COLUMNS_FROM = 720;
const ONE_COLUMN_WIDTH = 560;
const TWO_COLUMNS_WIDTH = 880;
export type RecordSheetLayout = { frame: 'sheet' | 'dialog'; columns: 1 | 2; maxWidth: number };

/**
 * Where the record opens in the APK: a bottom sheet on an upright phone, a centered dialog elsewhere. `pane` is the
 * width the dialog is drawn in: a turned phone or a tablet puts the chat in a pane beside the list (E2E 24/12: two
 * columns in a 500 dp pane cut every paper's name). Pure.
 */
export function recordSheetLayout(window: { width: number; height: number }, columns: 1 | 2, pane = window.width): RecordSheetLayout {
  const frame = window.width >= DIALOG_FROM || window.width > window.height ? 'dialog' : 'sheet';
  const two = frame === 'dialog' && columns === 2 && Math.min(window.width, pane) >= TWO_COLUMNS_FROM;
  return { frame, columns: two ? 2 : 1, maxWidth: two ? TWO_COLUMNS_WIDTH : ONE_COLUMN_WIDTH };
}

/**
 * The prototype's motion (José 23/12, prototype Planta), the same in the APK and the web: the sheet comes in over .42 s
 * and each block, and each dispatch row, rises over .45 s after the one before; all on cubic-bezier(.2, .8, .2, 1).
 * Only the first rows rise: a long list is simply there.
 */
export const RECORD_MOTION = { sheetMs: 420, riseMs: 450, risePx: 10, curve: [0.2, 0.8, 0.2, 1] as const, rowStaggerMax: 15 };
/** When the block `index` of the sheet starts rising. */
export const recordBlockDelay = (index: number): number => 120 + index * 45;
/** When the dispatch row `index` starts rising; `null` past the first ones. */
export const recordRowDelay = (index: number): number | null => (index < RECORD_MOTION.rowStaggerMax ? 60 + index * 35 : null);
