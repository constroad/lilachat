import { useId } from 'react';
import { debtAfterLine, debtFormSubtitle, debtMoney, debtSummary, type Debt, type DebtProof } from '@lilachat/shared';
import { ChoicePills, Cta } from '../../ui/form/FormActions';
import { FormHint } from '../../ui/form/FormCard';
import { amountText, todayKey } from './debtFormat';
import { FormProblem } from './DebtFields';
import { DebtDialog } from './DebtParts';
import { MovementFields } from './MovementFields';
import { ProofPicker } from './ProofPicker';
import { useMovementForm, type MovementForm } from './useMovementForm';
import { useProofFiles } from './useProofFiles';

type Props = { debt: Debt; jwt: string; /** A file of the chat chosen with «Registrar como pago». */ proof?: DebtProof; onClose: () => void; onSaved: () => void; onNotice: (text: string) => void };

function AmountChips({ debt, form }: { debt: Debt; form: MovementForm }) {
  const summary = debtSummary(debt, todayKey());
  const due = summary.nextDue?.cents;
  const chips = [
    ...(due && due < summary.leftCents ? [{ id: 'cuota', label: `Cuota ${debtMoney(due, debt.currency)}`, cents: due }] : []),
    { id: 'todo', label: 'Todo', cents: summary.leftCents },
  ];
  return (
    <ChoicePills
      tone="tint"
      on="ground"
      label="Cuánto pagar"
      choices={chips.map((chip) => ({ key: chip.id, label: chip.label, testId: `chip-${chip.id}` }))}
      selected={chips.filter((chip) => chip.cents === form.cents).map((chip) => chip.id)}
      onPress={(id) => form.setAmount(amountText(chips.find((chip) => chip.id === id)?.cents ?? 0))}
    />
  );
}

/**
 * «Registrar pago» (prototype `SHEETS.pago`): the amount starts at what the
 * instalment still asks for. The money goes first and its proofs follow by the
 * chat's file queue; when it fails nothing typed is lost.
 */
export function PaymentDialog({ debt, jwt, proof, onClose, onSaved, onNotice }: Props) {
  const proofs = useProofFiles();
  const form = useMovementForm({ debt, jwt, kind: 'payment', files: proofs.files, proofSeqs: proof ? [proof.seq] : undefined, onSaved, onNotice });
  const problemId = useId();
  const footer = (
    <>
      <FormProblem id={problemId}>{form.problem}</FormProblem>
      {form.leftAfter === null ? null : <div role="status" className="mb-1.5"><FormHint testId="despues-del-pago">{debtAfterLine(debt, 'payment', form.leftAfter)}</FormHint></div>}
      <Cta testId="btn-guardar-pago" busy={form.saving} onClick={() => void form.save()}>{form.saving ? 'Guardando…' : 'Guardar pago'}</Cta>
    </>
  );
  return (
    <DebtDialog title="Registrar pago" subtitle={debtFormSubtitle(debt, 'payment')} onClose={onClose} footer={footer}>
      <MovementFields testId="form-pago" debt={debt} form={form} problemId={problemId} label="Monto del pago" chips={<AmountChips debt={debt} form={form} />} proofs={<ProofPicker look="row" proofs={proofs} fromChat={proof} />} />
    </DebtDialog>
  );
}
