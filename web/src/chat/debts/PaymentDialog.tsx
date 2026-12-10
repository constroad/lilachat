import { useId } from 'react';
import { debtMoney, debtSummary, type Debt, type DebtProof } from '@lilachat/shared';
import { amountText, todayKey } from './debtFormat';
import { AmountField, DayField, FormProblem, NoteField } from './DebtFields';
import { DebtDialog, PRIMARY_BUTTON } from './DebtParts';
import { ProofPicker } from './ProofPicker';
import { useMovementForm, type MovementForm } from './useMovementForm';
import { useProofFiles } from './useProofFiles';

type Props = { debt: Debt; jwt: string; /** A file of the chat chosen with «Registrar como pago». */ proof?: DebtProof; onClose: () => void; onSaved: () => void; onNotice: (text: string) => void };

/** «A Luis · te faltan S/ 4,200.00», or the other way round when they owe me. */
function subtitleOf(debt: Debt, leftCents: number): string {
  const left = debtMoney(leftCents, debt.currency);
  return debt.direction === 'owe' ? `A ${debt.person} · te faltan ${left}` : `De ${debt.person} · le faltan ${left}`;
}

function AmountChips({ debt, form }: { debt: Debt; form: MovementForm }) {
  const summary = debtSummary(debt, todayKey());
  const due = summary.nextDue?.cents;
  const chips = [
    ...(due && due < summary.leftCents ? [{ id: 'cuota', label: 'Cuota', cents: due }] : []),
    { id: 'todo', label: 'Todo', cents: summary.leftCents },
  ];
  return (
    <div className="mb-5 mt-3 flex flex-wrap items-center justify-center gap-2.5">
      {chips.map((chip) => {
        const active = form.cents === chip.cents;
        return (
          <button key={chip.id} type="button" data-testid={`chip-${chip.id}`} aria-pressed={active} onClick={() => form.setAmount(amountText(chip.cents))} className={`min-h-[44px] rounded-full border px-4 text-[12px] font-semibold tabular-nums ${active ? 'border-primary bg-primary text-on-primary' : 'border-outline/25 bg-surface text-on-surface hover:bg-background'}`}>
            {chip.label} {debtMoney(chip.cents, debt.currency)}
          </button>
        );
      })}
    </div>
  );
}

/**
 * «Registrar pago» (design du-04): the amount starts at what the instalment
 * still asks for. The money goes first and its proofs follow by the chat's
 * file queue; when it fails nothing typed is lost.
 */
export function PaymentDialog({ debt, jwt, proof, onClose, onSaved, onNotice }: Props) {
  const proofs = useProofFiles();
  const form = useMovementForm({ debt, jwt, kind: 'payment', files: proofs.files, proofSeqs: proof ? [proof.seq] : undefined, onSaved, onNotice });
  const problemId = useId();
  const footer = (
    <>
      <FormProblem id={problemId}>{form.problem}</FormProblem>
      <button type="button" data-testid="btn-guardar-pago" disabled={form.saving} onClick={() => void form.save()} className={`${PRIMARY_BUTTON} min-h-[56px] text-[16px] font-bold`}>
        {form.saving ? 'Guardando…' : 'Guardar pago'}
      </button>
    </>
  );
  return (
    <DebtDialog title="Registrar pago" subtitle={subtitleOf(debt, debtSummary(debt, todayKey()).leftCents)} onClose={onClose} footer={footer}>
      <form data-testid="form-pago" onSubmit={(event) => { event.preventDefault(); void form.save(); }}>
        <AmountField label="Monto del pago" value={form.amount} currency={debt.currency} invalid={Boolean(form.problem)} errorId={form.problem ? problemId : undefined} autoFocus onChange={form.setAmount} />
        <AmountChips debt={debt} form={form} />
        <div className="flex flex-col gap-4">
          <DayField label="Fecha" value={form.day} today={todayKey()} onChange={form.setDay} />
          <ProofPicker proofs={proofs} fromChat={proof} />
          <NoteField value={form.note} onChange={form.setNote} />
          {form.leftAfter === null ? null : (
            <p data-testid="despues-del-pago" role="status" className="rounded-card border border-en-linea/30 bg-en-linea/10 px-3.5 py-2.5 text-center text-[14px] font-medium tabular-nums text-on-surface">
              {debt.direction === 'owe' ? 'Después de este pago te faltan' : 'Después de este pago le faltan'} {debtMoney(form.leftAfter, debt.currency)}
            </p>
          )}
        </div>
        {/* Enter in any field saves: an implicit submit needs a submit button in the form. */}
        <button type="submit" hidden tabIndex={-1} aria-hidden />
      </form>
    </DebtDialog>
  );
}
