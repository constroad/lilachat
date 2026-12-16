import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { checkDebtRemoval, debtDayLabel, type Debt } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { AmountField, DayRow, DebtButton, ErrorText, NoteField, TABULAR } from './DebtFields';
import { COLUMN } from './DebtScreen';
import { DebtProofs } from './DebtProofs';
import { removeMovement } from './debtsApi';
import { afterMovementLine, amountText, quickAmounts, sheetTexts } from './debtForm';
import { keepDebt } from './debtStore';
import { ProofField } from './ProofField';
import { problemOf, useMovementForm, type MovementForm, type MovementRequest } from './useMovementForm';
import { useRevealFocused } from './useRevealFocused';
import { Alert } from '../../ui/ask/alert';

/** The sheet never reaches the very top: the chat behind stays in sight. */
const MAX_HEIGHT = '92%';

/**
 * «Registrar pago» (design du-04), «Me prestó más» and the correction of a
 * movement: the same sheet. Mounted on every opening, so each opening has its
 * own key and a retry never writes twice.
 */
export function MovementSheet(props: { debt: Debt; jwt: string; request: MovementRequest; onClose: () => void; onSaved?: () => void }) {
  const { request, onClose, onSaved } = props;
  const editing = request.editing;
  const form = useMovementForm({ debt: props.debt, jwt: props.jwt, request, onSaved: () => (onSaved ?? onClose)() });
  const texts = sheetTexts(form.debt, request.kind, Boolean(editing));
  const { scroll, block, focus } = useRevealFocused();
  // A sheet dragged down whose closing is refused starts again in its place; what was typed lives out here.
  const [entry, setEntry] = useState(0);
  const askToClose = () => {
    if (form.saving) return setEntry((count) => count + 1);
    if (!form.dirty) return onClose();
    Alert.alert('¿Descartar lo que escribiste?', undefined, [{ text: 'Seguir', style: 'cancel', onPress: () => setEntry((count) => count + 1) }, { text: 'Descartar', style: 'destructive', onPress: onClose }], { cancelable: false });
  };
  return (
    <Sheet key={entry} visible onClose={askToClose} keyboard="avoid" dragArea="handle" maxHeight={MAX_HEIGHT} testID="hoja-movimiento">
      <ScrollView ref={scroll} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={[COLUMN, { paddingHorizontal: 16, paddingBottom: 16 }]} keyboardShouldPersistTaps="handled">
        <View {...block('amount')}>
          <Text accessibilityRole="header" className="text-[20px] font-extrabold text-on-surface">{texts.title}</Text>
          <Text className="text-[15px] text-on-surface-variant" style={TABULAR}>{texts.subtitle}</Text>
          <View className="pb-2 pt-4">
            <AmountField centered testID="deuda-monto" value={form.amount} currency={form.debt.currency} onChange={form.setAmount} onFocus={focus('amount')} />
          </View>
        </View>
        {request.kind === 'payment' && !editing ? <QuickAmounts form={form} /> : null}
        <View className="pt-3"><DayRow label="Fecha" testID="deuda-fecha" day={form.day} today={form.today} onChange={form.setDay} /></View>
        <View className="pt-4">
          {editing ? <DebtProofs proofs={editing.proofs ?? []} when={debtDayLabel(editing.day, form.today)} /> : <ProofField files={form.files} picked={form.picked} onFiles={form.setFiles} onRemovePicked={form.dropPicked} />}
        </View>
        <View className="pt-4" {...block('note')}><NoteField testID="deuda-nota" value={form.note} onChange={form.setNote} onFocus={focus('note')} /></View>
        {editing ? null : <AfterLine form={form} kind={request.kind} />}
      </ScrollView>
      <View style={COLUMN} className="px-4 pt-1">
        <ErrorText testID="deuda-error" text={form.problem} />
        <View className="pt-2"><DebtButton tall testID="deuda-guardar" label={form.saving ? 'Guardando…' : texts.save} busy={form.saving} onPress={() => void form.save()} /></View>
        {editing ? <RemoveButton form={form} jwt={props.jwt} movementId={editing.id} onRemoved={onSaved ?? onClose} /> : null}
      </View>
    </Sheet>
  );
}

/** «Cuota S/ 600.00» and «Todo S/ 4,200.00»: the one that matches what is written is on. */
function QuickAmounts({ form }: { form: MovementForm }) {
  return (
    <View className="flex-row flex-wrap justify-center gap-2 pb-1">
      {quickAmounts(form.debt, form.today).map((quick) => {
        const on = quick.cents === form.cents;
        return (
          <Pressable key={quick.id} testID={`deuda-monto-${quick.id === 'all' ? 'todo' : 'cuota'}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => form.setAmount(amountText(quick.cents))} className={`min-h-[48px] items-center justify-center rounded-full border px-4 ${on ? 'border-primary bg-primary' : 'border-outline/25 bg-surface'}`}>
            <Text style={TABULAR} className={`text-[14px] font-semibold ${on ? 'text-on-primary' : 'text-on-surface'}`}>{quick.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function AfterLine({ form, kind }: { form: MovementForm; kind: MovementRequest['kind'] }) {
  const line = afterMovementLine(form.debt, { kind, cents: form.cents });
  if (!line) return null;
  return (
    <View className="mt-4 min-h-[44px] items-center justify-center rounded-card border border-en-linea/30 bg-en-linea/10 px-3 py-2">
      <Text testID="deuda-despues" style={TABULAR} className="text-center text-[15px] text-on-surface">{line}</Text>
    </View>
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
  return (
    <Pressable testID="deuda-borrar" accessibilityRole="button" disabled={form.saving} onPress={ask} className="mt-1 min-h-[48px] items-center justify-center">
      <Text className="text-[15px] font-semibold text-error">Borrar movimiento</Text>
    </Pressable>
  );
}
