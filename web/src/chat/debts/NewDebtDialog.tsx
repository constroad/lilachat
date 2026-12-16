import { useEffect, useId, useRef, useState } from 'react';
import { CalendarDays, Lock, User } from 'lucide-react';
import { checkDebtMovement, MAX_DEBT_PERSON, parseDebtMoney, type DebtCheck, type DebtCurrency, type DebtDirection } from '@lilachat/shared';
import { ChoicePills, Cta, FillSegments, type Choice } from '../../ui/form/FormActions';
import { FormCard, FormHint, FormLabel, FormStack, FormText } from '../../ui/form/FormCard';
import { todayKey } from './debtFormat';
import { AmountField, DayField, FormProblem } from './DebtFields';
import { DebtDialog, SubmitOnEnter } from './DebtParts';
import { receiveDebt } from './debtStore';
import { createDebt } from './debtsApi';
import { checkDraft, draftOf, PlanFields, planOf, type PlanDraft } from './PlanFields';
import { ProofPicker } from './ProofPicker';
import { sendProofs, useProofFiles } from './useProofFiles';

type Draft = { person: string; direction: DebtDirection; currency: DebtCurrency; amount: string; day: string };

const DIRECTIONS: readonly Choice<DebtDirection>[] = [{ key: 'owe', label: 'Me prestaron', testId: 'sentido-owe' }, { key: 'owed', label: 'Yo presté', testId: 'sentido-owed' }];
const CURRENCIES: readonly Choice<DebtCurrency>[] = [{ key: 'PEN', label: 'S/', ariaLabel: 'Soles', testId: 'moneda-PEN' }, { key: 'USD', label: 'US$', ariaLabel: 'Dólares', testId: 'moneda-USD' }];

const loanOf = (draft: Draft) => ({ kind: 'loan' as const, cents: parseDebtMoney(draft.amount) ?? 0, day: draft.day });

/** Everything the server will check, in the order of the form. */
export function checkNewDebt(draft: Draft, plan: PlanDraft): DebtCheck {
  const amount = checkDebtMovement({ movements: [], currency: draft.currency, next: { ...loanOf(draft), day: todayKey() } });
  if (!amount.ok) return amount;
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

/** «Nueva deuda» (prototype `dnueva`): the amount first and big, the rest in rows. Saving it opens its chat; its proof follows by the file queue. */
export function NewDebtDialog({ jwt, onClose, onCreated, onNotice }: Omit<SaveParams, 'files'> & { onClose: () => void }) {
  const proofs = useProofFiles();
  const form = useNewDebt({ jwt, files: proofs.files, onCreated, onNotice });
  const problemId = useId();
  const { draft, plan } = form;
  const loan = loanOf(draft);
  const owe = draft.direction === 'owe';
  const incomplete = !draft.amount.trim() || !draft.person.trim();
  const footer = (
    <>
      <FormProblem id={problemId}>{form.error}</FormProblem>
      <Cta testId="btn-guardar-deuda" disabled={incomplete} busy={form.saving} onClick={() => void form.save()}>{form.saving ? 'Guardando…' : 'Guardar deuda'}</Cta>
    </>
  );
  return (
    <DebtDialog look="page" title="Nueva deuda" onClose={onClose} footer={footer}>
      <form data-testid="form-nueva-deuda" onSubmit={(event) => { event.preventDefault(); void form.save(); }}>
        <FormStack>
          <FillSegments choices={DIRECTIONS} value={draft.direction} onChange={(direction) => form.change({ direction })} />
          <div className="flex flex-col items-center gap-3 py-2">
            <AmountField label="¿Cuánto?" value={draft.amount} currency={draft.currency} invalid={Boolean(form.error) && loan.cents === 0} errorId={form.error ? problemId : undefined} autoFocus onChange={(amount) => form.change({ amount })} />
            <ChoicePills tone="tint" on="ground" label="Moneda" choices={CURRENCIES} selected={[draft.currency]} onPress={(currency) => form.change({ currency })} />
          </div>
          <FormCard>
            <FormText Icon={User} testId="persona-deuda" autoComplete="off" maxLength={MAX_DEBT_PERSON} placeholder={owe ? '¿Quién te prestó?' : '¿A quién le prestaste?'} value={draft.person} onChange={(event) => form.change({ person: event.target.value })} />
            <DayField label="¿Cuándo?" Icon={CalendarDays} value={draft.day} onChange={(day) => form.change({ day })} />
          </FormCard>
          <FormLabel>{owe ? 'Cómo lo devuelvo' : 'Cómo me lo devuelve'}</FormLabel>
          <PlanFields draft={plan} currency={draft.currency} direction={draft.direction} movements={loan.cents > 0 ? [{ id: '', ...loan }] : []} loanDay={draft.day || todayKey()} onChange={form.changePlan} />
          <FormLabel>Comprobante</FormLabel>
          <ProofPicker look="card" proofs={proofs} />
          <FormHint Icon={Lock}>Solo tú ves esta deuda</FormHint>
        </FormStack>
        <SubmitOnEnter />
      </form>
    </DebtDialog>
  );
}
