import { useState } from 'react';
import { Keyboard } from 'react-native';
import * as Crypto from 'expo-crypto';
import { checkDebtMovement, limaDayKey, parseDebtMoney, type Debt, type DebtMovement, type DebtMovementKind } from '@lilachat/shared';
import { editMovement, type DebtReply } from './debtsApi';
import { amountText, startingCents, type ProofFile } from './debtForm';
import { keepDebt } from './debtStore';
import type { PickedMessage } from './ProofField';
import { queueProofs } from './queueProofs';
import { writeMovement } from './writeMovement';

/** What the sheet opens for: a new payment or loan (with files already in the chat as its proof), or a movement to correct. */
export type MovementRequest = { kind: DebtMovementKind; editing?: DebtMovement; picked?: readonly PickedMessage[] };

/** One line, with everything typed still there. */
const KEPT = 'Sin conexión. Lo que escribiste sigue aquí: inténtalo otra vez.';
const FAILED = 'No se pudo guardar. Inténtalo otra vez.';
export const problemOf = (reply: Extract<DebtReply, { ok: false }>): string => (reply.status === undefined ? KEPT : (reply.message ?? FAILED));

function startOf(debt: Debt, request: MovementRequest, today: string) {
  const { editing, kind } = request;
  if (editing) return { amount: amountText(editing.cents), day: editing.day, note: editing.note ?? '' };
  return { amount: kind === 'payment' ? amountText(startingCents(debt, today)) : '', day: today, note: '' };
}

/**
 * What is being written in «Registrar pago», «Me prestó más» or a correction.
 * It reads the debt as it was on opening: an answer that arrives meanwhile does
 * not move the amounts under the finger, and the server checks again anyway.
 */
export function useMovementForm(params: { debt: Debt; jwt: string; request: MovementRequest; onSaved: () => void }) {
  const { jwt, request, onSaved } = params;
  const [opened] = useState(() => {
    const today = limaDayKey(new Date());
    return { debt: params.debt, today, clientKey: Crypto.randomUUID(), start: startOf(params.debt, request, today) };
  });
  const { debt, today, clientKey, start } = opened;
  const [amount, setAmountText] = useState(start.amount);
  const [day, setDay] = useState(start.day);
  const [note, setNote] = useState(start.note);
  const [files, setFiles] = useState<ProofFile[]>([]);
  const [picked, setPicked] = useState<readonly PickedMessage[]>(request.picked ?? []);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const cents = parseDebtMoney(amount);

  const setAmount = (text: string) => {
    setProblem(null);
    setAmountText(text);
  };
  const write = async (values: { cents: number; day: string; note: string }): Promise<DebtReply> => {
    if (request.editing) return editMovement(jwt, debt.id, request.editing.id, values);
    const reply = await writeMovement(jwt, debt, { ...values, clientKey, kind: request.kind, ...(picked.length ? { proofSeqs: picked.map((one) => one.seq) } : {}) });
    if (reply.ok) void queueProofs(debt.chatId, files, reply.cardSeq);
    return reply;
  };
  const save = async () => {
    if (saving) return;
    const values = { cents: cents ?? 0, day, note: note.trim() };
    const checked = checkDebtMovement({ movements: debt.movements, currency: debt.currency, next: { kind: request.kind, ...values }, replacingId: request.editing?.id });
    if (!checked.ok) return setProblem(checked.message);
    Keyboard.dismiss();
    setProblem(null);
    setSaving(true);
    const reply = await write(values);
    setSaving(false);
    if (!reply.ok) return setProblem(problemOf(reply));
    keepDebt(reply.data.debt);
    onSaved();
  };
  const dirty = amount !== start.amount || day !== start.day || note !== start.note || files.length > 0;
  return { debt, today, amount, setAmount, cents, day, setDay, note, setNote, files, setFiles, picked, dropPicked: (seq: number) => setPicked((all) => all.filter((one) => one.seq !== seq)), problem, setProblem, saving, setSaving, save, dirty };
}

export type MovementForm = ReturnType<typeof useMovementForm>;
