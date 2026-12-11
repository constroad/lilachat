import { useEffect, useId, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { checkDebtMovement, MAX_DEBT_PERSON, parseDebtMoney, type DebtCheck, type DebtCurrency, type DebtDirection } from '@lilachat/shared';
import { todayKey } from './debtFormat';
import { AmountField, DayField, FormProblem } from './DebtFields';
import { DebtAvatar, DebtDialog, FIELD, KICKER, PRIMARY_BUTTON, TwoWay } from './DebtParts';
import { receiveDebt } from './debtStore';
import { createDebt } from './debtsApi';
import { checkDraft, draftOf, PlanFields, planOf, type PlanDraft } from './PlanFields';
import { ProofPicker } from './ProofPicker';
import { sendProofs, useProofFiles } from './useProofFiles';
import { startsOnField } from './useReturnFocus';

type Draft = { person: string; direction: DebtDirection; currency: DebtCurrency; amount: string; day: string };

const DIRECTIONS = [{ value: 'owe', label: 'Me prestaron' }, { value: 'owed', label: 'Yo presté' }] as const;
const CURRENCIES: readonly { value: DebtCurrency; label: string }[] = [{ value: 'PEN', label: 'S/' }, { value: 'USD', label: 'US$' }];

const loanOf = (draft: Draft) => ({ kind: 'loan' as const, cents: parseDebtMoney(draft.amount) ?? 0, day: draft.day });

/** Everything the server will check, in the order of the form. */
export function checkNewDebt(draft: Draft, plan: PlanDraft): DebtCheck {
  if (!draft.person.trim()) return { ok: false, message: 'Escribe con quién es la deuda.' };
  const loan = checkDebtMovement({ movements: [], currency: draft.currency, next: loanOf(draft) });
  return loan.ok ? checkDraft(plan) : loan;
}

type SaveParams = { jwt: string; files: readonly File[]; onCreated: (chatId: string) => void; /** A failure after the form was closed. */ onNotice: (text: string) => void };

function useNewDebt({ jwt, files, onCreated, onNotice }: SaveParams) {
  const [draft, setDraft] = useState<Draft>(() => ({ person: '', direction: 'owe', currency: 'PEN', amount: '', day: todayKey() }));
  const [plan, setPlan] = useState<PlanDraft>(() => ({ ...draftOf(undefined, true, todayKey()), monthly: true }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // One key per opened form: a retry never leaves two debts.
  const [clientKey] = useState(() => crypto.randomUUID());
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);
  const change = (next: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...next }));
    setError('');
  };
  const changePlan = (next: PlanDraft) => {
    setPlan(next);
    setError('');
  };
  const save = async () => {
    if (saving) return;
    const verdict = checkNewDebt(draft, plan);
    if (!verdict.ok) return setError(verdict.message);
    setSaving(true);
    setError('');
    const { cents, day } = loanOf(draft);
    const { person, direction, currency } = draft;
    const result = await createDebt(jwt, { clientKey, person: person.trim(), direction, currency, cents, day, plan: planOf(plan), remind: plan.monthly && plan.remind });
    setSaving(false);
    if (!result.ok) return onScreen.current ? setError(result.message) : onNotice(result.message);
    const { debt } = result.data;
    receiveDebt(debt);
    sendProofs({ jwt, chatId: debt.chatId, seq: debt.movements[0]?.seq, files });
    if (onScreen.current) onCreated(debt.chatId);
  };
  return { draft, change, plan, changePlan, error, saving, save };
}

type NewDebtForm = ReturnType<typeof useNewDebt>;

function PersonField({ form }: { form: NewDebtForm }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-semibold text-on-surface-variant">¿Quién?</span>
      <span className={`${FIELD} flex h-14 items-center gap-2.5 px-2 focus-within:border-primary`}>
        <DebtAvatar person={form.draft.person} />
        <input data-testid="persona-deuda" autoFocus={startsOnField()} autoComplete="off" maxLength={MAX_DEBT_PERSON} placeholder="Nombre" value={form.draft.person} onChange={(event) => form.change({ person: event.target.value })} className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none" />
      </span>
    </label>
  );
}

function CurrencyPicker({ form }: { form: NewDebtForm }) {
  return (
    <div role="radiogroup" aria-label="Moneda" className="flex shrink-0 rounded-lg border border-outline/25 p-0.5">
      {CURRENCIES.map(({ value, label }) => {
        const chosen = form.draft.currency === value;
        return (
          <button key={value} type="button" role="radio" aria-checked={chosen} data-testid={`moneda-${value}`} onClick={() => form.change({ currency: value })} className={`min-h-[44px] min-w-[44px] rounded-md px-2 text-[12px] font-semibold ${chosen ? 'bg-primary/15 text-primary' : 'text-on-surface-variant hover:bg-background'}`}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** «Nueva deuda» (design du-02). Saving it opens its chat; its proof follows by the file queue. */
export function NewDebtDialog({ jwt, onClose, onCreated, onNotice }: Omit<SaveParams, 'files'> & { onClose: () => void }) {
  const proofs = useProofFiles();
  const form = useNewDebt({ jwt, files: proofs.files, onCreated, onNotice });
  const problemId = useId();
  const { draft, plan } = form;
  const loan = loanOf(draft);
  const footer = (
    <>
      <FormProblem id={problemId}>{form.error}</FormProblem>
      <button type="button" data-testid="btn-guardar-deuda" disabled={form.saving} onClick={() => void form.save()} className={`${PRIMARY_BUTTON} min-h-[56px] text-[16px] font-bold`}>
        {form.saving ? 'Guardando…' : 'Guardar deuda'}
      </button>
    </>
  );
  return (
    <DebtDialog title="Nueva deuda" onClose={onClose} footer={footer}>
      <form data-testid="form-nueva-deuda" className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void form.save(); }}>
        <TwoWay label="Quién prestó" testId="sentido" value={draft.direction} options={DIRECTIONS} onChange={(direction) => form.change({ direction })} />
        <PersonField form={form} />
        <div>
          <span className="mb-1 block text-[12px] font-semibold text-on-surface-variant">¿Cuánto?</span>
          <AmountField label="¿Cuánto?" value={draft.amount} currency={draft.currency} invalid={Boolean(form.error) && loan.cents === 0} errorId={form.error ? problemId : undefined} onChange={(amount) => form.change({ amount })}>
            <CurrencyPicker form={form} />
          </AmountField>
        </div>
        <DayField label="¿Cuándo?" value={draft.day} today={todayKey()} onChange={(day) => form.change({ day })} />
        <section>
          <h3 className={KICKER}>{draft.direction === 'owe' ? 'Cómo lo devuelvo' : 'Cómo me lo devuelve'}</h3>
          <PlanFields draft={plan} currency={draft.currency} direction={draft.direction} movements={loan.cents > 0 ? [{ id: '', ...loan }] : []} loanDay={draft.day || todayKey()} onChange={form.changePlan} />
        </section>
        <ProofPicker proofs={proofs} asRow />
        <p className="flex items-center gap-2 text-[13px] text-on-surface-variant"><Lock size={14} className="shrink-0" /> Solo tú ves esta deuda.</p>
        <button type="submit" hidden tabIndex={-1} aria-hidden />
      </form>
    </DebtDialog>
  );
}
