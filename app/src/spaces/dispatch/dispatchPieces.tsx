import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CheckCircle2, Circle } from 'lucide-react-native';
import { letterOn, unitChecks, type PlantCompany, type PlantDispatch } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

/** The shapes the dispatches' screens share (prototype `out_o9/v13`), for a gloved finger: nothing under 48. */
export const CARD = 'overflow-hidden rounded-[26px] bg-surface';
export const DIVIDER = 'border-t border-outline/15';
export const MUTED = 'text-on-surface-variant';

export function MainButton(props: { label: string; testID: string; disabled?: boolean; icon?: ReactNode; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityState={{ disabled: props.disabled === true }} disabled={props.disabled} onPress={props.onPress} className={`min-h-[60px] flex-1 flex-row items-center justify-center gap-2 rounded-full px-5 ${props.danger ? 'bg-error' : 'bg-primary'} ${props.disabled ? 'opacity-40' : ''}`}>
      {props.icon}
      <Text className={`text-[17px] font-bold ${props.danger ? 'text-background' : 'text-on-primary'}`}>{props.label}</Text>
    </Pressable>
  );
}

export const SoftButton = (props: { label: string; testID: string; disabled?: boolean; onPress: () => void }) => (
  <Pressable testID={props.testID} accessibilityRole="button" disabled={props.disabled} onPress={props.onPress} className={`min-h-[56px] items-center justify-center rounded-full bg-surface-variant px-4 ${props.disabled ? 'opacity-40' : ''}`}><Text className="text-[16px] font-bold text-on-surface">{props.label}</Text></Pressable>
);

const TILE = 24;
/** Whose dispatch it is: its initials on its brand's color, and its name (José 16/12: also while a unit is being dispatched). */
export function CompanyMark({ company }: { company: PlantCompany }) {
  const letters = !company.color ? 'text-on-surface' : letterOn(company.color) === 'dark' ? 'text-black' : 'text-white';
  return (
    <View testID="empresa-del-despacho" accessible accessibilityLabel={`Empresa ${company.name}`} className="flex-row items-center gap-1.5">
      <View style={{ minWidth: TILE, height: TILE, ...(company.color ? { backgroundColor: company.color } : {}) }} className="items-center justify-center rounded-md border border-outline/20 bg-surface-variant px-1"><Text className={`text-[11px] font-extrabold ${letters}`}>{company.short}</Text></View>
      <Text numberOfLines={1} className="max-w-[110px] text-[13px] font-bold text-on-surface">{company.name}</Text>
    </View>
  );
}

/** Fixed under the header in every step and once it left. */
export const CompanyBand = ({ dispatch }: { dispatch: PlantDispatch }) => (
  <View testID="franja-empresa" className="mx-4 mb-2.5 min-h-[46px] flex-row items-center gap-2.5 rounded-full bg-surface px-3.5 py-2">
    <CompanyMark company={dispatch.company} />
    <Text numberOfLines={1} className={`min-w-0 flex-1 text-right text-[14px] ${MUTED}`}>{dispatch.client}</Text>
  </View>
);

export const InfoRow = ({ label, first, children }: { label: string; first?: boolean; children: ReactNode }) => (
  <View className={`min-h-[54px] flex-row items-center gap-3 px-[18px] py-2 ${first ? '' : DIVIDER}`}>
    <Text className={`text-[15px] ${MUTED}`}>{label}</Text>
    <View className="min-w-0 flex-1 items-end">{typeof children === 'string' ? <Text className="text-right text-[15px] font-bold text-on-surface">{children}</Text> : children}</View>
  </View>
);

export function Checks({ dispatch }: { dispatch: PlantDispatch }) {
  const colors = useColores();
  return (
    <View className={CARD} testID="revision-de-la-unidad">
      {unitChecks(dispatch).map((row, index) => (
        <View key={row.label} className={`min-h-[54px] flex-row items-center gap-3 px-[18px] py-2 ${index ? DIVIDER : ''}`}>
          {row.done ? <CheckCircle2 size={22} color={colors.primary} /> : <Circle size={22} color={colors['on-surface-variant']} />}
          <Text className="text-[15px] font-bold text-on-surface">{row.label}</Text>
          <Text numberOfLines={1} className={`min-w-0 flex-1 text-right text-[14px] ${MUTED}`}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

const SITE_LINES = 1;
export function SiteLine({ site }: { site: string }) {
  const [whole, setWhole] = useState(false);
  if (!site) return null;
  return (
    <Pressable onPress={() => setWhole(!whole)} className="min-h-[44px] justify-center"><Text numberOfLines={whole ? undefined : SITE_LINES} className={`text-[14px] leading-5 ${MUTED}`}>Obra: {site}</Text></Pressable>
  );
}

/** Which photos are left: a notice, never a stop. */
export const MomentsLeft = ({ text }: { text: string }) => <View testID="fotos-que-faltan" className="rounded-[20px] bg-warning/15 px-4 py-3"><Text className="text-[14px] font-semibold leading-5 text-on-surface">{text}</Text></View>;
