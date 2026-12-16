import { STAGE_LABEL, followUpsOf, levelOf, missingLabelsOf, originOf, overdueOf, prospectNameOf, shownStageOf, type ProspectLevel, type ProspectView } from './prospectBoard.js';
import type { ProspectStage } from './prospectInsight.js';
import { arrivedThisMonth, overdueLabelOf, overdueShortLabelOf } from './prospectPlan.js';
import { inboxAttendantOf } from './prospectInboxRows.js';

/**
 * What the One UI Dali inbox draws (prototype `out_o9/v5`, `daliInbox()`, José 15/12): the three figures over the
 * list, the search, and each row's lines — the same on the web and the APK. PURE: the screens only draw.
 */

export type RowStatusTone = 'error' | 'warn' | 'neutral' | 'primary' | 'info' | 'ok';
/** `full`: the whole sentence, for the pill's tooltip when its short text is cut. */
export type RowStatus = { tone: RowStatusTone; text: string; full?: string };

const STAGE_TONE: Record<ProspectStage, RowStatusTone> = { missing_info: 'neutral', to_quote: 'warn', visit: 'info', quoted: 'info', negotiation: 'primary', won: 'ok', lost: 'error' };

/**
 * The ONE pill of an inbox row (dl-01 v4, José 26/11: «todo muy desordenado»): what to do with it. Late beats what is
 * missing, which beats the stage.
 */
export function rowStatusOf(prospect: ProspectView, now: Date): RowStatus {
  const overdue = overdueOf(prospect, now);
  if (overdue) return { tone: 'error', text: `Vencido · ${overdueShortLabelOf(overdue, now)}`, full: overdueLabelOf(overdue, now) };
  const stage = shownStageOf(prospect);
  const missing = stage === 'missing_info' ? missingLabelsOf(prospect) : [];
  if (missing.length) return { tone: 'warn', text: `Falta: ${missing.join(', ')}` };
  if (stage === 'missing_info' && prospect.intent === 'information') return { tone: 'neutral', text: 'Solo consulta' };
  return { tone: STAGE_TONE[stage], text: STAGE_LABEL[stage] };
}

/** «Venta de mezcla · Mezcla 18 m³»: the service and what was asked, on one line. */
export function rowAskLineOf(prospect: Pick<ProspectView, 'service' | 'summary'>): string | null {
  const parts = [prospect.service?.name, prospect.summary?.trim()].filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(' · ') : null;
}

/** The score as a number with its level (hot, warm, cold). */
export function rowScoreOf(score: number | undefined): { score: number; level: ProspectLevel } | null {
  const level = levelOf(score);
  return score === undefined || !level ? null : { score, level };
}

/** The first word of a seller's name: the row is short. */
const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] || name;

function attendantWordOf(prospect: ProspectView, now: Date): string | null {
  const attendant = inboxAttendantOf(prospect, now);
  if (!attendant) return null;
  if (attendant.kind === 'seller') return firstNameOf(attendant.name);
  return attendant.kind === 'unassigned' ? 'Sin asignar' : 'Dali';
}

/**
 * The One UI row's lines (prototype v5): what was asked under the name; under it, beside the pill, «service · origin ·
 * who attends». Without a summary the service is what was asked, and it is not said twice.
 */
export function rowLinesOf(prospect: ProspectView, now: Date): { ask: string | null; meta: string } {
  const summary = prospect.summary?.trim() || null;
  const service = summary ? prospect.service?.name : undefined;
  const meta = [service, originOf(prospect).label, attendantWordOf(prospect, now)].filter((part): part is string => Boolean(part)).join(' · ');
  return { ask: summary ?? prospect.service?.name ?? null, meta };
}

export type InboxFigureKey = 'late' | 'today' | 'fresh';
/** `hint`: the chip under the figure that says what it counts (IA link 346, prototype out_o9/v6). */
export type InboxFigure = { key: InboxFigureKey; label: string; value: number; hint: string; spoken: string; opensFollowUps: boolean };

const plural = (value: number, one: string, many: string): string => `${value} ${value === 1 ? one : many}`;

/**
 * The three figures over the inbox (prototype v5 `.kpi`): «Atrasados» are my follow-ups past their hour, «Para hoy»
 * the ones still to come today (the follow-ups the «Seguimientos de hoy» card counted, split in two), and «Nuevos» the
 * prospects born this month in Lima (the «148 este mes» line it replaces). «Para hoy» opens «Seguimientos de hoy»
 * whenever it has anything (the late ones are in it too); «Atrasados» only when something is late.
 */
export function inboxFiguresOf(prospects: readonly ProspectView[], me: string, now: Date): InboxFigure[] {
  const followUps = followUpsOf(prospects, me, now);
  const late = followUps.overdue;
  const today = followUps.items.length - late;
  const fresh = arrivedThisMonth(prospects, now);
  return [
    { key: 'late', label: 'Atrasados', value: late, hint: 'seguimientos pasados de hora', spoken: plural(late, 'seguimiento atrasado', 'seguimientos atrasados'), opensFollowUps: late > 0 },
    { key: 'today', label: 'Para hoy', value: today, hint: 'seguimientos que faltan hoy', spoken: `${plural(today, 'seguimiento', 'seguimientos')} para hoy`, opensFollowUps: followUps.items.length > 0 },
    { key: 'fresh', label: 'Nuevos', value: fresh, hint: 'llegaron este mes', spoken: `${plural(fresh, 'prospecto nuevo', 'prospectos nuevos')} este mes`, opensFollowUps: false },
  ];
}

/** Lowercase and without accents: «María» is found typing «maria». */
const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Fewer digits than this match half the phones: «9» is not a search by number. */
const MIN_PHONE_DIGITS = 3;
const PHONE_WORD = /^\+?[\d-]+$/;

function wordMatches(word: string, haystack: string, phone: string): boolean {
  if (haystack.includes(word)) return true;
  const digits = word.replace(/\D/g, '');
  return PHONE_WORD.test(word) && digits.length >= MIN_PHONE_DIGITS && phone.includes(digits);
}

/** «Buscar prospecto» (prototype v5): by name, phone, service or what Dali understood; every word must be there. */
export function prospectMatches(prospect: ProspectView, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold([prospectNameOf(prospect), prospect.service?.name, prospect.summary].filter(Boolean).join(' '));
  const phone = prospect.phone.replace(/\D/g, '');
  return words.every((word) => wordMatches(word, haystack, phone));
}

export const searchProspects = (prospects: readonly ProspectView[], query: string): readonly ProspectView[] =>
  query.trim() ? prospects.filter((prospect) => prospectMatches(prospect, query)) : prospects;
