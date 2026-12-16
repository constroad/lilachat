import type { ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import type { Debt } from '@lilachat/shared';
import { FormCard, FormStack } from '../../ui/form/FormCard';
import { AmountField, DayField, NoteField } from './DebtFields';
import { SubmitOnEnter } from './DebtParts';
import type { MovementForm } from './useMovementForm';

/** The form of a payment, a loan or a correction: the amount, big, and the rest in one card. */
export function MovementFields(props: { testId: string; debt: Debt; form: MovementForm; problemId: string; label: string; /** Under the amount: «Cuota» and «Todo». */ chips?: ReactNode; proofs?: ReactNode }) {
  const { form } = props;
  return (
    <form data-testid={props.testId} onSubmit={(event) => { event.preventDefault(); void form.save(); }}>
      <FormStack>
        <div className="flex flex-col items-center gap-3 pb-1 pt-2">
          <AmountField label={props.label} value={form.amount} currency={props.debt.currency} invalid={Boolean(form.problem)} errorId={form.problem ? props.problemId : undefined} autoFocus onChange={form.setAmount} />
          {props.chips}
        </div>
        <FormCard>
          <DayField label="Fecha" Icon={CalendarDays} value={form.day} onChange={form.setDay} />
          {props.proofs}
          <NoteField value={form.note} onChange={form.setNote} />
        </FormCard>
      </FormStack>
      <SubmitOnEnter />
    </form>
  );
}
