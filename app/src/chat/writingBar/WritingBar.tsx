import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { Check, Mic, Plus, Send, type LucideIcon } from 'lucide-react-native';
import { MOTION_MS } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

/**
 * The one writing bar of the app (José 16/12): the round «+», the pill with
 * the field, and ONE round button that sends. The chat and its channels
 * (`Composer`), a thread (`HiloScreen`) and a photo's caption (`EnviarFotos`)
 * put these same pieces together; what changes in one changes in all.
 */

/** `media`: over a photo on black. */
export type BarTone = 'chat' | 'media';

/** One UI (15/12, prototype `.pill`/`.cb`): the 50 dp pill and round buttons. Literal, so NativeWind sees them. */
const PILL = 'min-h-[50px] min-w-0 flex-1 rounded-[25px]';
const PILL_TONE: Record<BarTone, string> = { chat: 'bg-surface shadow-sm', media: 'bg-white/15' };
const ROUND = 'h-[50px] w-[50px] items-center justify-center rounded-full';
/** The «+» is glass: the surface a little see-through over the chat, with the pill's soft shadow. */
const GLASS = 'bg-surface/85 shadow-sm';
const ROUND_RIPPLE_DP = 25;
const PILL_RIPPLE_DP = 20;

/** The row: everything on the last line of the text. `bottom`: the room over the system bar. */
export function WritingBar(props: { bottom: number; children: ReactNode }) {
  return (
    <View className="flex-row items-end gap-2 px-2.5 pt-1.5" style={{ paddingBottom: props.bottom }}>
      {props.children}
    </View>
  );
}

/** The pill: what waits to be sent on top (`strip`), and in a line the emoji, the field and what else it offers. */
export function WritingPill(props: { strip?: ReactNode; lead?: ReactNode; trail?: ReactNode; tone?: BarTone; children: ReactNode }) {
  return (
    <View className={`${PILL} ${PILL_TONE[props.tone ?? 'chat']}`}>
      {props.strip}
      <View className={`flex-row items-end pr-1 ${props.lead ? '' : 'pl-4'}`}>
        {props.lead}
        {props.children}
        {props.trail}
      </View>
    </View>
  );
}

/** The pill when it is not for writing: recording a voice note, or waiting for a key. */
export function StatusPill(props: { testID?: string; centered?: boolean; children: ReactNode }) {
  return (
    <View testID={props.testID} className={`${PILL} ${PILL_TONE.chat} px-4 ${props.centered ? 'items-center justify-center' : 'flex-row items-center gap-2'}`}>
      {props.children}
    </View>
  );
}

/** A button inside the pill: emoji, camera. */
export function PillButton(props: { testID: string; label: string; Icon: LucideIcon; onPress: () => void; disabled?: boolean }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityLabel={props.label} onPress={props.onPress} disabled={props.disabled} android_ripple={{ color: colors.outline, borderless: true, radius: PILL_RIPPLE_DP }} className="h-[50px] w-11 items-center justify-center">
      <props.Icon size={22} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

/** The round glass button on the left: «+» to attach, or another way out (✕ while recording). */
export function GlassButton(props: { testID: string; label: string; onPress: () => void; disabled?: boolean; icon?: ReactNode }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityLabel={props.label} onPress={props.onPress} disabled={props.disabled} android_ripple={{ color: colors.outline, borderless: true, radius: ROUND_RIPPLE_DP }} className={`${ROUND} ${GLASS}`}>
      {props.icon ?? <Plus size={24} color={colors['on-surface']} />}
    </Pressable>
  );
}

/** The arrow grows in when the first letter or photo turns the microphone into «send» (CHAT-MOTION e). */
const ICON_IN = ZoomIn.duration(MOTION_MS.thumbOut);

/** Send, or keep an edit (`saves`). `idle`: seen but with nothing to send. */
export function SendButton(props: { testID: string; label: string; onPress: () => void; onLongPress?: () => void; idle?: boolean; saves?: boolean; mic?: boolean }) {
  const colors = useColores();
  const reduced = useReducedMotion();
  const Icon = props.mic ? Mic : props.saves ? Check : Send;
  return (
    <Pressable testID={props.testID} accessibilityLabel={props.label} disabled={props.idle} onPress={props.onPress} onLongPress={props.onLongPress} className={`${ROUND} bg-badge ${props.idle ? 'opacity-40' : ''}`}>
      <Animated.View key={props.mic ? 'mic' : props.saves ? 'save' : 'send'} entering={reduced ? undefined : ICON_IN}>
        <Icon size={21} color={colors['on-badge']} />
      </Animated.View>
    </Pressable>
  );
}
