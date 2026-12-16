import { useState } from 'react';
import { View } from 'react-native';
import { CalendarDays } from 'lucide-react-native';
import { checkDebtRemoval, debtLongDay, type Debt } from '@lilachat/shared';
import { ChoicePills, Cta, TextLink } from '../../ui/form/FormActions';
import { FormCard, FormError, FormHint } from '../../ui/form/FormCard';
import { AmountField, DayRow, NoteField } from './DebtFields';
import { DebtProofs } from './DebtProofs';
import { removeMovement } from './debtsApi';
import { DebtSheet } from './DebtSheet';
import { afterMovementLine, amountText, quickAmounts, sheetTexts, type QuickAmount } from './debtForm';
import { keepDebt } from './debtStore';
import { ProofField } from './ProofField';
import { problemOf, useMovementForm, type MovementForm, type MovementRequest } from './useMovementForm';
import { Alert } from '../../ui/ask/alert';

const QUICK_TEST_ID: Record<QuickAmount['id'], string> = { instalment: 'deuda-monto-cuota', all: 'deuda-monto-todo' };

/**
 * «Registrar pago» (prototype `SHEETS.pago`), «Me prestó más» and the correction of a movement: the
 * same sheet. Mounted on every opening, so each opening has its own key and a retry never writes twice.
 */
export function MovementSheet(props: { debt: Debt; jwt: string; request: MovementRequest; onClose: () => void; onSaved?: () => void }) {
  const { request, onClose, onSaved } = props;
  const editing = request.editing;
  const form = useMovementForm({ debt: props.debt, jwt: props.jwt, request, onSaved: () => (onSaved ?? onClose)() });
  const texts = sheetTexts(form.debt, request.kind, Boolean(editing));
  // A sheet dragged down whose closing is refused starts again in its place; what was typed lives out here.
  const [entry, setEntry] = useState(0);
  const askToClose = () => {
    if (form.saving) return setEntry((count) => count + 1);
    if (!form.dirty) return onClose();
    Alert.alert('¿Descartar lo que escribiste?', undefined, [{ text: 'Seguir', style: 'cancel', onPress: () => setEntry((count) => count + 1) }, { text: 'Descartar', style: 'destructive', onPress: onClose }], { cancelable: false });
  };
  const after = editing ? null : afterMovementLine(form.debt, { kind: request.kind, cents: form.cents });
  const footer = (
    <>
      <FormError centered testID="deuda-error" text={form.problem} />
      {after ? <FormHint testID="deuda-despues" text={after} /> : null}
      <Cta testID="deuda-guardar" label={form.saving ? 'Guardando…' : texts.save} busy={form.saving} onPress={() => void form.save()} />
      {editing ? <RemoveButton form={form} jwt={props.jwt} movementId={editing.id} onRemoved={onSaved ?? onClose} /> : null}
    </>
  );
  return (
    <DebtSheet key={entry} testID="hoja-movimiento" title={texts.title} subtitle={texts.subtitle} footer={footer} onClose={askToClose}>
      <View className="items-center gap-3 pb-1 pt-2">
        <AmountField testID="deuda-monto" value={form.amount} currency={form.debt.currency} onChange={form.setAmount} />
        {request.kind === 'payment' && !editing ? <QuickAmounts form={form} /> : null}
      </View>
      <FormCard>
        <DayRow label="Fecha" Icon={CalendarDays} testID="deuda-fecha" day={form.day} today={form.today} onChange={form.setDay} />
        {editing ? null : <ProofField look="row" files={form.files} picked={form.picked} onFiles={form.setFiles} onRemovePicked={form.dropPicked} />}
        <NoteField testID="deuda-nota" value={form.note} onChange={form.setNote} />
      </FormCard>
      {editing?.proofs?.length ? <View className="rounded-[26px] bg-surface p-3"><DebtProofs proofs={editing.proofs} when={debtLongDay(editing.day, form.today)} /></View> : null}
    </DebtSheet>
  );
}

/** «Cuota S/ 600.00» and «Todo»: the one that matches what is written is on. */
function QuickAmounts({ form }: { form: MovementForm }) {
  const quick = quickAmounts(form.debt, form.today);
  return (
    <ChoicePills
      tone="tint"
      on="ground"
      choices={quick.map((one) => ({ key: one.id, label: one.label, testID: QUICK_TEST_ID[one.id] }))}
      selected={quick.filter((one) => one.cents === form.cents).map((one) => one.id)}
      onPress={(id) => form.setAmount(amountText(quick.find((one) => one.id === id)?.cents ?? 0))}
    />
  );
}

/** Deleting asks first; the loan that holds the debt says why it cannot go. */
function RemoveButton(props: { form: MovementForm; jwt: string; movementId: string; onRemoved: () => void }) {
  const { form, movementId } = props;
  const remove = async () => {
    form.setSaving(true);
    const reply = await removeMovement(props.jwt, form.debt.id, movementId);
    form.setSaving(false);
    if (!reply.ok) return form.setProblem(problemOf(reply));
    keepDebt(reply.data.debt);
    props.onRemoved();
  };
  const ask = () => {
    const checked = checkDebtRemoval(form.debt.movements, movementId);
    if (!checked.ok) return form.setProblem(checked.message);
    Alert.alert('¿Borrar este movimiento?', 'La deuda se vuelve a calcular sin él.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: () => void remove() }]);
  };
  return <TextLink testID="deuda-borrar" label="Borrar movimiento" tone="danger" disabled={form.saving} onPress={ask} />;
}
