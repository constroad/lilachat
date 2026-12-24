import { CLIENT_ID } from './bots.js';
import type { DocumentSection, FieldDocument, RepeatSection, SectionTemplate } from './fieldDocument.js';
import { EDITOR_REPORT_TYPE_OPTIONS, REPORT_TYPE_OPTIONS } from './reportCreation.js';
import { sectionPhotos } from './reportSaves.js';
import { isDraftStatus, type ServiceReport } from './serviceDetail.js';

/**
 * «Agregar al informe» (José 23/12, prototype «foto del chat al informe»): a photo already sent to a client's channel
 * goes to one of the service's draft reports, to a tramo when its photos live in one, through Portal's
 * `agregar_foto_de_informe` (one call per photo, the message's hour, Obrix's stamp kept). The message keeps where it went
 * (`reportCopies`, one entry per report and tramo) and the bubble shows it; a tap opens it or takes it out. PURE.
 */

export const REPORT_PHOTO_TOOL = 'agregar_foto_de_informe';
/** CTL-PIS: the unit's extra photo, the same keys without `tipoFoto` (Portal 23/12: a chat photo has no fixed kind). */
export const REPORT_EXTRA_PHOTO_TOOL = 'agregar_foto_adicional';
/** RCP-CAM and FRE-PAV: a part's photo; FRE-PAV's takes the moment as `tipoFoto`. */
export const REPORT_PART_PHOTO_TOOL = 'agregar_foto_de_parte';
const PHOTO_TOOLS: readonly string[] = [REPORT_PHOTO_TOOL, REPORT_EXTRA_PHOTO_TOOL, REPORT_PART_PHOTO_TOOL];
export const REPORT_PHOTO_REMOVE_TOOL = 'quitar_foto_de_informe';
export const REPORT_COPY_EVENT = 'msg.reportCopy';
/** Portal keeps at most this many photos in a report (its contract of 23/12). */
export const REPORT_PHOTOS_MAX = 20;
export const REPORT_PHOTO_DESCRIPTION_MAX = 200;
export const REPORT_PHOTO_UNDO_MS = 5000;
const ID_MAX = 64;
const KEY_MAX = 64;
const MESSAGE_MAX = 200;
const LABEL_MAX = 160;
const TIME_ZONE = 'America/Lima';

export const REPORT_PHOTO_ACTION = 'Agregar al informe';
export const REPORT_PHOTO_HERE = 'En el informe';
export const REPORT_PHOTO_VIEW = 'Ver en el informe';
export const REPORT_PHOTO_REMOVE = 'Quitar del informe';
export const REPORT_PHOTO_FAILED = 'No se pudo agregar al informe. Revisa tu señal y vuelve a intentarlo.';
export const REPORT_PHOTO_REMOVE_FAILED = 'No se pudo quitar del informe. Revisa tu señal y vuelve a intentarlo.';
/** Portal's answer came without the photo's id (E2E 24/12): Obrix cannot take it out, so it says so and keeps the chip. */
export const REPORT_PHOTO_NO_ID = 'Esta foto ya está en el informe y desde aquí no se puede quitar. Quítala en el Portal.';
export const REPORT_PHOTO_NO_PHOTOS = 'Todavía no recibe fotos del chat';
export const REPORT_PHOTO_ONLY_PHOTOS = 'Los videos no van al informe: solo fotos';
export const REPORT_PHOTO_NO_TRAMO = 'Ese tramo no está en el informe.';
export const REPORT_PHOTO_QUEUED = 'En cola · se agregan al volver la señal';

/** `queued`: only on the phone, waiting for signal; `saving`: the server is at it; `failed`: said, the chip shows it. */
export type ReportCopyStatus = 'queued' | 'saving' | 'done' | 'failed';
/** `tramoId`: what Portal got (a repeat item, or the photo section's own id); `photoId`: Portal's `fotoId`, what a removal names. */
export type ReportCopy = { serviceId: string; reportId: string; tramoId: string; label: string; status: ReportCopyStatus; by: string; at: string; photoId?: string; message?: string };
export type ReportPhotoTramo = { id: string; title: string; summary?: string };
/** The moment a part's photo is of (FRE-PAV: before, during or after the milling), as Portal names it in the template (`photoKind`). */
export type ReportPhotoKind = { id: string; title: string };
/**
 * A row of the sheet: a draft of the service, the photos it has, its tramos (every tool takes `tramoId`, Portal 23/12);
 * `tool`: the one a chat photo goes by; `kinds`: the moment to choose, when the tool takes `tipoFoto`; `blocked` says why
 * it takes none from here.
 */
export type ReportPhotoTarget = { id: string; type?: string; title: string; day?: string; photos: number; tramos: ReportPhotoTramo[] | null; tool?: string; kinds?: ReportPhotoKind[]; blocked?: string };
/** What the phone asks: those messages to that report and tramo (and moment), once per `key`. */
export type ReportPhotoRequest = { serviceId: string; reportId: string; type: string; tramoId: string; seqs: number[]; photoKind?: string; description?: string; key?: string };
export type ReportPhotoRemoval = { serviceId: string; reportId: string; tramoId: string; seqs: number[] };
/** What the phone remembers per client: the last service, and the last report and tramo in each. */
export type ReportPhotoMemory = { serviceId: string; places: Record<string, { reportId: string; tramoId?: string }> };

const plain = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

type OfferMessage = { kind?: string; deletedAt?: unknown; media?: { mediaId?: string; mime?: string; animated?: boolean } | null };

/** A photo of the chat the report takes: an image (never a sticker nor a GIF) still there. */
export function isReportPhotoable(message: OfferMessage): boolean {
  const { media } = message;
  return !message.deletedAt && message.kind === 'image' && Boolean(media?.mediaId) && Boolean(media?.mime?.startsWith('image/')) && !media?.animated;
}

const isChatMedia = (message: OfferMessage): boolean => !message.deletedAt && Boolean(message.media?.mediaId) && (isReportPhotoable(message) || message.kind === 'video' || message.kind === 'file');

/** The selection bar's report icon: shown on photos, videos and documents; on only when all are photos (then it pulses). */
export function reportPhotoOffer(messages: readonly OfferMessage[]): { offered: boolean; addable: boolean; reason?: string } {
  const offered = messages.length > 0 && messages.every(isChatMedia);
  if (!offered) return { offered: false, addable: false };
  return messages.every(isReportPhotoable) ? { offered, addable: true } : { offered, addable: false, reason: REPORT_PHOTO_ONLY_PHOTOS };
}

const TYPE_OPTIONS = [...REPORT_TYPE_OPTIONS, ...EDITOR_REPORT_TYPE_OPTIONS];

/** A report's type code (CTL-IMP, IAA…) by the label Portal sends, or by its title. */
export function reportTypeCodeOf(report: Pick<ServiceReport, 'title'> & { typeLabel?: string }): string | undefined {
  const label = plain(report.typeLabel ?? '');
  const title = plain(report.title);
  return TYPE_OPTIONS.find((option) => plain(option.label) === label || title.startsWith(plain(option.label)))?.code;
}

/**
 * The types Portal takes a chat photo for (23/12): their draft is a field document with a photo tool in its rows.
 * APR-ADI, IAA, the observation reports and the technical visit take none yet: they are listed off.
 */
export const CHAT_PHOTO_TYPES: readonly string[] = ['CTL-IMP', 'CTL-PIS', 'CON-CAP', 'FRE-PAV', 'RCP-CAM', 'SOL-IMP'];
export const readsFieldDocument = (code: string | undefined): boolean => Boolean(code && CHAT_PHOTO_TYPES.includes(code));

const takesPhotos = (section: { tool?: string }) => PHOTO_TOOLS.includes(section.tool ?? '');

/** The first repeat whose rows take photos: no tool works without a row (Portal 23/12), so a top-level one is no place. */
function photoRepeatOf(document: FieldDocument): RepeatSection | null {
  return document.sections.find((section): section is RepeatSection => section.kind === 'repeat' && section.template.some(takesPhotos)) ?? null;
}

/** The tool a chat photo goes by: CTL-PIS's extra photo (its kinded one requires `tipoFoto`), else the rows' own. */
function chatToolOf(type: string, entries: readonly SectionTemplate[]): string {
  if (type === 'CTL-PIS') return REPORT_EXTRA_PHOTO_TOOL;
  return entries[0]!.tool!;
}

/** A part's photo takes its moment (FRE-PAV): the template's photo entries, each with its `photoKind`. */
function kindsOf(tool: string, entries: readonly SectionTemplate[]): ReportPhotoKind[] {
  if (tool !== REPORT_PART_PHOTO_TOOL) return [];
  const kinds = entries.filter((one) => one.tool === tool && one.photoKind).map((one) => ({ id: one.photoKind!, title: one.title }));
  return kinds.filter((one, index) => kinds.findIndex((other) => other.id === one.id) === index);
}

const photosIn = (section: DocumentSection): number =>
  section.kind === 'form' ? (takesPhotos(section) ? sectionPhotos(section).length : 0) : section.items.reduce((sum, item) => sum + item.sections.filter(takesPhotos).reduce((one, part) => one + sectionPhotos(part).length, 0), 0);

/** The photos the report has, every tramo's: Portal's cap of 20 counts them all. */
export const reportPhotoCount = (document: FieldDocument): number => document.sections.reduce((sum, section) => sum + photosIn(section), 0);

/** What the server answered for one draft: its document, or why it did not come. */
export type ReportDocumentRead = { document: FieldDocument } | { failed: string };
type ReportLike = Pick<ServiceReport, 'id' | 'title'> & Partial<Pick<ServiceReport, 'typeLabel' | 'date'>>;

function baseTarget(report: ReportLike): ReportPhotoTarget {
  const type = reportTypeCodeOf(report);
  return { id: report.id, ...(type ? { type } : {}), title: report.typeLabel ?? report.title, ...(report.date ? { day: report.date } : {}), photos: 0, tramos: null };
}

const tramoOf = (item: RepeatSection['items'][number]): ReportPhotoTramo => ({ id: item.id, title: item.title, ...(item.summary[0] ? { summary: item.summary[0] } : {}) });

/** One row of the sheet from a draft and its document; off, with a short reason, when it takes no photo from here. */
export function reportPhotoTargetOf(report: ReportLike, read: ReportDocumentRead | null): ReportPhotoTarget {
  const base = baseTarget(report);
  if (!read) return { ...base, blocked: REPORT_PHOTO_NO_PHOTOS };
  if ('failed' in read) return { ...base, blocked: read.failed };
  const { document } = read;
  if (document.status !== 'draft') return { ...base, blocked: 'Ya está publicado.' };
  const repeat = readsFieldDocument(document.type) ? photoRepeatOf(document) : null;
  const photos = reportPhotoCount(document);
  if (!repeat) return { ...base, photos, blocked: REPORT_PHOTO_NO_PHOTOS };
  const entries = repeat.template.filter(takesPhotos);
  const tool = chatToolOf(document.type, entries);
  const kinds = kindsOf(tool, entries);
  const tramos = repeat.items.map(tramoOf);
  const taken = { ...base, photos, tramos, tool, ...(kinds.length ? { kinds } : {}) };
  return tramos.length ? taken : { ...taken, blocked: 'Aún no tiene tramos: agrega uno en el informe.' };
}

/** Every draft of the service, in Portal's order (José 23/12: the area and the observation reports too, off with why). */
export function reportPhotoTargetsOf(reports: readonly ServiceReport[], reads: Readonly<Record<string, ReportDocumentRead>>): ReportPhotoTarget[] {
  return reports.filter((one) => isDraftStatus(one.status)).map((one) => reportPhotoTargetOf(one, reads[one.id] ?? null));
}

/** Whether the tramo (and moment) is one the report has. */
export function reportPhotoTramoProblem(target: ReportPhotoTarget, tramoId: string, photoKind?: string): string | null {
  if (!target.tramos?.some((one) => one.id === tramoId)) return REPORT_PHOTO_NO_TRAMO;
  if (target.kinds && !target.kinds.some((one) => one.id === photoKind)) return 'Elige el momento de la foto.';
  return null;
}

/** Where the sheet opens: the last report (and tramo) used here, else the first that takes photos; a lone tramo is chosen. */
export function reportPhotoChoiceOf(targets: readonly ReportPhotoTarget[], memory: { reportId: string; tramoId?: string } | null): { reportId: string; tramoId: string | null } | null {
  const open = targets.filter((one) => !one.blocked);
  const target = open.find((one) => one.id === memory?.reportId) ?? open[0];
  if (!target) return null;
  const remembered = memory?.reportId === target.id && target.tramos?.some((one) => one.id === memory.tramoId) ? memory.tramoId! : null;
  return { reportId: target.id, tramoId: remembered ?? (target.tramos?.length === 1 ? target.tramos[0]!.id : null) };
}

/** The moment a photo opens on: the only one, else none until chosen. */
export const reportPhotoKindOf = (target: ReportPhotoTarget | undefined): string | null => (target?.kinds?.length === 1 ? target.kinds[0]!.id : null);

/** A save the server never finished (it restarted mid-way): past this it may go again. */
export const REPORT_SAVING_STALE_MS = 15 * 60_000;
const isStale = (copy: ReportCopy, now: number) => copy.status === 'saving' && now - Date.parse(copy.at) > REPORT_SAVING_STALE_MS;
const samePlace = (copy: Pick<ReportCopy, 'reportId' | 'tramoId'>, reportId: string, tramoId: string | null) => copy.reportId === reportId && copy.tramoId === tramoId;
const isThere = (copy: ReportCopy, now: number) => copy.status === 'done' || copy.status === 'queued' || (copy.status === 'saving' && !isStale(copy, now));

export type ReportPhotoPlan = { fresh: number[]; repeated: number; room: number; over: boolean; needsTramo: boolean; needsKind: boolean };
type PlanItem = { seq: number; reportCopies?: readonly ReportCopy[] };

/** What an add does: the photos not yet in that report and tramo, whether they fit in the 20, and whether a tramo is owed. */
export function reportPhotoPlan(input: { target: ReportPhotoTarget; tramoId: string | null; photoKind?: string | null; items: readonly PlanItem[]; now: number }): ReportPhotoPlan {
  const { target, tramoId, photoKind, items, now } = input;
  const fresh = items.filter((item) => !(item.reportCopies ?? []).some((one) => samePlace(one, target.id, tramoId) && isThere(one, now))).map((item) => item.seq);
  const room = Math.max(0, REPORT_PHOTOS_MAX - target.photos);
  return { fresh, repeated: items.length - fresh.length, room, over: fresh.length > room, needsTramo: !tramoId, needsKind: Boolean(target.kinds?.length) && !photoKind };
}

/** The rows Portal names in the feminine (CTL-PIS units, RCP-CAM streets, CON-CAP densities, SOL-IMP zones). */
const FEMININE_ROW = /^(unidad|calle|zona|densidad|parte)\b/i;
const toward = (row: string): string => (FEMININE_ROW.test(row) ? `a la ${row}` : `al ${row}`);

/** The Cta: «Agregar 2 fotos al Tramo 1», «Agregar la foto al informe»; off with the reason line when it cannot. */
export function reportPhotoButton(target: ReportPhotoTarget, tramoId: string | null, plan: ReportPhotoPlan): { label: string; disabled: boolean; why?: string } {
  const count = plan.fresh.length;
  if (count === 0) return { label: 'Ya están en el informe', disabled: true };
  const tramo = target.tramos?.find((one) => one.id === tramoId)?.title;
  const label = `Agregar ${count === 1 ? 'la foto' : `${count} fotos`} ${tramo ? toward(tramo) : 'al informe'}`;
  if (plan.needsTramo) return { label, disabled: true, why: 'Elige el tramo de la foto.' };
  if (plan.needsKind) return { label, disabled: true, why: 'Elige el momento de la foto.' };
  if (plan.over) return { label, disabled: true, why: `Quita ${count - plan.room} de la selección.` };
  return { label, disabled: false };
}

let limaClock: Intl.DateTimeFormat | null = null;
const limaHour = (iso: string): string => (limaClock ??= new Intl.DateTimeFormat('es-PE', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })).format(new Date(iso));

export type ReportPhotoFact = { kind: 'hour' | 'stamp' | 'info'; tone: 'info' | 'warn'; text: string };

function stampFact(count: number, stamped: number): ReportPhotoFact {
  if (stamped === count) return { kind: 'stamp', tone: 'info', text: count === 1 ? 'Ya tiene el sello de Obrix: va tal cual.' : 'Ya tienen el sello de Obrix: van tal cual.' };
  if (!stamped) return { kind: 'stamp', tone: 'info', text: 'Sin sello de Obrix: Portal le pone fecha, hora y lugar.' };
  return { kind: 'stamp', tone: 'info', text: `${count - stamped} sin sello: Portal le pone fecha, hora y lugar; las demás van tal cual.` };
}

function repeatFact(plan: ReportPhotoPlan, count: number): ReportPhotoFact | null {
  if (!plan.repeated) return null;
  if (plan.repeated === count) return { kind: 'info', tone: 'warn', text: count === 1 ? 'Ya está en este tramo: no se repite.' : 'Ya están en este tramo: no se repiten.' };
  return { kind: 'info', tone: 'warn', text: `${plan.repeated} ya ${plural(plan.repeated, 'está', 'están')} aquí: no se ${plural(plan.repeated, 'repite', 'repiten')}.` };
}

/** The lines over the Cta: the hour they were sent, the stamp, what does not repeat and what fits (prototype `.facts`). */
export function reportPhotoFacts(input: { items: readonly { at: string; stamped?: boolean }[]; plan: ReportPhotoPlan; target: ReportPhotoTarget }): ReportPhotoFact[] {
  const { items, plan, target } = input;
  const count = items.length;
  const hours = items.map((one) => one.at).sort();
  const span = count > 1 && limaHour(hours[0]!) !== limaHour(hours[count - 1]!) ? `${limaHour(hours[0]!)} a ${limaHour(hours[count - 1]!)}` : limaHour(hours[0] ?? new Date(0).toISOString());
  const hour: ReportPhotoFact = { kind: 'hour', tone: 'info', text: `${count === 1 ? 'Va con la hora en que se mandó' : 'Van con la hora en que se mandaron'} al chat (${span}).` };
  const over: ReportPhotoFact | null = plan.over ? { kind: 'info', tone: 'warn', text: `Este informe tiene ${target.photos} de ${REPORT_PHOTOS_MAX} fotos: caben ${plan.room}.` } : null;
  return [hour, stampFact(count, items.filter((one) => one.stamped).length), repeatFact(plan, count), over].filter((one): one is ReportPhotoFact => one !== null);
}

/** «Control de imprimación › Tramo 1» («… › Tramo 2 · Foto durante» with a moment): what the chip and the toast say. */
export function reportCopyLabel(target: ReportPhotoTarget, tramoId: string, photoKind?: string): string {
  const tramo = target.tramos?.find((one) => one.id === tramoId)?.title;
  const kind = target.kinds?.find((one) => one.id === photoKind)?.title;
  return [target.title, [tramo, kind].filter(Boolean).join(' · ')].filter(Boolean).join(' › ').slice(0, LABEL_MAX);
}

const idOf = (raw: unknown): string | null => (typeof raw === 'string' && raw.trim() && raw.trim().length <= ID_MAX ? raw.trim() : null);
const areSeqs = (raw: unknown): raw is number[] => Array.isArray(raw) && raw.length > 0 && raw.length <= REPORT_PHOTOS_MAX && raw.every((seq) => Number.isInteger(seq) && seq > 0);

/** The place of a request or a removal, with closed keys; null when any is off. */
function placeOf(input: Record<string, unknown>): ReportPhotoRemoval | null {
  const reportId = idOf(input.reportId);
  const tramoId = idOf(input.tramoId);
  const { serviceId, seqs } = input;
  if (typeof serviceId !== 'string' || !CLIENT_ID.test(serviceId) || !reportId || !CLIENT_ID.test(reportId) || !tramoId || !areSeqs(seqs)) return null;
  return { serviceId, reportId, tramoId, seqs };
}

const recordOf = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {});

/** The phone's request; anything off the contract is null (a 400). */
export function reportPhotoRequestOf(raw: unknown): ReportPhotoRequest | null {
  const input = recordOf(raw);
  const place = placeOf(input);
  const type = idOf(input.type);
  const photoKind = idOf(input.photoKind);
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (!place || !type || (input.description !== undefined && typeof input.description !== 'string') || description.length > REPORT_PHOTO_DESCRIPTION_MAX) return null;
  const key = typeof input.key === 'string' && input.key && input.key.length <= KEY_MAX ? input.key : null;
  return { ...place, type, ...(photoKind ? { photoKind } : {}), ...(description ? { description } : {}), ...(key ? { key } : {}) };
}

export const reportPhotoRemovalOf = (raw: unknown): ReportPhotoRemoval | null => placeOf(recordOf(raw));

const STATUSES: readonly ReportCopyStatus[] = ['queued', 'saving', 'done', 'failed'];
const strings = (input: Record<string, unknown>, keys: readonly string[]) => keys.every((key) => typeof input[key] === 'string');

/** A stored or announced copy, checked; null when it is not one. */
export function reportCopyOf(raw: unknown): ReportCopy | null {
  const input = recordOf(raw);
  if (!strings(input, ['serviceId', 'reportId', 'tramoId', 'label', 'by', 'at']) || !STATUSES.includes(input.status as ReportCopyStatus)) return null;
  const { serviceId, reportId, tramoId, label, by, at, photoId, message } = input as Record<string, string>;
  return {
    serviceId: serviceId!, reportId: reportId!, tramoId: tramoId!, label: label!.slice(0, LABEL_MAX), status: input.status as ReportCopyStatus, by: by!, at: at!,
    ...(typeof photoId === 'string' && photoId ? { photoId } : {}),
    ...(typeof message === 'string' && message ? { message: message.slice(0, MESSAGE_MAX) } : {}),
  };
}

export const reportCopiesOf = (raw: unknown): ReportCopy[] => (Array.isArray(raw) ? raw.flatMap((one) => reportCopyOf(one) ?? []) : []);

export const withoutReportCopy = (list: readonly ReportCopy[] | undefined, reportId: string, tramoId: string): ReportCopy[] => (list ?? []).filter((one) => !samePlace(one, reportId, tramoId));

/** The lists a request paints before the server answers: «en cola» without signal, «guardando» when it goes. */
export function pendingReportCopies(input: { request: ReportPhotoRequest; label: string; previous: Readonly<Record<string, readonly ReportCopy[] | undefined>>; by: string; status: 'queued' | 'saving'; at: string }): { seq: number; reportCopies: ReportCopy[] }[] {
  const { request, label, previous, by, status, at } = input;
  const copy: ReportCopy = { serviceId: request.serviceId, reportId: request.reportId, tramoId: request.tramoId, label, status, by, at };
  return request.seqs.map((seq) => ({ seq, reportCopies: [...withoutReportCopy(previous[String(seq)], request.reportId, request.tramoId), copy] }));
}

export type ReportChip = { label: string; state: ReportCopyStatus; copies: ReportCopy[] };
const placeKey = (copy: ReportCopy) => `${copy.reportId}/${copy.tramoId}`;

/** What the bubble says under a photo or an album: where it is in the reports and how it is going; null when in none. */
export function reportCopyChip(lists: readonly (readonly ReportCopy[] | undefined)[], total: number, now = Date.now()): ReportChip | null {
  const copies = lists.flatMap((one) => one ?? []).map((one) => (isStale(one, now) ? { ...one, status: 'failed' as const } : one));
  if (!copies.length) return null;
  const state: ReportCopyStatus = (['failed', 'queued', 'saving'] as const).find((one) => copies.some((copy) => copy.status === one)) ?? 'done';
  if (state === 'failed') return { label: 'No se agregó al informe · Toca para ver', state, copies };
  const places = new Set(copies.map(placeKey));
  const kept = lists.filter((one) => one?.length).length;
  const where = places.size === 1 && kept === total ? copies[0]!.label : total === 1 ? `En ${places.size} informes` : `${kept} de ${total} en informes`;
  return { label: state === 'queued' ? `En cola · ${where}` : where, state, copies };
}

/** The places of a chip, one per report and tramo, for «En el informe». */
export function reportCopyPlaces(copies: readonly ReportCopy[]): ReportCopy[] {
  const seen = new Map<string, ReportCopy>();
  copies.forEach((one) => seen.set(placeKey(one), seen.get(placeKey(one)) ?? one));
  return [...seen.values()];
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const dayLabel = (day?: string): string => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  return parts ? `${Number(parts[3])} ${MONTHS[Number(parts[2]) - 1]}` : '';
};

/** The small line of a row: «22 dic · Borrador · 6 de 20 fotos», or the day and why it takes none. */
export function reportPhotoRowLine(target: ReportPhotoTarget): string {
  const said = target.blocked ? [target.blocked] : ['Borrador', `${target.photos} de ${REPORT_PHOTOS_MAX} fotos`];
  return [dayLabel(target.day), ...said].filter(Boolean).join(' · ');
}

/** What the sheet has chosen: the report, its tramo and, when the row asks it, the moment. */
export type ReportPhotoPick = { reportId: string | null; tramoId: string | null; photoKind: string | null };
type Remembered = { reportId: string; tramoId?: string } | null;

/** The sheet's start, once its rows arrive: the last used here, else the first that takes photos. */
export function reportPhotoStart(targets: readonly ReportPhotoTarget[], remembered: Remembered): ReportPhotoPick {
  const choice = reportPhotoChoiceOf(targets, remembered);
  return { reportId: choice?.reportId ?? null, tramoId: choice?.tramoId ?? null, photoKind: reportPhotoKindOf(targets.find((one) => one.id === choice?.reportId)) };
}

/** Another report chosen: its remembered tramo, or its only one; its only moment. */
export function reportPhotoPickReport(targets: readonly ReportPhotoTarget[], remembered: Remembered, reportId: string): ReportPhotoPick {
  const next = targets.find((one) => one.id === reportId);
  const tramoId = remembered?.reportId === reportId ? (remembered.tramoId ?? null) : next?.tramos?.length === 1 ? next.tramos[0]!.id : null;
  return { reportId, tramoId, photoKind: reportPhotoKindOf(next) };
}

type SheetItem = PlanItem & { at: string; media?: { stamped?: boolean } | null };

/** What the sheet draws from a pick: the chosen row, the plan, the Cta and the facts. */
export function reportPhotoSheetOf(targets: readonly ReportPhotoTarget[], pick: ReportPhotoPick, items: readonly SheetItem[], now: number) {
  const chosen = targets.find((one) => one.id === pick.reportId);
  if (!chosen) return { chosen, plan: null, button: null, facts: [] as ReportPhotoFact[] };
  const plan = reportPhotoPlan({ target: chosen, tramoId: pick.tramoId, photoKind: pick.photoKind, items: items.map((one) => ({ seq: one.seq, reportCopies: one.reportCopies })), now });
  const facts = reportPhotoFacts({ items: items.map((one) => ({ at: one.at, stamped: one.media?.stamped })), plan, target: chosen });
  return { chosen, plan, button: reportPhotoButton(chosen, pick.tramoId, plan), facts };
}

/** Reads the rows once (null while they come) and stops listening when the sheet moves on: the effect of both apps. */
export function watchReportTargets<A>(read: () => Promise<A>, onAnswer: (answer: A | null) => void): () => void {
  let alive = true;
  onAnswer(null);
  void read().then((answer) => alive && onAnswer(answer));
  return () => {
    alive = false;
  };
}

/** The toast when they are in: «Fotos agregadas a Control de imprimación › Tramo 1». */
export const reportPhotoDoneText = (count: number, label: string): string => `${count === 1 ? 'Foto agregada' : 'Fotos agregadas'} a ${label}`;
export const reportPhotoGoingText = (count: number): string => `Agregando ${count} ${plural(count, 'foto', 'fotos')}…`;
export const reportPhotoRemovedText = (count: number): string => (count === 1 ? 'Quitada del informe' : 'Quitadas del informe');

/** Where a client's sheet opens its service: the last used here, else the one in progress, else the first. */
export function reportPhotoServiceOf(services: readonly { id: string; status: string }[], memory: ReportPhotoMemory | null): string | null {
  const remembered = memory && services.some((one) => one.id === memory.serviceId) ? memory.serviceId : null;
  return remembered ?? services.find((one) => one.status === 'in_progress')?.id ?? services[0]?.id ?? null;
}

export const rememberReportPhotoPlace = (memory: ReportPhotoMemory | null, serviceId: string, reportId: string, tramoId: string | null): ReportPhotoMemory => ({
  serviceId,
  places: { ...(memory?.places ?? {}), [serviceId]: { reportId, ...(tramoId ? { tramoId } : {}) } },
});

/** The path the sheet reads its rows from (`GET`). */
export const reportPhotoTargetsPath = (spaceId: string, clientId: string, serviceId: string): string => `/workspaces/${spaceId}/clients/${encodeURIComponent(clientId)}/services/${encodeURIComponent(serviceId)}/report-photos`;
export const reportPhotosPath = (spaceId: string, clientId: string): string => `/workspaces/${spaceId}/clients/${encodeURIComponent(clientId)}/report-photos`;
