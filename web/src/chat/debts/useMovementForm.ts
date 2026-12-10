import { useEffect, useRef, useState } from 'react';
import { checkDebtMovement, debtSummary, parseDebtMoney, type Debt, type DebtMovement, type DebtMovementKind } from '@lilachat/shared';
import type { ApiResult } from '../../api';
import { amountText, todayKey } from './debtFormat';
import { receiveDebt } from './debtStore';
import { addMovement, editMovement, type DebtAnswer } from './debtsApi';
import { sendProofs } from './useProofFiles';

type Written = Pick<DebtMovement, 'kind' | 'cents' | 'day'> & { note: string };
type FormParams = {
  debt: Debt;
  jwt: string;
  kind: DebtMovementKind;
  /** Correcting this one instead of writing another. */
  editing?: DebtMovement;
  files: readonly File[];
  proofSeqs?: readonly number[];
  onSaved: () => void;
  /** Where a failure is told when the form is no longer on screen. */
  onNotice: (text: string) => void;
};

/** No answer, or a server cut in the middle: the movement may have been saved. */
const mayBeSaved = (status: number) => status === 0 || status >= 500;

/** What the amount starts with: what it had, what the instalment still asks for, or all that is left. */
function startingAmount({ debt, kind, editing }: Pick<FormParams, 'debt' | 'kind' | 'editing'>): string {
  if (editing) return amountText(editing.cents);
  if (kind === 'loan') return '';
  const summary = debtSummary(debt, todayKey());
  return amountText(summary.nextDue?.cents ?? summary.leftCents);
}

/** The movement this form just wrote: the one of its kind that was not there when it opened. */
export function writtenMovement(debt: Debt, known: ReadonlySet<string>, next: Written): DebtMovement | undefined {
  const fresh = debt.movements.filter((one) => !known.has(one.id) && one.kind === next.kind);
  return fresh.find((one) => one.cents === next.cents && one.day === next.day) ?? fresh.at(-1);
}

const sameAs = (saved: DebtMovement, next: Written) => saved.cents === next.cents && saved.day === next.day && (saved.note ?? '') === next.note;

/**
 * Writes the movement once. When a cut answer is retried the server returns the
 * first one it saved with that key: if the amount was corrected in between, the
 * correction is sent too, so what is kept is what the person sees.
 */
async function writeOnce(params: { jwt: string; debtId: string; clientKey: string; known: ReadonlySet<string>; next: Written; proofSeqs?: readonly number[] }): Promise<ApiResult<DebtAnswer>> {
  const { jwt, debtId, next } = params;
  const added = await addMovement(jwt, debtId, { clientKey: params.clientKey, ...next, ...(params.proofSeqs?.length ? { proofSeqs: params.proofSeqs } : {}) });
  if (!added.ok) return added;
  const saved = writtenMovement(added.data.debt, params.known, next);
  if (!saved || sameAs(saved, next)) return added;
  return editMovement(jwt, debtId, saved.id, { cents: next.cents, day: next.day, note: next.note });
}

/** A movement being written or corrected: its fields, the engine's verdict and the save. */
export function useMovementForm(params: FormParams) {
  const { debt, jwt, kind, editing } = params;
  const [amount, setAmount] = useState(() => startingAmount(params));
  const [day, setDay] = useState(editing?.day ?? todayKey());
  const [note, setNote] = useState(editing?.note ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // One key per opened form: a retry never writes a second payment.
  const [clientKey] = useState(() => crypto.randomUUID());
  const [opened] = useState(() => ({ movements: debt.movements, ids: new Set(debt.movements.map((one) => one.id)) }));
  // After an answer that never came, the payment may already be in the debt: it is not counted against itself.
  const [uncertain, setUncertain] = useState(false);
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  const movements = uncertain ? opened.movements : debt.movements;
  const next: Written = { kind, cents: parseDebtMoney(amount) ?? 0, day, note: note.trim() };
  const verdict = checkDebtMovement({ movements, currency: debt.currency, next, replacingId: editing?.id });
  const leftAfter = verdict.ok ? debtSummary({ movements: [...movements.filter((one) => one.id !== editing?.id), { id: '', ...next }] }, todayKey()).leftCents : null;
  const touch = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setError('');
  };

  const attach = (seq: number | undefined) => {
    sendProofs({ jwt, chatId: debt.chatId, seq, files: params.files });
    if (seq === undefined && params.files.length > 0) params.onNotice('El comprobante quedó en el chat, sin unirse al movimiento.');
  };

  const save = async () => {
    if (saving) return;
    if (!verdict.ok) return setError(verdict.message);
    setSaving(true);
    setError('');
    const result = editing
      ? await editMovement(jwt, debt.id, editing.id, { cents: next.cents, day: next.day, note: next.note })
      : await writeOnce({ jwt, debtId: debt.id, clientKey, known: opened.ids, next, proofSeqs: params.proofSeqs });
    setSaving(false);
    if (!result.ok) {
      if (mayBeSaved(result.status) && !editing) setUncertain(true);
      return onScreen.current ? setError(result.message) : params.onNotice(result.message);
    }
    receiveDebt(result.data.debt);
    if (!editing) attach(writtenMovement(result.data.debt, opened.ids, next)?.seq);
    if (onScreen.current) params.onSaved();
  };

  return {
    amount,
    setAmount: touch(setAmount),
    day,
    setDay: touch(setDay),
    note,
    setNote: touch(setNote),
    cents: next.cents,
    /** What is wrong now: the last refusal, or an amount that does not fit while it is typed. */
    problem: error || (next.cents > 0 && !verdict.ok ? verdict.message : ''),
    setError,
    leftAfter,
    saving,
    save,
  };
}

export type MovementForm = ReturnType<typeof useMovementForm>;
