import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Contact, Lock } from 'lucide-react-native';
import { MAX_DEBT_PERSON, type Debt, type DebtCurrency, type DebtDirection } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { Segmentado, type OpcionSegmentada } from '../../ui/Segmentado';
import { useColores } from '../../ui/tema';
import { AmountField, DayRow, DebtButton, ErrorText, FIELD_BOX, KICKER } from './DebtFields';
import { DebtScreen } from './DebtScreen';
import { PersonPicker } from './PersonPicker';
import { PlanFields } from './PlanFields';
import { ProofField } from './ProofField';
import { useNewDebt, type NewDebtForm } from './useNewDebt';
import { useRevealFocused } from './useRevealFocused';
import { Alert } from '../../ui/ask/alert';

const AVATAR = 36;
const DIRECTIONS: readonly OpcionSegmentada<DebtDirection>[] = [
  { key: 'owe', etiqueta: 'Me prestaron', testID: 'deuda-me-prestaron' },
  { key: 'owed', etiqueta: 'Yo presté', testID: 'deuda-yo-preste' },
];
const CURRENCIES: readonly { key: DebtCurrency; label: string }[] = [{ key: 'PEN', label: 'S/' }, { key: 'USD', label: 'US$' }];

/** «Nueva deuda» (design du-02): who, how much, when, how it is given back and the first proof. Saved, it opens its chat. */
export function NewDebtScreen(props: { jwt: string; onCreated: (debt: Debt) => void; onClose: () => void }) {
  const form = useNewDebt({ jwt: props.jwt, onCreated: props.onCreated });
  const { scroll, block, focus, go } = useRevealFocused();
  const colors = useColores();
  const askToClose = () => {
    if (form.saving) return;
    if (!form.dirty) return props.onClose();
    Alert.alert('¿Descartar lo que escribiste?', undefined, [{ text: 'Seguir', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: props.onClose }]);
  };
  const footer = (
    <>
      <ErrorText testID="deuda-error" text={form.problem} />
      <View className="pt-2"><DebtButton tall testID="deuda-guardar" label={form.saving ? 'Guardando…' : 'Guardar deuda'} busy={form.saving} onPress={() => void form.save().then((wrong) => wrong && go(wrong))} /></View>
    </>
  );
  return (
    <DebtScreen title="Nueva deuda" testID="pantalla-nueva-deuda" footer={footer} onBack={askToClose}>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
        <Segmentado opciones={DIRECTIONS} valor={form.direction} onCambiar={form.setDirection} />
        <View className="pt-4" {...block('person')}><PersonField form={form} onFocus={focus('person')} /></View>
        <View className="pt-4" {...block('amount')}><AmountBlock form={form} onFocus={focus('amount')} /></View>
        <View className="pt-3" {...block('day')}>
          <DayRow label="¿Cuándo?" testID="deuda-fecha" day={form.day} today={form.today} onChange={form.setDay} />
          <ErrorText text={form.errors.day} />
        </View>
        <View className="pt-5" {...block('plan')}>
          <Text className={`mb-2 ${KICKER}`}>{form.direction === 'owe' ? 'Cómo lo devuelvo' : 'Cómo me lo devuelve'}</Text>
          <View className={`px-4 py-2 ${FIELD_BOX}`}>
            <PlanFields form={form.plan} direction={form.direction} currency={form.currency} loan={{ cents: form.cents, day: form.day }} today={form.today} error={form.errors.plan} onFocus={focus('plan')} />
          </View>
        </View>
        <View className="pt-5"><ProofField files={form.files} onFiles={form.setFiles} /></View>
        <View className="flex-row items-center gap-2 pt-5">
          <Lock size={16} color={colors['on-surface-variant']} />
          <Text className="text-[14px] text-on-surface-variant">Solo tú ves esta deuda.</Text>
        </View>
      </ScrollView>
    </DebtScreen>
  );
}

/** Free text: whoever it is need not be in the phone; the button brings a name from the contacts. */
function PersonField({ form, onFocus }: { form: NewDebtForm; onFocus: () => void }) {
  const colors = useColores();
  const [picking, setPicking] = useState(false);
  return (
    <View>
      <Text className="mb-1.5 text-[14px] font-medium text-on-surface-variant">¿Quién?</Text>
      <View className={`min-h-[56px] flex-row items-center gap-3 pl-3 ${FIELD_BOX}`}>
        <Avatar nombre={form.person.trim()} tamano={AVATAR} />
        <TextInput testID="deuda-persona" accessibilityLabel="¿Quién?" value={form.person} onChangeText={form.setPerson} onFocus={onFocus} maxLength={MAX_DEBT_PERSON} autoCapitalize="words" placeholder="Nombre" placeholderTextColor={colors['on-surface-variant']} className="min-h-[52px] min-w-0 flex-1 text-[16px] font-semibold text-on-surface" />
        <Pressable testID="deuda-contactos" accessibilityRole="button" accessibilityLabel="Elegir de tus contactos" onPress={() => setPicking(true)} className="h-12 w-12 items-center justify-center">
          <Contact size={22} color={colors.primary} />
        </Pressable>
      </View>
      <ErrorText testID="deuda-error-persona" text={form.errors.person} />
      {picking ? <PersonPicker onClose={() => setPicking(false)} onPick={(name) => { form.setPerson(name.slice(0, MAX_DEBT_PERSON)); setPicking(false); }} /> : null}
    </View>
  );
}

function AmountBlock({ form, onFocus }: { form: NewDebtForm; onFocus: () => void }) {
  return (
    <View>
      <View className={`px-4 py-2 ${FIELD_BOX}`}>
        <View className="flex-row items-center justify-between">
          <Text className="text-[14px] font-medium text-on-surface-variant">¿Cuánto?</Text>
          <View className="-mr-2 flex-row">
            {CURRENCIES.map((one) => {
              const on = form.currency === one.key;
              return (
                <Pressable key={one.key} testID={`deuda-moneda-${one.key}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => form.setCurrency(one.key)} className="h-12 w-14 items-center justify-center">
                  <View className={`h-8 w-12 items-center justify-center rounded-full ${on ? 'bg-primary/[0.14]' : ''}`}>
                    <Text className={`text-[14px] font-semibold ${on ? 'text-primary' : 'text-on-surface-variant'}`}>{one.label}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
        <AmountField testID="deuda-monto" value={form.amount} currency={form.currency} onChange={form.setAmount} onFocus={onFocus} />
      </View>
      <ErrorText testID="deuda-error-monto" text={form.errors.amount} />
    </View>
  );
}
