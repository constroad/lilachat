import { useId, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { checkDebtRemoval, debtDayLabel, debtMoney, type Debt, type DebtMovement } from '@lilachat/shared';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { todayKey } from './debtFormat';
import { AmountField, DayField, FormProblem, NoteField } from './DebtFields';
import { DebtDialog, PRIMARY_BUTTON } from './DebtParts';
import { receiveDebt } from './debtStore';
import { deleteMovement } from './debtsApi';
import { ProofPicker } from './ProofPicker';
import { useMovementForm, type MovementForm } from './useMovementForm';
import { useProofFiles } from './useProofFiles';

type Common = { debt: Debt; jwt: string; onClose: () => void; onSaved: () => void; onNotice: (text: string) => void };

/** «Me prestó más», or «Le presté más» when they owe me. */
export const lendMoreLabel = (debt: Pick<Debt, 'direction'>): string => (debt.direction === 'owe' ? 'Me prestó más' : 'Le presté más');

function MovementFields({ debt, form, problemId, label }: { debt: Debt; form: MovementForm; problemId: string; label: string }) {
  return (
    <>
      <AmountField label={label} value={form.amount} currency={debt.currency} invalid={Boolean(form.problem)} errorId={form.problem ? problemId : undefined} autoFocus onChange={form.setAmount} />
      <DayField label="Fecha" value={form.day} today={todayKey()} onChange={form.setDay} />
      <NoteField value={form.note} onChange={form.setNote} />
    </>
  );
}

/** Another loan on the same debt. */
export function LendMoreDialog({ debt, jwt, onClose, onSaved, onNotice }: Common) {
  const proofs = useProofFiles();
  const form = useMovementForm({ debt, jwt, kind: 'loan', files: proofs.files, onSaved, onNotice });
  const problemId = useId();
  const footer = (
    <>
      <FormProblem id={problemId}>{form.problem}</FormProblem>
      <button type="button" data-testid="btn-guardar-prestamo" disabled={form.saving} onClick={() => void form.save()} className={PRIMARY_BUTTON}>
        {form.saving ? 'Guardando…' : 'Guardar préstamo'}
      </button>
    </>
  );
  return (
    <DebtDialog title={lendMoreLabel(debt)} subtitle={debt.person} onClose={onClose} footer={footer}>
      <form data-testid="form-prestamo" className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void form.save(); }}>
        <MovementFields debt={debt} form={form} problemId={problemId} label="Monto del préstamo" />
        <ProofPicker proofs={proofs} />
        <button type="submit" hidden tabIndex={-1} aria-hidden />
      </form>
    </DebtDialog>
  );
}

/** Deleting asks first; a loan with payments over it is refused with the engine's reason. */
function useMovementRemoval({ debt, jwt, onSaved }: Common, movement: DebtMovement, onProblem: (text: string) => void) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const ask = () => {
    const verdict = checkDebtRemoval(debt.movements, movement.id);
    if (verdict.ok) setAsking(true);
    else onProblem(verdict.message);
  };
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    const result = await deleteMovement(jwt, debt.id, movement.id);
    setBusy(false);
    setAsking(false);
    if (!result.ok) return onProblem(result.message);
    receiveDebt(result.data.debt);
    onSaved();
  };
  return { asking, busy, ask, confirm, cancel: () => setAsking(false) };
}

/** A movement opened from «Movimientos»: its amount, day and note are corrected, or it is deleted. */
export function EditMovementDialog(props: Common & { movement: DebtMovement }) {
  const { debt, jwt, movement, onClose, onSaved, onNotice } = props;
  const form = useMovementForm({ debt, jwt, kind: movement.kind, editing: movement, files: [], onSaved, onNotice });
  const removal = useMovementRemoval(props, movement, form.setError);
  const problemId = useId();
  const what = movement.kind === 'payment' ? 'pago' : 'préstamo';
  const footer = (
    <>
      <FormProblem id={problemId}>{form.problem}</FormProblem>
      <div className="flex items-center gap-2">
        <button type="button" data-testid="btn-borrar-movimiento" aria-label={`Borrar el ${what}`} title="Borrar" onClick={removal.ask} className="grid h-12 w-12 shrink-0 place-items-center rounded-card text-error hover:bg-error/10">
          <Trash2 size={18} />
        </button>
        <button type="button" data-testid="btn-guardar-movimiento" disabled={form.saving} onClick={() => void form.save()} className={PRIMARY_BUTTON}>
          {form.saving ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
    </>
  );
  return (
    <DebtDialog title={`Corregir ${what}`} subtitle={debt.person} onClose={onClose} footer={footer}>
      <form data-testid="form-movimiento" className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void form.save(); }}>
        <MovementFields debt={debt} form={form} problemId={problemId} label={`Monto del ${what}`} />
        <button type="submit" hidden tabIndex={-1} aria-hidden />
      </form>
      {removal.asking ? (
        <ConfirmDialog title={`¿Borrar este ${what}?`} text={`${debtMoney(movement.cents, debt.currency)} del ${debtDayLabel(movement.day, todayKey())}. Lo que falta se vuelve a calcular. No se puede deshacer.`} confirmLabel="Borrar" busy={removal.busy} onConfirm={() => void removal.confirm()} onCancel={removal.cancel} />
      ) : null}
    </DebtDialog>
  );
}
