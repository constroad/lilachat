import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { CalendarDays, Contact, Lock, User } from 'lucide-react-native';
import { MAX_DEBT_PERSON, type Debt, type DebtCurrency, type DebtDirection } from '@lilachat/shared';
import { ChoicePills, Cta, FillSegments, type Choice } from '../../ui/form/FormActions';
import { FormCard, FormError, FormHint, FormLabel, FormText } from '../../ui/form/FormCard';
import { FormPage } from '../../ui/form/FormPage';
import { Modal } from '../../ui/Modal';
import { useColores } from '../../ui/tema';
import { AmountField, CURRENCY_SIGN, DayRow } from './DebtFields';
import type { NewDebtErrors } from './debtForm';
import { PersonPicker } from './PersonPicker';
import { PlanFields } from './PlanFields';
import { ProofField } from './ProofField';
import { useGoToField } from './useGoToField';
import { useNewDebt, type NewDebtForm } from './useNewDebt';
import { Alert } from '../../ui/ask/alert';

const DIRECTIONS: readonly Choice<DebtDirection>[] = [
  { key: 'owe', label: 'Me prestaron', testID: 'deuda-me-prestaron' },
  { key: 'owed', label: 'Yo presté', testID: 'deuda-yo-preste' },
];
const CURRENCIES: readonly Choice<DebtCurrency>[] = [
  { key: 'PEN', label: CURRENCY_SIGN.PEN, testID: 'deuda-moneda-PEN', accessibilityLabel: 'Soles' },
  { key: 'USD', label: CURRENCY_SIGN.USD, testID: 'deuda-moneda-USD', accessibilityLabel: 'Dólares' },
];
/** Who and when share a card. */
const BLOCK_OF: Record<keyof NewDebtErrors, 'amount' | 'details' | 'plan'> = { amount: 'amount', person: 'details', day: 'details', plan: 'plan' };

/** «Nueva deuda» (prototype `dnueva`): how much, with whom, when, how it is given back and the first proof. Saved, it opens its chat. */
export function NewDebtScreen(props: { jwt: string; onCreated: (debt: Debt) => void; onClose: () => void }) {
  const form = useNewDebt({ jwt: props.jwt, onCreated: props.onCreated });
  const { scroll, block, go } = useGoToField<(typeof BLOCK_OF)[keyof NewDebtErrors]>();
  const askToClose = () => {
    if (form.saving) return;
    if (!form.dirty) return props.onClose();
    Alert.alert('¿Descartar lo que escribiste?', undefined, [{ text: 'Seguir', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: props.onClose }]);
  };
  const footer = (
    <>
      <FormError centered testID="deuda-error" text={form.problem} />
      <Cta testID="deuda-guardar" label={form.saving ? 'Guardando…' : 'Guardar deuda'} disabled={form.incomplete} busy={form.saving} onPress={() => void form.save().then((wrong) => wrong && go(BLOCK_OF[wrong]))} />
    </>
  );
  return (
    <Modal visible animationType="slide" onRequestClose={askToClose}>
      <FormPage testID="pantalla-nueva-deuda" title="Nueva deuda" onBack={askToClose} footer={footer} scrollRef={scroll}>
        <FillSegments choices={DIRECTIONS} value={form.direction} onChange={form.setDirection} />
        <View className="items-center gap-3 py-2" {...block('amount')}>
          <AmountField testID="deuda-monto" value={form.amount} currency={form.currency} onChange={form.setAmount} />
          <FormError centered testID="deuda-error-monto" text={form.errors.amount} />
          <ChoicePills tone="tint" on="ground" choices={CURRENCIES} selected={[form.currency]} onPress={form.setCurrency} />
        </View>
        <View className="gap-1.5" {...block('details')}>
          <FormCard>
            <PersonField form={form} />
            <DayRow label="¿Cuándo?" Icon={CalendarDays} testID="deuda-fecha" day={form.day} today={form.today} onChange={form.setDay} />
          </FormCard>
          <FormError testID="deuda-error-persona" text={form.errors.person} />
          <FormError testID="deuda-error-fecha" text={form.errors.day} />
        </View>
        <View className="gap-3" {...block('plan')}>
          <FormLabel title={form.direction === 'owe' ? 'Cómo lo devuelvo' : 'Cómo me lo devuelve'} />
          <PlanFields form={form.plan} direction={form.direction} currency={form.currency} loan={{ cents: form.cents, day: form.day }} today={form.today} error={form.errors.plan} />
        </View>
        <FormLabel title="Comprobante" />
        <ProofField look="card" files={form.files} onFiles={form.setFiles} />
        <FormHint Icon={Lock} text="Solo tú ves esta deuda" />
      </FormPage>
    </Modal>
  );
}

/** Free text: whoever it is need not be in the phone; the button brings a name from the contacts. */
function PersonField({ form }: { form: NewDebtForm }) {
  const colors = useColores();
  const [picking, setPicking] = useState(false);
  const contacts = (
    <Pressable testID="deuda-contactos" accessibilityRole="button" accessibilityLabel="Elegir de tus contactos" onPress={() => setPicking(true)} className="-mr-3 h-12 w-12 items-center justify-center">
      <Contact size={22} color={colors.primary} />
    </Pressable>
  );
  return (
    <>
      <FormText Icon={User} testID="deuda-persona" value={form.person} onChangeText={form.setPerson} maxLength={MAX_DEBT_PERSON} autoCapitalize="words" placeholder={form.direction === 'owe' ? '¿Quién te prestó?' : '¿A quién le prestaste?'} right={contacts} />
      {picking ? <PersonPicker onClose={() => setPicking(false)} onPick={(name) => { form.setPerson(name.slice(0, MAX_DEBT_PERSON)); setPicking(false); }} /> : null}
    </>
  );
}
