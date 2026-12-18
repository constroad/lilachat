import type { LedgerDraft } from './ledgerTalk.js';
import { moneyOf } from './serviceBilling.js';
import { dayWithYearOf } from './serviceDetail.js';

/**
 * What was written, as the card the thread shows (José 18/12, prototype `.mvc`: «Adelanto registrado + S/ 12,000.00»).
 * PURE: the web and the app draw it. `tone` colors the amount: an advance in, an expense to be returned in warning.
 */
export type LedgerCard = { kind: 'payment' | 'expense'; title: string; amount: string; detail: string; note?: string; tone: 'ok' | 'warn' | 'plain' };

const KEPT_DETAIL = 'Sin señal: se registra al volver la conexión';

/** The card of a draft that was written; `null` without a kind and an amount. `kept`: it waits on the phone for the signal. */
export function ledgerCardOf(draft: LedgerDraft, now: Date, kept?: true): LedgerCard | null {
  if (!draft.kind || draft.amount === undefined) return null;
  const parts = [draft.method, draft.reference ? `op. ${draft.reference}` : undefined, draft.date && dayWithYearOf(draft.date, now), draft.concept, kept ? KEPT_DETAIL : undefined];
  const detail = parts.filter(Boolean).join(' · ');
  const verb = kept ? 'guardado' : 'registrado';
  if (draft.kind === 'payment') return { kind: 'payment', title: `Adelanto ${verb}`, amount: `+ ${moneyOf(draft.amount)}`, detail, tone: 'ok' };
  const returned = draft.reimbursable === true;
  return { kind: 'expense', title: returned ? `Gasto por devolver ${verb}` : `Gasto ${verb}`, amount: moneyOf(draft.amount), detail, ...(returned ? { note: 'por devolver' } : {}), tone: returned ? 'warn' : 'plain' };
}
