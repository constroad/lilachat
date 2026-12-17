import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { CalendarDays, CircleCheck, ChevronRight, Droplet, Droplets, Mountain, MountainSnow, Pencil, Ruler, Search, SlidersHorizontal, Truck, type LucideIcon } from 'lucide-react-native';
import type { StepIcon } from '@lilachat/shared';
import { AVATAR_TONE_CLASS } from '../../../ui/Avatar';
import { inicialesDe, tonoDeAvatar } from '../../../ui/avatarMotor';
import { useColores } from '../../../ui/tema';
import { OwnedTextInput } from './OwnedTextInput';

/** The pieces every question is made of (prototype v13): big, one per line, nothing under 15 pt that has to be read. */
const ICONS: Partial<Record<StepIcon, LucideIcon>> = { material: Mountain, quarry: MountainSnow, carrier: Truck, tank: Droplet, measure: Ruler, refill: Droplets, adjust: SlidersHorizontal };

export function Question({ children }: { children: string }) {
  return <Text testID="pregunta" accessibilityRole="header" className="px-2 pb-1 pt-2 text-[29px] font-extrabold leading-[34px] text-on-surface" style={{ letterSpacing: -0.6 }}>{children}</Text>;
}

/** The square beside an option: its icon, or a company's initials on its tone. */
export function IconSquare(props: { icon?: LucideIcon; initials?: string }) {
  const colors = useColores();
  if (props.initials) {
    return (
      <View className={`h-[52px] w-[52px] items-center justify-center rounded-[18px] ${AVATAR_TONE_CLASS[tonoDeAvatar(props.initials)]}`}>
        <Text allowFontScaling={false} className="text-[16px] font-extrabold text-on-avatar">{inicialesDe(props.initials) ?? ''}</Text>
      </View>
    );
  }
  const Icon = props.icon;
  return Icon ? <View className="h-[52px] w-[52px] items-center justify-center rounded-[18px] bg-background"><Icon size={26} color={colors['on-surface']} /></View> : null;
}

/** How full a tank is, drawn when the app sends it. */
export function TankLevel({ level, color }: { level: number; color?: string }) {
  const colors = useColores();
  return (
    <View className="h-[60px] w-11 justify-end overflow-hidden rounded-[14px] bg-background">
      <View className="w-full" style={{ height: `${Math.round(level * 100)}%`, backgroundColor: color ?? colors.primary }} />
    </View>
  );
}

export const optionIcon = (icon: StepIcon | undefined): LucideIcon | undefined => (icon ? ICONS[icon] : undefined);

/** One answer, the whole card its target: touching it goes on. */
export function BigOption(props: { testID: string; title: string; lines?: readonly string[]; dates?: string; lead?: ReactNode; picked?: boolean; disabled?: boolean; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={[props.title, ...(props.lines ?? []), props.dates].filter(Boolean).join('. ')} accessibilityState={{ selected: props.picked === true, disabled: props.disabled === true }} disabled={props.disabled} onPress={props.onPress} android_ripple={{ color: colors['surface-variant'] }} className={`min-h-[84px] flex-row items-center gap-4 overflow-hidden rounded-[26px] border-2 bg-surface px-4 py-3 ${props.picked ? 'border-primary' : 'border-transparent'}`} style={props.disabled ? { opacity: 0.55 } : undefined}>
      {props.lead}
      <View className="min-w-0 flex-1">
        <Text className="text-[19px] font-bold text-on-surface">{props.title}</Text>
        {(props.lines ?? []).map((line) => <Text key={line} className="mt-0.5 text-[15px] text-on-surface-variant">{line}</Text>)}
        {props.dates ? (
          <View className="mt-0.5 flex-row items-center gap-1.5">
            <CalendarDays size={16} color={colors['on-surface-variant']} />
            <Text className="flex-1 text-[15px] font-semibold text-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{props.dates}</Text>
          </View>
        ) : null}
      </View>
      {props.picked ? <CircleCheck size={26} color={colors.primary} /> : <ChevronRight size={24} color={colors['on-surface-variant']} />}
    </Pressable>
  );
}

export function SearchBox(props: { value: string; placeholder: string; onChange: (text: string) => void }) {
  const colors = useColores();
  return (
    <View className="min-h-[64px] flex-row items-center gap-3 rounded-[26px] bg-surface px-5">
      <Search size={24} color={colors['on-surface']} />
      <TextInput testID="buscar-opcion" accessibilityLabel={props.placeholder} value={props.value} onChangeText={props.onChange} placeholder={props.placeholder} placeholderTextColor={colors['on-surface-variant']} autoCorrect={false} className="min-h-[56px] flex-1 text-[19px] font-semibold text-on-surface" />
    </View>
  );
}

/** What is answered, above the question and always editable. */
export function AnsweredPills(props: { answers: readonly { key: string; label: string; text: string }[]; onOpen: (key: string) => void }) {
  const colors = useColores();
  if (!props.answers.length) return null;
  return (
    <View testID="respuestas" className="flex-row flex-wrap gap-2 pt-1">
      {props.answers.map((answer) => (
        <Pressable key={answer.key} testID={`respuesta-${answer.key}`} accessibilityRole="button" accessibilityLabel={`Cambiar ${answer.label}: ${answer.text}`} onPress={() => props.onOpen(answer.key)} className="min-h-[48px] max-w-full flex-row items-center gap-2 rounded-full bg-surface px-4">
          <Text numberOfLines={1} className="flex-shrink text-[15px] font-bold text-on-surface">{answer.text}</Text>
          <Pencil size={16} color={colors.primary} />
        </Pressable>
      ))}
    </View>
  );
}

/** One-tap answers of something that can also be typed. */
export function QuickAnswers(props: { options: readonly string[]; value: unknown; unit?: string; onPick: (text: string) => void }) {
  if (!props.options.length) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {props.options.map((option) => {
        const on = String(props.value ?? '') === option;
        return (
          <Pressable key={option} testID={`rapida-${option}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => props.onPick(option)} className={`min-h-[56px] justify-center rounded-full px-5 ${on ? 'bg-burbuja-propia' : 'bg-surface'}`}>
            <Text className={`text-[17px] font-bold ${on ? 'text-on-burbuja-propia' : 'text-on-surface'}`}>{option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The one thing typed on a screen. */
export function BigInput(props: Pick<TextInputProps, 'placeholder' | 'keyboardType' | 'maxLength' | 'autoCapitalize' | 'multiline' | 'secureTextEntry'> & { testID: string; value: unknown; unit?: string; onChange: (text: string) => void }) {
  const colors = useColores();
  const { testID, value, unit, onChange, multiline, ...input } = props;
  return (
    <View className={`flex-row items-center gap-2 rounded-[26px] bg-surface px-5 ${multiline ? 'min-h-[110px] py-2' : 'min-h-[84px]'}`}>
      <OwnedTextInput testID={testID} selectTextOnFocus={props.keyboardType === 'decimal-pad'} accessibilityLabel={props.placeholder} value={typeof value === 'string' || typeof value === 'number' ? String(value) : ''} onChangeText={onChange} placeholderTextColor={colors['on-surface-variant']} multiline={multiline} {...input} className={`flex-1 text-on-surface ${multiline ? 'min-h-[92px] text-[18px] font-semibold' : 'min-h-[72px] text-[28px] font-extrabold'}`} style={multiline ? { textAlignVertical: 'top' } : undefined} />
      {unit ? <Text className="text-[22px] font-bold text-on-surface-variant">{unit}</Text> : null}
    </View>
  );
}

/** The button of a step: the prototype's ink, 64 pt, always with what it does. */
export function StepButton(props: { testID: string; label: string; icon?: LucideIcon; busy?: boolean; disabled?: boolean; onPress: () => void }) {
  const colors = useColores();
  const Icon = props.icon;
  const off = props.disabled || props.busy;
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityState={{ disabled: Boolean(off), busy: Boolean(props.busy) }} disabled={off} onPress={props.onPress} className="min-h-[64px] flex-row items-center justify-center gap-2.5 rounded-full bg-burbuja-propia px-5 py-2" style={off ? { opacity: 0.5 } : undefined}>
      {props.busy ? <ActivityIndicator color={colors['on-burbuja-propia']} /> : Icon ? <Icon size={24} color={colors['on-burbuja-propia']} /> : null}
      <Text className="flex-shrink text-center text-[18px] font-bold text-on-burbuja-propia">{props.label}</Text>
    </Pressable>
  );
}

export function TextLink(props: { testID: string; label: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable testID={props.testID} accessibilityRole="button" disabled={props.disabled} onPress={props.onPress} className="min-h-[52px] items-center justify-center px-4" style={props.disabled ? { opacity: 0.5 } : undefined}>
      <Text className="text-center text-[17px] font-bold text-primary">{props.label}</Text>
    </Pressable>
  );
}

export function Hint({ children }: { children: string }) {
  return <Text className="px-3 text-center text-[15px] text-on-surface-variant">{children}</Text>;
}

export function StepError({ text }: { text?: string }) {
  return text ? <Text testID="error-del-paso" accessibilityRole="alert" accessibilityLiveRegion="assertive" className="px-3 text-[16px] font-semibold text-error">{text}</Text> : null;
}
