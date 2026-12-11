import { useState } from 'react';
import type { Debt } from '@lilachat/shared';
import { todayKey } from './debtFormat';
import { FormProblem } from './DebtFields';
import { DebtDialog, PRIMARY_BUTTON } from './DebtParts';
import { receiveDebt } from './debtStore';
import { updateDebt } from './debtsApi';
import { checkDraft, draftOf, PlanFields, planOf } from './PlanFields';

/** The instalment, its day, the first one and whether it rings: from the next payment of the summary, or «Cambiar» in «Movimientos». */
export function PlanDialog({ debt, jwt, onClose, onSaved }: { debt: Debt; jwt: string; onClose: () => void; onSaved: () => void }) {
  const loanDay = debt.movements.filter((one) => one.kind === 'loan').map((one) => one.day).sort()[0] ?? todayKey();
  const [draft, setDraft] = useState(() => draftOf(debt.plan, debt.remind, loanDay));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving) return;
    const verdict = checkDraft(draft);
    if (!verdict.ok) return setError(verdict.message);
    setSaving(true);
    const result = await updateDebt(jwt, debt.id, { plan: planOf(draft) ?? null, remind: draft.monthly && draft.remind });
    setSaving(false);
    if (!result.ok) return setError(result.message);
    receiveDebt(result.data.debt);
    onSaved();
  };
  const footer = (
    <>
      <FormProblem>{error}</FormProblem>
      <button type="button" data-testid="btn-guardar-cuota" disabled={saving} onClick={() => void save()} className={PRIMARY_BUTTON}>
        {saving ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </>
  );
  return (
    <DebtDialog title="Cuota y recordatorio" subtitle={debt.person} onClose={onClose} footer={footer}>
      <form data-testid="form-cuota" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <PlanFields draft={draft} currency={debt.currency} direction={debt.direction} movements={debt.movements} loanDay={loanDay} onChange={(next) => { setDraft(next); setError(''); }} />
        <button type="submit" hidden tabIndex={-1} aria-hidden />
      </form>
    </DebtDialog>
  );
}
