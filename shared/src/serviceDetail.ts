import { limaDayKey } from './birthdays.js';
import type { UnitDischarge } from './workMapDischarges.js';
import { dischargesOf } from './workMapProgress.js';
import { mapPhotosOf, type MapPhoto } from './workMapPhotos.js';
import { photoMarksOf, type PhotoMark } from './photoPhase.js';
import { billingOf, type BillingExpense, type ServiceBilling } from './serviceBilling.js';
/**
 * The detail of a client's service (José, 30/10: there was no way to see a
 * service's reports, orders and dispatches): agentes answers
 * `client.service.requested` with what Portal keeps for it, in the same
 * request, and nothing is stored. Labels and tones are Portal's, so there is
 * no second table to keep in sync. PURE: server, app and web.
 */
export const DETAIL_TONES = ['ok', 'info', 'warn', 'error', 'neutral'] as const;
export type DetailTone = (typeof DETAIL_TONES)[number];
export type DetailStatus = { label: string; tone: DetailTone };
export type OrderGuide = { name: string; url: string };
export type OrderPayment = { date: string; amount: number };
/** Amounts, credit and payments only come under the collection rule (Portal 611e61d7). */
export type ServiceOrder = {
  id: string;
  date?: string;
  product?: string;
  quantity?: number;
  unit?: string;
  status: DetailStatus;
  url?: string;
  site?: string;
  invoice?: string;
  invoiceUrl?: string;
  guides?: OrderGuide[];
  unitPrice?: number;
  total?: number;
  isCredit?: boolean;
  dueAt?: string;
  payments?: OrderPayment[];
};
/** A dispatch's photo or video (Portal's DISPATCH_PICTURES, José 30/10 night). */
export type DispatchPicture = { url: string; thumbUrl?: string; mime: string; name?: string };
/** The truck's cubicaje as the client reads it: «Volquete cubica X m³», its shape and measures. */
export type DispatchCubicage = { m3?: number; shape?: string; dimensions: { label: string; value: string }[] };
/** A remission guide is a PDF or a photo of the paper (Portal `guiaMimeOf`, 23/12). */
export type GuideMime = 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
/**
 * `valeUrl`, `guideMime` and `certificateUrl`: the unit's papers (José 23/12: tapping a dispatch did not show its voucher,
 * guide or cubicage certificate). The certificate is Portal's signed page, not a file.
 */
export type ServiceDispatch = { id: string; orderId?: string; at?: string; plate?: string; driver?: string; /** To call or write the driver (agentes 2a0f724, José 26/12; never in a group). */ driverPhone?: string; driverLicense?: string; quantity?: number; unit?: string; status: DetailStatus; guideUrl?: string; guideMime?: GuideMime; guideNumber?: string; valeUrl?: string; certificateUrl?: string; /** When it reached the work (Portal `arrival.at`). */ arrivedAt?: string; url?: string; pictures?: DispatchPicture[]; cubicage?: DispatchCubicage };
export type ServiceReport = { id: string; title: string; typeLabel?: string; date?: string; status: DetailStatus; pdfUrl?: string; url?: string; /** Portal edits it in its canvas: on a wide window it opens framed (`portalEmbed`). */ editor?: 'v2'; /** Who created it (José 12/11). */ createdBy?: string };
export type QuoteItem = { name: string; quantity?: number; unit?: string; unitPrice?: number; total?: number };
export type ServiceQuote = { id: string; code?: string; date?: string; total?: number; status: DetailStatus; url?: string; items?: QuoteItem[]; pdfUrl?: string };
export type DetailTotals = { orders: number; dispatches: number; reports: number; quotes?: number };
export type ServiceDetail = {
  /** `hasMap`: Portal has the job's stretches drawn (José 06/11), so the service gets its «Mapa». */
  service: { id: string; name: string; stageLabel?: string; progress?: number; url?: string; hasMap?: true; /** «Incluir en el informe» as Portal has it (c7088e7d). */ mapInReport?: ServiceMapInReport; /** Where the work is, from the client's link (Portal da5382a5): the map opens there before any street. */ location?: { lat: number; lng: number } };
  orders: ServiceOrder[];
  dispatches: ServiceDispatch[];
  reports: ServiceReport[];
  /** Portal leaves them out where amounts are not shown (a group, like the client channel): no tab then. */
  quotes?: ServiceQuote[];
  /** Same rule as quotes: only in the private view (design f-05). */
  billing?: ServiceBilling;
  /** The units with placed photos (Portal 07/11): the map suggests the stretch they worked (design o-07). */
  discharges?: UnitDischarge[];
  /** Every field photo with its place (José 08/11): the map's «Fotos» layer. */
  mapPhotos?: MapPhoto[];
  /** Photos marked «antes» or «después» by hand (Portal 08/11). */
  photoMarks?: PhotoMark[];
  totals: DetailTotals;
};
export type DetailTabKey = 'orders' | 'dispatches' | 'reports';
/** A tab of an open service: Portal's lists and, for whoever may see them, its map and its Drive (José 06/11). */
export type ServiceTabKey = DetailTabKey | 'map' | 'drive';

const LIST_MAX = 100;
const TIME_ZONE = 'America/Lima';
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null);
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
const https = (value: unknown) => (typeof value === 'string' && value.startsWith('https://') ? value : undefined);
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined);
const dateOnly = (value: unknown) => (typeof value === 'string' && DATE_ONLY.test(value) ? value : undefined);
const instant = (value: unknown) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : undefined);
/** Drops the keys whose value did not validate, so the wire shape stays tight. */
const defined = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, one]) => one !== undefined)) as T;

/** A report Portal still has as a draft: no final PDF yet, only its preview. */
export const isDraftStatus = (status: DetailStatus): boolean => status.label.trim().toLowerCase() === 'borrador';
export const statusOf = (raw: Raw): DetailStatus => ({ label: text(raw.status_label) ?? '—', tone: DETAIL_TONES.includes(raw.tone as DetailTone) ? (raw.tone as DetailTone) : 'neutral' });

const guideOf = (one: unknown): OrderGuide[] => {
  const raw = record(one);
  const url = https(raw?.url);
  return url ? [{ name: text(raw?.name) ?? 'Guía', url }] : [];
};
const orderPaymentOf = (one: unknown): OrderPayment[] => {
  const raw = record(one);
  const date = dateOnly(raw?.date);
  const paid = count(raw?.amount);
  return date && paid ? [{ date, amount: paid }] : [];
};
const listMap = <T>(value: unknown, parse: (one: unknown) => T[]) => (Array.isArray(value) ? value.flatMap(parse).slice(0, LIST_MAX) : undefined);
const orderOf = (raw: Raw): ServiceOrder =>
  defined({
    id: text(raw.id)!,
    date: dateOnly(raw.date),
    product: text(raw.product),
    quantity: count(raw.quantity),
    unit: text(raw.unit),
    status: statusOf(raw),
    url: https(raw.url),
    site: text(raw.site),
    invoice: text(raw.invoice),
    invoiceUrl: https(raw.invoice_url),
    guides: listMap(raw.guides, guideOf),
    unitPrice: count(raw.unit_price),
    total: count(raw.total),
    isCredit: typeof raw.is_credit === 'boolean' ? raw.is_credit : undefined,
    dueAt: dateOnly(raw.due_at),
    payments: listMap(raw.payments, orderPaymentOf),
  });
const PICTURES_MAX = 20;
const pictureOf = (one: unknown): DispatchPicture[] => {
  const raw = record(one);
  const url = https(raw?.url);
  return raw && url ? [defined({ url, thumbUrl: https(raw.thumb_url), mime: text(raw.mime) ?? 'application/octet-stream', name: text(raw.name) })] : [];
};
const dimensionOf = (one: unknown) => {
  const raw = record(one);
  const label = text(raw?.label);
  const value = text(raw?.value);
  return label && value ? [{ label, value }] : [];
};
/** `null` when nothing in it says anything. */
function cubicageOf(value: unknown): DispatchCubicage | undefined {
  const raw = record(value);
  if (!raw) return undefined;
  const cubicage = { ...defined({ m3: count(raw.m3) || undefined, shape: text(raw.shape) }), dimensions: Array.isArray(raw.dimensions) ? raw.dimensions.flatMap(dimensionOf) : [] };
  return cubicage.m3 !== undefined || cubicage.shape || cubicage.dimensions.length ? cubicage : undefined;
}
const GUIDE_MIMES: readonly GuideMime[] = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const guideMimeOf = (value: unknown): GuideMime | undefined => (GUIDE_MIMES.includes(value as GuideMime) ? (value as GuideMime) : undefined);
const dispatchOf = (raw: Raw): ServiceDispatch =>
  defined({
    id: text(raw.id)!,
    orderId: text(raw.order_id),
    at: instant(raw.at),
    arrivedAt: instant(raw.arrived_at),
    plate: text(raw.plate),
    driver: text(raw.driver),
    driverPhone: text(raw.driver_phone),
    driverLicense: text(raw.driver_license),
    quantity: count(raw.quantity),
    unit: text(raw.unit),
    status: statusOf(raw),
    guideUrl: https(raw.guide_url),
    guideMime: guideMimeOf(raw.guide_mime),
    guideNumber: text(raw.guide_number),
    valeUrl: https(raw.vale_url),
    certificateUrl: https(raw.certificate_url),
    url: https(raw.url),
    pictures: Array.isArray(raw.pictures) ? raw.pictures.flatMap(pictureOf).slice(0, PICTURES_MAX) : undefined,
    cubicage: cubicageOf(raw.cubicage),
  });
/** A person's name as Portal sends it; blank or overlong reads as none. */
const NAME_MAX = 80;
/** Agentes cuts an overlong name to 80 with «…» (cc0c560); Lilachat does the same, so a long name is shortened, never lost. */
const nameOf = (value: unknown): string | undefined => { const name = text(value); return name && name.length > NAME_MAX ? `${name.slice(0, NAME_MAX - 1)}…` : name ?? undefined; };
const reportOf = (raw: Raw): ServiceReport => defined({ id: text(raw.id)!, title: text(raw.title) ?? 'Informe', typeLabel: text(raw.type_label), date: dateOnly(raw.date), status: statusOf(raw), pdfUrl: https(raw.pdf_url), url: https(raw.url), editor: raw.editor === 'v2' ? ('v2' as const) : undefined, createdBy: nameOf(raw.created_by ?? raw.createdBy) });
const quoteItemOf = (one: unknown): QuoteItem[] => {
  const raw = record(one);
  const name = text(raw?.name);
  return raw && name ? [defined({ name, quantity: count(raw.quantity), unit: text(raw.unit), unitPrice: count(raw.unit_price), total: count(raw.total) })] : [];
};
/** Its line items only when agentes sends them (private view, `quotes:view`). */
const quoteItemsOf = (value: unknown) => (Array.isArray(value) ? value.flatMap(quoteItemOf).slice(0, LIST_MAX) : undefined);
export const quoteOf = (raw: Raw): ServiceQuote => defined({ id: text(raw.id)!, code: text(raw.code), date: dateOnly(raw.date), total: count(raw.total), status: statusOf(raw), url: https(raw.url), items: quoteItemsOf(raw.items), pdfUrl: https(raw.pdf_url) });

function listOf<T>(value: unknown, parse: (raw: Raw) => T): T[] | null {
  if (!Array.isArray(value)) return null;
  return value.flatMap((one) => {
    const raw = record(one);
    return raw && text(raw.id) ? [parse(raw)] : [];
  }).slice(0, LIST_MAX);
}

export type ServiceMapInReport = { included: boolean; stageId?: string; until?: string };

/** `mapa_en_informe`, only with a map; a day that is not one is left out. */
function mapInReportOfService(raw: unknown): ServiceMapInReport | undefined {
  const input = record(raw);
  if (!input || typeof input.incluido !== 'boolean') return undefined;
  const until = text(input.hasta);
  return defined({ included: input.incluido, stageId: text(input.etapaId), until: until && /^\d{4}-\d{2}-\d{2}$/.test(until) ? until : undefined });
}

/** `ubicacion` with a point on Earth; the bare link (not resolved) is no place to open. */
function locationOf(raw: unknown): { lat: number; lng: number } | undefined {
  const { lat, lng } = record(raw) ?? {};
  return typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
}

function serviceHeadOf(service: Raw): ServiceDetail['service'] {
  const hasMap = service.has_map === true;
  return defined({ location: locationOf(service.ubicacion), id: text(service.id)!, name: text(service.name) ?? 'Servicio', stageLabel: text(service.stage_label), progress: count(service.progress), url: https(service.url), hasMap: hasMap ? (true as const) : undefined, mapInReport: hasMap ? mapInReportOfService(service.mapa_en_informe) : undefined });
}

/** Portal's real counts; the length of what came when it sends none. */
function totalsOf(raw: unknown, lists: Pick<ServiceDetail, 'orders' | 'dispatches' | 'reports' | 'quotes'>): DetailTotals {
  const totals = record(raw) ?? {};
  const { orders, dispatches, reports, quotes } = lists;
  return defined({
    orders: count(totals.orders) ?? orders.length,
    dispatches: count(totals.dispatches) ?? dispatches.length,
    reports: count(totals.reports) ?? reports.length,
    quotes: quotes ? (count(totals.quotes) ?? quotes.length) : undefined,
  });
}

/** agentes' 200 body, validated (https links only, a known tone or neutral, 100 per list). `null` if it is not that shape. */
export function serviceDetailOf(body: unknown): ServiceDetail | null {
  const input = record(body);
  const service = record(input?.service);
  const orders = listOf(input?.orders, orderOf);
  const dispatches = listOf(input?.dispatches, dispatchOf);
  const reports = listOf(input?.reports, reportOf);
  if (!input || !service || !text(service.id) || !orders || !dispatches || !reports) return null;
  const quotes = input.quotes === undefined ? undefined : (listOf(input.quotes, quoteOf) ?? undefined);
  const billing = billingOf(input.billing);
  const discharges = dischargesOf(input.discharges);
  const mapPhotos = mapPhotosOf(input.mapPhotos);
  const photoMarks = photoMarksOf(input.photoMarks);
  return {
    service: serviceHeadOf(service),
    orders,
    dispatches,
    reports,
    ...(quotes ? { quotes } : {}),
    ...(billing ? { billing } : {}),
    ...(discharges.length ? { discharges } : {}),
    ...(mapPhotos.length ? { mapPhotos } : {}),
    ...(photoMarks.length ? { photoMarks } : {}),
    totals: totalsOf(input.totals, { orders, dispatches, reports, quotes }),
  };
}

/** «12 oct» from «2026-10-12», read as a calendar day: no time zone can move it to the 11th. */
export function dayOf(date: string): string {
  const [, , month, day] = DATE_ONLY.exec(date) ?? [];
  return month && day ? `${Number(day)} ${MONTHS[Number(month) - 1]}` : date;
}

let clock: Intl.DateTimeFormat | null = null;
let limaDay: Intl.DateTimeFormat | null = null;

/** «2026-10-12» for an instant, as the day it was in Lima; the formatter is built once (Hermes, OOM 30/10). */
const limaDateOf = (iso: string): string => (limaDay ??= new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })).format(new Date(iso));
/** «12 oct» for an instant, as the day it was in Lima. */
export const instantDayOf = (iso: string): string => dayOf(limaDateOf(iso));

/** «12 oct, 9:05 a. m.» in Lima. */
export function dayAndTimeOf(iso: string): string {
  const time = (clock ??= new Intl.DateTimeFormat('es-PE', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit', hourCycle: 'h12' })).format(new Date(iso));
  // ICU puts narrow no-break spaces in «a. m.»; plain spaces read the same everywhere.
  return `${instantDayOf(iso)}, ${time.replace(/[\u00a0\u202f]/g, ' ')}`;
}

const AMOUNT_DECIMALS = 2;
/** «25.5 m³»: at most two decimals, since Portal sends computed volumes raw (24.114116940799995). */
export const amount = (quantity?: number, unit?: string) => (quantity === undefined ? undefined : `${Number(quantity.toFixed(AMOUNT_DECIMALS))}${unit ? ` ${unit}` : ''}`);
const joined = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

/** One row of the detail, whatever the tab: what the person reads and what opens. */
export type DetailRow = { id: string; title: string; line: string; status: DetailStatus; url?: string; file?: { url: string; label: string } };

const fileOf = (url: string | undefined, label: string) => (url ? { file: { url, label } } : {});
const urlOf = (url: string | undefined) => (url ? { url } : {});

const dispatchCount = (count: number) => (count ? `${count} ${count === 1 ? 'despacho' : 'despachos'}` : undefined);
// José 31/10: «los pedidos no muestran la obra»; 01/11: its dispatches live inside it. The count goes before the site, which may be long and gets cut.
const orderRow = (order: ServiceOrder, dispatches: number): DetailRow => ({ id: order.id, title: order.product ?? 'Pedido', line: joined([amount(order.quantity, order.unit), order.date ? dayOf(order.date) : 'sin fecha', dispatchCount(dispatches), order.site]), status: order.status, ...urlOf(order.url) });
const dispatchesOf = (detail: Pick<ServiceDetail, 'dispatches'>, orderId: string) => detail.dispatches.filter((one) => one.orderId === orderId);

/** The dispatches whose order did not come (Portal sends up to 100 of each): listed apart in «Planta», not lost. */
export function orphanDispatchesOf(detail: Pick<ServiceDetail, 'orders' | 'dispatches'>): DetailRow[] {
  const orders = new Set(detail.orders.map((order) => order.id));
  return detail.dispatches.filter((one) => !one.orderId || !orders.has(one.orderId)).map(dispatchRow);
}
export const dispatchRow = (dispatch: ServiceDispatch): DetailRow => ({
  id: dispatch.id,
  title: dispatch.plate ?? 'Despacho',
  line: joined([amount(dispatch.quantity, dispatch.unit), dispatch.at ? dayAndTimeOf(dispatch.at) : undefined, dispatch.driver]),
  status: dispatch.status,
  ...urlOf(dispatch.url),
  ...fileOf(dispatch.guideUrl, 'Guía'),
});
const LONG_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
const titleHasDay = (title: string, date: string) => title.toLowerCase().includes(LONG_MONTHS[Number(DATE_ONLY.exec(date)?.[2] ?? 0) - 1] ?? '\u0000');

/** «Densidades de campo» does not start with the type «Densidad»; «Densidad · 9 set» does. */
const titleStartsWith = (title: string, type: string) => title.toLowerCase().startsWith(type.toLowerCase()) && /^\s*([·\-–—:]|$)/.test(title.slice(type.length));

/** Portal titles a report «Producción de planta · 10 de setiembre»: the line only adds what the title does not say. */
const reportTypeOf = (report: ServiceReport) => (report.typeLabel && !titleStartsWith(report.title, report.typeLabel) ? report.typeLabel : undefined);
const createdByOf = (report: ServiceReport) => (report.createdBy ? `Creado por ${report.createdBy}` : undefined);
function reportLine(report: ServiceReport): string {
  const day = report.date && !titleHasDay(report.title, report.date) ? dayOf(report.date) : undefined;
  return joined([reportTypeOf(report), day, createdByOf(report)]);
}
const reportRow = (report: ServiceReport): DetailRow => ({ id: report.id, title: report.title, line: reportLine(report), status: report.status, ...urlOf(report.url), ...fileOf(report.pdfUrl, 'PDF') });

/** «6 de octubre» for a calendar day: how Portal titles its reports. */
const dayInWordsOf = (date: string) => {
  const [, , month, day] = DATE_ONLY.exec(date) ?? [];
  return `${Number(day)} de ${LONG_MONTHS[Number(month) - 1]}`;
};
export const NO_DATE_GROUP = 'Sin fecha';
/** «Producción de planta · 6 de octubre» under the header «6 de octubre» reads «Producción de planta». */
const withoutDay = (title: string, day: string) => (title.toLowerCase().endsWith(` · ${day}`) ? title.slice(0, -` · ${day}`.length) : title);

export type ReportGroup = { title: string; rows: DetailRow[] };

/** The reports by day, newest first, like Portal's list (José 31/10); those without a day go last. */
export function reportGroups(detail: Pick<ServiceDetail, 'reports'>): ReportGroup[] {
  const byDay = new Map<string, ServiceReport[]>();
  for (const report of detail.reports) byDay.set(report.date ?? '', [...(byDay.get(report.date ?? '') ?? []), report]);
  // ISO days sort as text; reversed, the newest comes first and the empty key («Sin fecha») last.
  const days = [...byDay.keys()].sort().reverse();
  return days.map((date) => {
    const title = date ? dayInWordsOf(date) : NO_DATE_GROUP;
    // Under its day's header a row says only what the header does not: its type.
    return { title, rows: byDay.get(date)!.map((report) => ({ ...reportRow(report), title: date ? withoutDay(report.title, title) : report.title, line: joined([reportTypeOf(report), createdByOf(report)]) })) };
  });
}
/** The rows of one tab: a pedido has no number of its own in Portal, a dispatch shows its departure or the planned hour. */
export function detailRows(detail: ServiceDetail, tab: DetailTabKey): DetailRow[] {
  if (tab === 'orders') return detail.orders.map((order) => orderRow(order, dispatchesOf(detail, order.id).length));
  if (tab === 'dispatches') return detail.dispatches.map(dispatchRow);
  return detail.reports.map(reportRow);
}

/** «Mostrando 100 de 148» when Portal has more than it sent; the rest is in Portal. An empty list says it itself. */
export const moreInPortal = (shown: number, total: number): string | null => (total > shown && shown > 0 ? `Mostrando ${shown} de ${total}` : null);

/** José 23/12: the orders' section reads «Planta» (what left the plant for the service); its key stays `orders`. */
const TAB_NAMES: Record<DetailTabKey, string> = { orders: 'Planta', dispatches: 'Despachos', reports: 'Informes' };

/** What an empty tab says. */
export const DETAIL_EMPTY: Record<DetailTabKey, string> = { orders: 'Este servicio todavía no tiene pedidos.', dispatches: 'Todavía no hay despachos.', reports: 'Todavía no hay informes.' };

/** «Todavía no hay» only when Portal counts none: it can count some it did not send (01/11: «Informes · 1» over an empty list). */
export function detailEmptyText(tab: DetailTabKey, totals: DetailTotals): string {
  const total = totals[tab];
  return total > 0 ? `Hay ${total} en el Portal que todavía no ${total === 1 ? 'llega' : 'llegan'} aquí.` : DETAIL_EMPTY[tab];
}

/**
 * The detail's tabs with Portal's real counts. No money here (José 05/11):
 * Cotizaciones and Cobranza live in «Cuenta», by service. No «Despachos» (José
 * 01/11: a service has several orders): each order's sheet lists its own.
 */
export function detailTabs(detail: ServiceDetail): { key: DetailTabKey; label: string; count: number }[] {
  return (['orders', 'reports'] as const).map((key) => ({ key, label: TAB_NAMES[key], count: detail.totals[key] }));
}

/** The open service's tabs (design cc-02: «Pedidos 2 · Informes 3 · Mapa · Drive»): the map and the Drive carry no count, Portal sends none in the detail. */
/** «Mapa» for everyone who can open the service, with streets or not: a service without them is where they are drawn (José 07/11, design o-10). */
export type ServiceTabItem = { key: ServiceTabKey; label: string; count?: number };
export function serviceTabs(detail: ServiceDetail, seesDrive: boolean, seesMap = false): ServiceTabItem[] {
  // José 23/12: a stage's start, end and progress live inside «Mapa» › «Etapas», never in a tab of their own.
  const map = seesMap ? [{ key: 'map' as const, label: 'Mapa' }] : [];
  const drive = seesDrive ? [{ key: 'drive' as const, label: 'Drive' }] : [];
  return [...detailTabs(detail), ...map, ...drive];
}

/** «15 nov 2026»: a calendar day with its year, for a due date. */
export function longDayOf(date: string): string {
  const year = DATE_ONLY.exec(date)?.[1];
  return year ? `${dayOf(date)} ${year}` : date;
}

/** «18 dic · Pagado por la empresa · Registró Rosa Díaz»: the day, who paid it (only said when it was the company) and who registered it. */
export const expenseLine = (expense: BillingExpense, now: Date): string =>
  [dayWithYearOf(expense.date, now), expense.reimbursable ? undefined : 'Pagado por la empresa', expense.by ? `Registró ${expense.by}` : undefined].filter(Boolean).join(' · ');

/** «28 oct» this year in Lima, «28 oct 2025» from another one: an old date must not read as recent (José, 05/11). */
export function dayWithYearOf(date: string, now: Date): string {
  return date.slice(0, 4) === limaDayKey(now).slice(0, 4) ? dayOf(date) : longDayOf(date);
}
