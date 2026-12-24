import { useEffect } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeInDown, FadeInRight, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Check, ClipboardPlus, Clock, FileText, Image as ImageIcon, Info } from 'lucide-react-native';
import { REPORT_PHOTO_DESCRIPTION_MAX, reportPhotoRowLine, type ReportPhotoFact, type ReportPhotoKind, type ReportPhotoTarget, type ReportPhotoTramo } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

/** The pieces of «Agregar al informe» (prototype «foto del chat al informe», José 23/12). */

const PULSE_MS = 1600;
const RING = 36;

/**
 * The selection bar's report icon. While the selection can go to a report its ring grows and fades, every time (José
 * 23/12: «ese efecto de pulso para saber que puedo agregar»); with reduced motion it stays still.
 */
export function ReportPulseIcon({ pulsing, color }: { pulsing: boolean; color: string }) {
  const colors = useColores();
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const on = pulsing && !reduced;
  useEffect(() => {
    if (!on) {
      cancelAnimation(phase);
      phase.value = 0;
      return undefined;
    }
    phase.value = withRepeat(withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.quad) }), -1, false);
    return () => cancelAnimation(phase);
  }, [on, phase]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - phase.value), transform: [{ scale: 0.8 + phase.value * 0.75 }] }));
  return (
    <View className="items-center justify-center" style={{ width: RING, height: RING }}>
      {on ? <Animated.View pointerEvents="none" testID="pulso-informe" style={[{ position: 'absolute', width: RING, height: RING, borderRadius: RING / 2, backgroundColor: colors.primary }, ring]} /> : null}
      <ClipboardPlus size={20} color={color} />
    </View>
  );
}

export function Label({ text, aside, alert }: { text: string; aside?: string; alert?: boolean }) {
  return (
    <View className="flex-row items-center justify-between px-2 pt-2">
      <Text className="text-[13px] font-bold text-on-surface-variant">{text}</Text>
      {aside ? <Text className={`text-[13px] ${alert ? 'font-bold text-error' : 'font-semibold text-on-surface-variant'}`}>{aside}</Text> : null}
    </View>
  );
}

function TargetRow({ target, chosen, onChoose }: { target: ReportPhotoTarget; chosen: boolean; onChoose: () => void }) {
  const colors = useColores();
  const off = Boolean(target.blocked);
  return (
    <Pressable testID={`informe-fila-${target.id}`} accessibilityRole="radio" accessibilityState={{ checked: chosen, disabled: off }} disabled={off} onPress={onChoose} android_ripple={{ color: colors.outline }} className={`min-h-[64px] flex-row items-center gap-3 px-4 py-2.5 ${off ? 'opacity-50' : ''}`}>
      <View className={`h-10 w-10 items-center justify-center rounded-[13px] ${chosen ? 'bg-primary/15' : 'bg-surface-variant'}`}>
        <FileText size={20} color={chosen ? colors.primary : colors['on-surface']} />
      </View>
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text numberOfLines={1} className="shrink text-[15.5px] font-bold text-on-surface">{target.title}</Text>
          {target.type ? <Text className="rounded-lg bg-surface-variant px-1.5 py-0.5 text-[11.5px] font-extrabold text-on-surface-variant">{target.type}</Text> : null}
        </View>
        <Text numberOfLines={2} className="text-[13px] text-on-surface-variant">{reportPhotoRowLine(target)}</Text>
      </View>
      <View className={`h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${chosen ? 'border-primary' : 'border-on-surface-variant'}`}>
        {chosen ? <View className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
      </View>
    </Pressable>
  );
}

/** The service's drafts as radio rows; an off one says why (José 23/12: IAA and the observation reports are listed too). */
export function TargetList({ targets, chosen, onChoose }: { targets: readonly ReportPhotoTarget[]; chosen: string | null; onChoose: (id: string) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Informe" className="overflow-hidden rounded-[26px] bg-surface">
      {targets.map((target, index) => (
        <View key={target.id}>
          {index > 0 ? <View className="h-px bg-outline/10" /> : null}
          <TargetRow target={target} chosen={target.id === chosen} onChoose={() => onChoose(target.id)} />
        </View>
      ))}
    </View>
  );
}

type Chip = { id: string; title: string; summary?: string };

/** The tramos (or the moments) as chips; they slide in when the report changes. */
export function ChoiceChips({ prefix, chips, chosen, onChoose, listKey }: { prefix: string; chips: readonly (ReportPhotoTramo | ReportPhotoKind | Chip)[]; chosen: string | null; onChoose: (id: string) => void; listKey: string }) {
  const reduced = useReducedMotion();
  return (
    <View key={listKey} className="flex-row flex-wrap gap-2 px-0.5">
      {chips.map((chip, index) => {
        const on = chip.id === chosen;
        const summary = 'summary' in chip ? chip.summary : undefined;
        return (
          <Animated.View key={chip.id} entering={reduced ? undefined : FadeInRight.delay(index * 40).duration(260)}>
            <Pressable testID={`${prefix}-${chip.id}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChoose(chip.id)} className={`min-h-[48px] justify-center rounded-3xl border-2 px-3.5 py-1.5 ${on ? 'border-primary bg-primary/10' : 'border-transparent bg-surface'}`}>
              <Text className="text-[14.5px] font-bold text-on-surface">{chip.title}</Text>
              {summary ? <Text className="text-[12.5px] text-on-surface-variant">{summary}</Text> : null}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

export function DescriptionBox({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const colors = useColores();
  return (
    <View className="min-h-[52px] rounded-[18px] bg-surface px-3.5 py-3">
      <TextInput testID="informe-descripcion" value={value} onChangeText={onChange} multiline maxLength={REPORT_PHOTO_DESCRIPTION_MAX} placeholder="Bandeja 2 en el eje, km 0+030" placeholderTextColor={colors['on-surface-variant']} accessibilityLabel="Descripción de la foto" className="min-h-[24px] text-[16px] text-on-surface" />
    </View>
  );
}

const FACT_ICON = { hour: Clock, stamp: ImageIcon, info: Info } as const;

export function Facts({ facts }: { facts: readonly ReportPhotoFact[] }) {
  const colors = useColores();
  return (
    <View testID="informe-datos" className="gap-1.5 px-2.5 pt-1">
      {facts.map((fact) => {
        const Icon = FACT_ICON[fact.kind];
        const tone = fact.tone === 'warn' ? colors.warning : colors['on-surface-variant'];
        return (
          <View key={fact.text} className="flex-row gap-2.5">
            <Icon size={17} color={tone} />
            <Text className={`min-w-0 flex-1 text-[13px] ${fact.tone === 'warn' ? 'text-warning' : 'text-on-surface-variant'}`}>{fact.text}</Text>
          </View>
        );
      })}
    </View>
  );
}

export type ReportToastState = { text: string; ok?: boolean; undo?: () => void };

/** The chat's toast over the composer: what happened and, for 5 s, «Deshacer». */
export function ReportToast({ toast }: { toast: ReportToastState | null }) {
  const colors = useColores();
  if (!toast) return null;
  return (
    <Animated.View entering={FadeInDown.duration(260)} pointerEvents="box-none" className="absolute bottom-3 left-3 right-3 z-20">
      <View testID="informe-aviso" accessibilityLiveRegion="polite" className="min-h-[48px] flex-row items-center gap-2.5 rounded-[18px] bg-on-surface py-2 pl-4 pr-2" style={{ elevation: 6 }}>
        {toast.ok ? <Check size={18} color={colors.surface} /> : null}
        <Text numberOfLines={2} className="min-w-0 flex-1 text-[14px] font-bold text-surface">{toast.text}</Text>
        {toast.undo ? (
          <Pressable testID="informe-deshacer" accessibilityRole="button" onPress={toast.undo} className="min-h-[40px] justify-center rounded-xl px-3">
            <Text className="text-[14px] font-extrabold" style={{ color: colors['check-leido-propio'] }}>Deshacer</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}
