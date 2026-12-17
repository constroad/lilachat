import { useState, type ReactNode } from 'react';
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, Info, Search } from 'lucide-react-native';
import { canOpenStep, newDriverProblem, recentTrucks, stepIsDone, UNIT_STEPS, type DeskState, type DispatchDesk, type DispatchOptions, type PlantDispatch, type UnitStep } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { CARD, MUTED, SoftButton } from './dispatchPieces';
import { TruckBadge } from './UnitSheets';

type StepProps = { desk: DispatchDesk; state: DeskState; dispatch: PlantDispatch; options: DispatchOptions | undefined };

export function Stepper({ dispatch, step, onStep }: { dispatch: PlantDispatch; step: UnitStep; onStep: (step: UnitStep) => void }) {
  const colors = useColores();
  return (
    <View className="flex-row gap-2">
      {UNIT_STEPS.map((one) => {
        const done = stepIsDone(dispatch, one.step);
        const open = canOpenStep(dispatch, one.step);
        const here = step === one.step;
        return (
          <Pressable key={one.step} testID={`paso-${one.step}`} accessibilityState={{ selected: here, disabled: !open }} disabled={!open} onPress={() => onStep(one.step)} className={`min-h-[64px] flex-1 items-center justify-center gap-1 rounded-[22px] ${here ? 'bg-primary/10' : 'bg-surface'} ${open ? '' : 'opacity-50'}`}>
            <View className={`h-6 w-6 items-center justify-center rounded-full ${done ? 'bg-primary' : 'bg-surface-variant'}`}>{done ? <Check size={15} color={colors['on-primary']} /> : <Text className="text-[13px] font-bold text-on-surface">{one.step}</Text>}</View>
            <Text numberOfLines={1} className={`text-[13px] font-bold ${here ? 'text-primary' : 'text-on-surface'}`}>{one.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Hint({ children }: { children: string }) {
  const colors = useColores();
  return <View className="flex-row gap-2 px-2"><Info size={18} color={colors['on-surface-variant']} /><Text className={`min-w-0 flex-1 text-[14px] leading-5 ${MUTED}`}>{children}</Text></View>;
}

function Lookup({ testID, value, placeholder, disabled, onPress }: { testID: string; value: string | undefined; placeholder: string; disabled: boolean; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={testID} disabled={disabled} onPress={onPress} className={`min-h-[64px] flex-row items-center gap-3 rounded-[26px] bg-surface px-5 ${disabled ? 'opacity-50' : ''}`}>
      <Search size={20} color={colors['on-surface']} /><Text numberOfLines={1} className={`min-w-0 flex-1 text-[17px] ${value ? 'font-semibold text-on-surface' : MUTED}`}>{value ?? placeholder}</Text><ChevronDown size={20} color={colors['on-surface']} />
    </Pressable>
  );
}

export function TruckStep({ desk, state, dispatch, options, recent, onSearch }: StepProps & { recent: string[]; onSearch: () => void }) {
  const used = options ? recentTrucks(options.trucks, recent) : [];
  const { truck } = dispatch;
  return (
    <>
      <Lookup testID="elegir-placa" value={truck?.plate} placeholder="Buscar placa…" disabled={!options} onPress={onSearch} />
      {used.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
          <Text className={`pl-2 text-[13px] ${MUTED}`}>Recientes</Text>
          {used.map((one) => <Pressable key={one.id} testID={`reciente-${one.plate}`} disabled={Boolean(state.busy)} onPress={() => void desk.truck(one.id)} className={`min-h-[48px] justify-center rounded-full px-4 ${truck?.id === one.id ? 'bg-primary' : 'bg-surface'}`}><Text className={`text-[14px] font-bold ${truck?.id === one.id ? 'text-on-primary' : 'text-on-surface'}`}>{one.plate}</Text></Pressable>)}
        </ScrollView>
      ) : null}
      {truck ? <View className={`${CARD} px-[18px] py-4`}><View className="flex-row items-center justify-between"><Text className="text-[24px] font-bold text-on-surface">{truck.plate}</Text><TruckBadge {...truck} /></View><Text className={`mt-1.5 text-[14px] ${MUTED}`}>{truck.measured ? 'Cubicaje vigente, lista para cargar.' : 'Se puede despachar; queda marcada para regularizar.'}</Text></View> : null}
      <Hint>¿Placa nueva? Escríbela en el buscador y ahí mismo la registras por emergencia.</Hint>
    </>
  );
}

const NO_DRIVER = { name: '', license: '', phone: '' };
export function DriverStep({ desk, state, dispatch, options, adding, setAdding, onSearch }: StepProps & { adding: boolean; setAdding: (adding: boolean) => void; onSearch: () => void }) {
  const colors = useColores();
  const [draft, setDraft] = useState(NO_DRIVER);
  const { driver } = dispatch;
  const field = (key: keyof typeof NO_DRIVER, label: string, more: { keyboardType?: 'phone-pad'; autoCapitalize?: 'characters' | 'words' } = {}): ReactNode => <TextInput testID={`conductor-${key}`} accessibilityLabel={label} placeholder={label} placeholderTextColor={colors['on-surface-variant']} value={draft[key]} onChangeText={(text) => setDraft((before) => ({ ...before, [key]: text }))} {...more} className="min-h-[60px] flex-1 rounded-[26px] bg-surface px-5 text-[17px] font-semibold text-on-surface" />;
  return (
    <>
      <Lookup testID="elegir-conductor" value={driver?.name} placeholder="Buscar conductor…" disabled={!options} onPress={onSearch} />
      {driver && !driver.complete ? <Text className="px-2 text-[14px] font-semibold text-warning">A este conductor le falta la licencia o el teléfono. Regístralo de nuevo con sus tres datos.</Text> : null}
      {adding ? (
        <View className="gap-2">
          <View className="flex-row">{field('name', 'Nombre del conductor', { autoCapitalize: 'words' })}</View>
          <View className="flex-row gap-2">{field('license', 'Licencia', { autoCapitalize: 'characters' })}{field('phone', 'Teléfono', { keyboardType: 'phone-pad' })}</View>
          <SoftButton testID="guardar-conductor" label="Registrar conductor" disabled={newDriverProblem(draft) !== null || Boolean(state.busy)} onPress={() => void desk.newDriver(draft).then((done) => { if (done) { Keyboard.dismiss(); setAdding(false); setDraft(NO_DRIVER); } })} />
        </View>
      ) : <Pressable testID="conductor-nuevo-paso" onPress={() => setAdding(true)} className="min-h-[48px] justify-center px-2"><Text className="text-[15px] font-bold text-primary">Registrar un conductor nuevo</Text></Pressable>}
      <Hint>Si no aparece, escribe nombre, licencia y teléfono.</Hint>
    </>
  );
}
