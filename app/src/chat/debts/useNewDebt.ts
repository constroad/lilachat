import { useState } from 'react';
import { Keyboard } from 'react-native';
import * as Crypto from 'expo-crypto';
import { limaDayKey, parseDebtMoney, type Debt, type DebtCurrency, type DebtDirection } from '@lilachat/shared';
import { createDebt } from './debtsApi';
import { checkNewDebt, type NewDebtErrors, type ProofFile } from './debtForm';
import { planOfDraft } from './debtLabels';
import { keepDebt } from './debtStore';
import { queueProofs } from './queueProofs';
import { problemOf } from './useMovementForm';
import { usePlanForm } from './usePlanForm';

/** As they are on the screen. */
const FIELD_ORDER = ['amount', 'person', 'day', 'plan'] as const;

/** What is being written in «Nueva deuda». One key per opening: a retry after a lost answer does not create a second debt. */
export function useNewDebt(params: { jwt: string; onCreated: (debt: Debt) => void }) {
  const [opened] = useState(() => ({ today: limaDayKey(new Date()), clientKey: Crypto.randomUUID() }));
  const [direction, setDirection] = useState<DebtDirection>('owe');
  const [currency, setCurrency] = useState<DebtCurrency>('PEN');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState(opened.today);
  const [files, setFiles] = useState<ProofFile[]>([]);
  const plan = usePlanForm({ remind: true, monthly: true });
  const [errors, setErrors] = useState<NewDebtErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const cents = parseDebtMoney(amount);

  /** Answers the first field that stops it, to show it. */
  const save = async (): Promise<keyof NewDebtErrors | null> => {
    if (saving) return null;
    const found = checkNewDebt({ person, currency, cents, day, note: '', plan: plan.monthly ? plan.draft : null });
    setErrors(found);
    setProblem(null);
    const wrong = FIELD_ORDER.find((field) => found[field]);
    if (wrong) return wrong;
    if (cents === null) return 'amount';
    Keyboard.dismiss();
    setSaving(true);
    const reply = await createDebt(params.jwt, { clientKey: opened.clientKey, person: person.trim(), direction, currency, cents, day, note: '', ...(plan.monthly ? { plan: planOfDraft(plan.draft) } : {}), remind: plan.monthly && plan.remind });
    setSaving(false);
    if (!reply.ok) {
      setProblem(problemOf(reply));
      return null;
    }
    const { debt } = reply.data;
    keepDebt(debt);
    void queueProofs(debt.chatId, files, debt.movements[0]?.seq);
    params.onCreated(debt);
    return null;
  };
  /** A field being corrected drops its own error. */
  const clearing = <Value,>(field: keyof NewDebtErrors, set: (value: Value) => void) => (value: Value) => {
    setErrors(({ [field]: _fixed, ...rest }) => rest);
    set(value);
  };
  const dirty = Boolean(person.trim() || amount || files.length);
  /** «Guardar deuda» stays off; anything else that is wrong is said on its field. */
  const incomplete = !person.trim() || !amount.trim();
  return { incomplete, today: opened.today, direction, setDirection, currency, setCurrency, person, setPerson: clearing('person', setPerson), amount, setAmount: clearing('amount', setAmount), cents, day, setDay: clearing('day', setDay), files, setFiles, plan, errors, problem, saving, save, dirty };
}

export type NewDebtForm = ReturnType<typeof useNewDebt>;
