import { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react-native';
import { gallonsLine, showsCompany, tankAdditive, tankFullness, tellAdditive, typedLevel, type DeskState, type DispatchDesk, type QueueCompany, type Tank, type TankAdditive } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { CARD, CompanyMark, DIVIDER, MainButton, MUTED, SoftButton } from './dispatchPieces';

type Props = { desk: DispatchDesk; state: DeskState; company: QueueCompany };

/** The level in centimeters gives the gallons and the additive (Portal's own calculation); telling the group is a second, separate tap. */
function Additive({ desk, state, company, tank }: Props & { tank: Tank }) {
  const colors = useColores();
  const [typed, setTyped] = useState(tank.levelCm === null ? '' : String(tank.levelCm));
  const [result, setResult] = useState<(TankAdditive & { levelCm: number }) | null>(null);
  const level = typedLevel(typed);
  const calculate = () => {
    Keyboard.dismiss();
    if (level !== null) void tankAdditive(desk, company.id, tank.id, level).then((found) => setResult(found ? { ...found, levelCm: level } : null));
  };
  return (
    <View className="gap-2.5 px-[18px] pb-4">
      <View className="flex-row gap-2">
        <View className="min-h-[60px] flex-1 flex-row items-center rounded-[26px] bg-surface-variant px-5"><TextInput testID={`nivel-${tank.id}`} keyboardType="decimal-pad" accessibilityLabel="Nivel en centímetros" placeholder="Nivel" placeholderTextColor={colors['on-surface-variant']} value={typed} onChangeText={(text) => { setTyped(text); setResult(null); }} className="min-h-[56px] flex-1 text-[17px] font-semibold text-on-surface" /><Text className={MUTED}>cm</Text></View>
        <SoftButton testID={`calcular-${tank.id}`} label="Calcular" disabled={level === null} onPress={calculate} />
      </View>
      {result ? <View testID="resultado-aditivo" className="rounded-[22px] bg-primary/10 px-[18px] py-3"><Text className="text-[13px] text-primary">Con {result.levelCm} cm hay {gallonsLine(result.gallons)}</Text><Text className="text-[24px] font-bold text-primary">{result.additiveKg} kg de aditivo</Text></View> : null}
      {result && company.canWrite ? <View className="flex-row"><MainButton testID="avisar-aditivo" label="Avisar al grupo de planta" disabled={Boolean(state.busy)} onPress={() => void tellAdditive(desk, company.id, tank.id, result.levelCm)} /></View> : null}
    </View>
  );
}

function TankCard(props: Props & { tank: Tank }) {
  const { tank } = props;
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const full = tankFullness(tank);
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <View className={CARD}>
      <View className="flex-row items-center gap-4 p-[18px]">
        {full === null ? null : <View accessible accessibilityLabel={`${full} % lleno`} className="h-24 w-14 justify-end overflow-hidden rounded-2xl bg-outline/15"><View className="w-full" style={{ height: `${full}%`, backgroundColor: tank.color ?? colors.primary }} /></View>}
        <View className="min-w-0 flex-1"><Text className="text-[18px] font-bold text-on-surface">{tank.name}</Text><Text className="mt-1 text-[24px] font-bold text-on-surface">{tank.gallons === null ? 'Sin medida' : gallonsLine(tank.gallons)}</Text>{tank.usableGal === null ? null : <Text className={`text-[14px] ${MUTED}`}>Utilizables {gallonsLine(tank.usableGal)}</Text>}</View>
      </View>
      {tank.takesAdditive ? <Pressable testID={`aditivo-${tank.id}`} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} className={`min-h-[58px] flex-row items-center gap-3 px-[18px] ${DIVIDER}`}><Calculator size={20} color={colors['on-surface']} /><Text className="flex-1 text-[15px] font-bold text-on-surface">Calcular aditivo</Text><Arrow size={20} color={colors['on-surface']} /></Pressable> : null}
      {open && tank.takesAdditive ? <Additive {...props} /> : null}
    </View>
  );
}

function CompanyTanks({ named, ...props }: Props & { named: boolean }) {
  const { desk, state, company } = props;
  useEffect(() => {
    void desk.loadTanks(company.id);
  }, [desk, company.id]);
  const tanks = state.tanks[company.id];
  const waiting = state.notice?.failed ? <SoftButton testID="tanques-reintentar" label="Volver a leer" onPress={() => void desk.loadTanks(company.id)} /> : <View testID="tanques-cargando" className={`${CARD} h-36 opacity-60`} />;
  return (
    <View className="gap-3">
      {named ? <View className="px-2"><CompanyMark company={company} /></View> : null}
      {tanks ? tanks.map((tank) => <TankCard key={tank.id} {...props} tank={tank} />) : waiting}
      {tanks && !tanks.length ? <Text className={`py-4 text-center text-[14px] ${MUTED}`}>No hay tanques para mostrar.</Text> : null}
    </View>
  );
}

/** «Tanques» (prototype `tanques`): only the companies that have them. */
export function TanksView({ desk, state, bottom }: Omit<Props, 'company'> & { bottom: number }) {
  const { queue } = state;
  const companies = (queue?.companies ?? []).filter((company) => company.tanks);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView testID="tanques" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24, gap: 16 }}>
        {companies.map((company) => <CompanyTanks key={company.id} desk={desk} state={state} company={company} named={queue !== null && showsCompany(queue)} />)}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
