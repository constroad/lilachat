import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Check, Play, Square, type LucideIcon } from 'lucide-react-native';
import { useColores } from '../../ui/tema';
import { itemEntering } from './panelEntering';

/**
 * One choice of «Sonido del sticker», a row of a One UI list (José 15/12, prototype `.acts`): 52 tall, its icon and
 * its words, a line above it (`divider`) and a check when it is the chosen one. Only the chosen one opens its content.
 * `order`: its place in the list, so the rows rise one after the other when the sheet opens.
 */
export function SoundOption(props: { testID: string; Icon: LucideIcon; title: string; badge?: string; selected: boolean; onPress: () => void; detail?: ReactNode; children?: ReactNode; divider?: boolean; order?: number }) {
  const colors = useColores();
  const reducedMotion = useReducedMotion();
  const { Icon } = props;
  return (
    <Animated.View entering={props.order === undefined ? undefined : itemEntering(props.order, reducedMotion)} className={props.divider === false ? '' : 'border-t border-outline/15'}>
      <Pressable testID={props.testID} accessibilityRole="radio" accessibilityState={{ checked: props.selected }} onPress={props.onPress} className="min-h-[52px] flex-row items-center gap-3.5 px-[18px] py-2 active:bg-outline/10">
        <Icon size={22} color={props.selected ? colors.primary : colors['on-surface']} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-2">
            <Text className={`text-[15px] font-semibold ${props.selected ? 'text-primary' : 'text-on-surface'}`}>{props.title}</Text>
            {props.badge ? <Text className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold uppercase text-primary">{props.badge}</Text> : null}
          </View>
          {props.detail}
        </View>
        {props.selected ? <Check size={20} color={colors.primary} /> : null}
      </Pressable>
      {props.selected && props.children ? <View className="px-[18px] pb-3">{props.children}</View> : null}
    </Animated.View>
  );
}

/** «▶ 0:06»: listen to a sound without leaving the sheet; «■ Sonando…» while it plays, and a tap stops it. */
export function ListenChip(props: { testID: string; label: string; onPress: () => void; playing?: boolean }) {
  const colors = useColores();
  const Icon = props.playing ? Square : Play;
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={props.playing ? 'Detener' : `Escuchar ${props.label}`} accessibilityState={{ selected: Boolean(props.playing) }} onPress={props.onPress} hitSlop={12} className="mt-0.5 flex-row items-center gap-1.5 self-start">
      <View className="h-5 w-5 items-center justify-center rounded-full bg-primary"><Icon size={10} color={colors['on-primary']} fill={props.playing ? colors['on-primary'] : 'none'} /></View>
      <Text numberOfLines={1} className="text-[12px] font-semibold text-primary">{props.playing ? 'Sonando… toca para detener' : props.label}</Text>
    </Pressable>
  );
}
