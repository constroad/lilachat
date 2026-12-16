import { inboxOf, isSalesProspect, prospectNameOf, type ProspectView } from './prospectBoard.js';
import { periodStartOf } from './prospectPlan.js';
import type { SellerPatch } from './prospectChange.js';
import type { ProspectOutcome } from './prospectSeller.js';

/**
 * Dali's board by lead state (IA link 346, José 15/12; prototype out_o9/v6): four columns from Dali talking alone to
 * closed, one action per card, and the undo of each action. The columns are the inbox's own sections (`inboxOf`) and
 * the actions are the seller's existing changes (take, result): no new state. Handing back to Dali has no undo: it
 * already told agentes (`prospect.handback`). PURE.
 */

export type BoardColumnKey = 'dali' | 'now' | 'following' | 'closed';
export type BoardAction = 'take' | 'result';
export type BoardColumn = { key: BoardColumnKey; label: string; items: ProspectView[] };

const COLUMN_LABEL: Record<BoardColumnKey, string> = { dali: 'Dali conversando', now: 'Atender ahora', following: 'En seguimiento', closed: 'Cerrados' };
export const BOARD_ACTION_LABEL: Record<BoardAction, string> = { take: 'Tomar', result: 'Resultado' };

const time = (iso: string | undefined): number => (iso ? Date.parse(iso) : 0);

/** The four columns, left to right as a lead moves; «Cerrados» holds this month's results, the latest first. */
export function boardOf(prospects: readonly ProspectView[], params: { me: string; service?: string; unreadOf?: (chatId: string) => number }, now: Date): BoardColumn[] {
  const inbox = inboxOf(prospects, { me: params.me, view: 'all', service: params.service, unreadOf: params.unreadOf }, now);
  const section = (key: 'dali' | 'now' | 'following') => inbox.sections.find((one) => one.key === key)?.items ?? [];
  const since = time(periodStartOf('month', now));
  const closed = prospects
    .filter((one) => isSalesProspect(one) && one.result && time(one.result.at) >= since && (!params.service || one.service?.key === params.service))
    .sort((a, b) => time(b.result?.at) - time(a.result?.at));
  const items: Record<BoardColumnKey, ProspectView[]> = { dali: [...section('dali'), ...inbox.consults], now: section('now'), following: section('following'), closed };
  return (Object.keys(COLUMN_LABEL) as BoardColumnKey[]).map((key) => ({ key, label: COLUMN_LABEL[key], items: items[key] }));
}

/** The card's one button: nobody took it → «Tomar»; someone did → «Resultado»; closed → none. */
export function boardActionOf(prospect: Pick<ProspectView, 'assignee' | 'result'>): BoardAction | null {
  if (prospect.result) return null;
  return prospect.assignee ? 'result' : 'take';
}

const OUTCOME_WORD: Record<ProspectOutcome, string> = { won: 'Ganado', lost: 'Perdido' };
const firstNameOf = (prospect: Pick<ProspectView, 'name' | 'phone'>): string => {
  const name = prospectNameOf(prospect);
  return prospect.name ? (name.split(/\s+/)[0] ?? name) : name;
};

export type UndoableKind = 'take' | 'result';

/** What the toast says after an action (the video's «Adaeze is with Dr. Okafor · Undo»). */
export function undoToastTextOf(kind: UndoableKind, prospect: ProspectView, outcome?: ProspectOutcome): string {
  if (kind === 'take') return `Tomaste a ${firstNameOf(prospect)}`;
  return `${firstNameOf(prospect)} · ${outcome ? OUTCOME_WORD[outcome] : 'Cerrado'}`;
}

/**
 * The change that undoes an action, from the prospect as it was BEFORE it (it goes with the version the action left,
 * as every seller change): taking gives it back to whoever had it (or to nobody); a result reopens it and plans again
 * the next action the server cleared with it (one already past comes back without ringing). Null when there is nothing
 * to undo (it was already closed).
 */
export function undoPatchOf(kind: UndoableKind, before: Pick<ProspectView, 'assignee' | 'result' | 'nextAction'>, now: Date = new Date()): SellerPatch | null {
  if (kind === 'take') return { assignee: before.assignee ? { id: before.assignee.id } : null };
  if (before.result) return null;
  const planned = before.nextAction;
  if (!planned) return { result: null };
  const { kind: action, at, assigneeId, note } = planned;
  return { result: null, next_action: { kind: action, at, assignee_id: assigneeId, ...(note ? { note } : {}), remind: time(at) > now.getTime() } };
}

/** How long the toast with «Deshacer» stays: long enough to read and reach the button, short enough not to cover. */
export const UNDO_TOAST_MS = 5000;
