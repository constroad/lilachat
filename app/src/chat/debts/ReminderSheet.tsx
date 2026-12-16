import { useState } from 'react';
import { Keyboard } from 'react-native';
import { limaDayKey, type Debt } from '@lilachat/shared';
import { Cta } from '../../ui/form/FormActions';
import { FormError } from '../../ui/form/FormCard';
import { updateDebt } from './debtsApi';
import { DebtSheet } from './DebtSheet';
import { keepDebt } from './debtStore';
import { PlanFields } from './PlanFields';
import { problemOf } from './useMovementForm';
import { usePlanForm } from './usePlanForm';

/** The instalment, its day, the first one and whether it rings: from the next payment of the summary, or «Cambiar» in «Movimientos». */
export function ReminderSheet(props: { debt: Debt; jwt: string; onClose: () => void }) {
  const { debt, onClose } = props;
  const today = limaDayKey(new Date());
  const form = usePlanForm({ plan: debt.plan, remind: debt.plan ? debt.remind : true, monthly: Boolean(debt.plan) });
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // When it ends is counted as if all of it had been lent the first day, as the engine does.
  const loans = debt.movements.filter((one) => one.kind === 'loan');
  const loan = { cents: loans.reduce((sum, one) => sum + one.cents, 0), day: loans.map((one) => one.day).sort()[0] ?? today };
  const save = async () => {
    const checked = form.check();
    if ('problem' in checked) return setProblem(checked.problem);
    Keyboard.dismiss();
    setProblem(null);
    setSaving(true);
    const reply = await updateDebt(props.jwt, debt.id, { plan: checked.plan, remind: Boolean(checked.plan) && form.remind });
    setSaving(false);
    if (!reply.ok) return setProblem(problemOf(reply));
    keepDebt(reply.data.debt);
    onClose();
  };
  const footer = (
    <>
      <FormError centered testID="deuda-error-recordatorio" text={problem} />
      <Cta testID="deuda-guardar-recordatorio" label={saving ? 'Guardando…' : 'Guardar cambios'} busy={saving} onPress={() => void save()} />
    </>
  );
  return (
    <DebtSheet testID="hoja-recordatorio-deuda" title="Cuota y recordatorio" subtitle={debt.person} footer={footer} onClose={onClose}>
      <PlanFields form={form} direction={debt.direction} currency={debt.currency} loan={loan} today={today} />
    </DebtSheet>
  );
}
