import { useId, useState } from 'react';
import { checkDebtRemoval, debtAfterLine, debtFormSubtitle, debtLongDay, debtMoney, type Debt, type DebtMovement } from '@lilachat/shared';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Cta, TextLink } from '../../ui/form/FormActions';
import { FormHint } from '../../ui/form/FormCard';
import { todayKey } from './debtFormat';
import { FormProblem } from './DebtFields';
import { DebtDialog } from './DebtParts';
import { receiveDebt } from './debtStore';
import { deleteMovement } from './debtsApi';
import { MovementFields } from './MovementFields';
import { ProofPicker } from './ProofPicker';
import { useMovementForm } from './useMovementForm';
import { useProofFiles } from './useProofFiles';

type Common = { debt: Debt; jwt: string; onClose: () => void; onSaved: () => void; onNotice: (text: string) => void };

/** «Me prestó más», or «Le presté más» when they owe me. */
export const lendMoreLabel = (debt: Pick<Debt, 'direction'>): string => (debt.direction === 'owe' ? 'Me prestó más' : 'Le presté más');

/** Another loan on the same debt. */
export function LendMoreDialog({ debt, jwt, onClose, onSaved, onNotice }: Common) {
  const proofs = useProofFiles();
  const form = useMovementForm({ debt, jwt, kind: 'loan', files: proofs.files, onSaved, onNotice });
  const problemId = useId();
  const footer = (
    <>
      <FormProblem id={problemId}>{form.problem}</FormProblem>
      {form.leftAfter === null ? null : <div role="status" className="mb-1.5"><FormHint testId="despues-del-prestamo">{debtAfterLine(debt, 'loan', form.leftAfter)}</FormHint></div>}
      <Cta testId="btn-guardar-prestamo" busy={form.saving} onClick={() => void form.save()}>{form.saving ? 'Guardando…' : 'Guardar préstamo'}</Cta>
    </>
  );
  return (
    <DebtDialog title={lendMoreLabel(debt)} subtitle={debtFormSubtitle(debt, 'loan')} onClose={onClose} footer={footer}>
      <MovementFields testId="form-prestamo" debt={debt} form={form} problemId={problemId} label="Monto del préstamo" proofs={<ProofPicker look="row" proofs={proofs} />} />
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
      <Cta testId="btn-guardar-movimiento" busy={form.saving} onClick={() => void form.save()}>{form.saving ? 'Guardando…' : 'Guardar cambios'}</Cta>
      <TextLink testId="btn-borrar-movimiento" tone="danger" disabled={form.saving} onClick={removal.ask} className="mt-1 w-full">{`Borrar ${what}`}</TextLink>
    </>
  );
  return (
    <DebtDialog title={`Corregir ${what}`} subtitle={debtFormSubtitle(debt, movement.kind)} onClose={onClose} footer={footer}>
      <MovementFields testId="form-movimiento" debt={debt} form={form} problemId={problemId} label={`Monto del ${what}`} />
      {removal.asking ? (
        <ConfirmDialog title={`¿Borrar este ${what}?`} text={`${debtMoney(movement.cents, debt.currency)} del ${debtLongDay(movement.day, todayKey())}. Lo que falta se vuelve a calcular. No se puede deshacer.`} confirmLabel="Borrar" busy={removal.busy} onConfirm={() => void removal.confirm()} onCancel={removal.cancel} />
      ) : null}
    </DebtDialog>
  );
}
