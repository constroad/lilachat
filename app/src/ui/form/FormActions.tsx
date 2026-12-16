import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useColores } from '../tema';

/** On its ink (`bg-on-surface`) goes the surface's white or near-black, as in a space's initials. */
type CtaTone = 'ink' | 'card';

/**
 * The main button of a screen (prototype `.cta`): 54 high, all round, graphite in light and white in
 * dark. `card`: the one beside it, on a card's color. Off, it is grey and still says what it would do.
 */
export function Cta(props: { testID: string; label: string; onPress: () => void; disabled?: boolean; busy?: boolean; /** Off where the mark itself is the loading sign (the way in). */ spinner?: boolean; tone?: CtaTone; Icon?: LucideIcon; className?: string }) {
  const colors = useColores();
  const off = Boolean(props.disabled);
  const ink = props.tone !== 'card';
  const color = off ? colors['on-surface-variant'] : ink ? colors.surface : colors['on-surface'];
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: off || Boolean(props.busy), busy: Boolean(props.busy) }}
      disabled={off || props.busy}
      onPress={props.onPress}
      android_ripple={{ color: colors.outline }}
      className={`min-h-[54px] flex-row items-center justify-center gap-2 overflow-hidden rounded-full px-5 ${off ? 'bg-surface-variant' : ink ? 'bg-on-surface' : 'bg-surface'} ${props.className ?? ''}`}
    >
      {props.busy && props.spinner !== false ? <ActivityIndicator size="small" color={color} /> : props.Icon ? <props.Icon size={20} color={color} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} className="shrink text-center text-[16px] font-extrabold" style={{ color }}>{props.label}</Text>
    </Pressable>
  );
}

const LINK_TONE = { muted: 'text-on-surface-variant', accent: 'text-primary', danger: 'text-error' } as const;

/** A way out in words, 44 for a finger (prototype `.lnk`). */
export function TextLink(props: { testID?: string; label: string; accessibilityLabel?: string; onPress: () => void; tone?: keyof typeof LINK_TONE; disabled?: boolean; className?: string }) {
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel={props.accessibilityLabel} accessibilityState={{ disabled: Boolean(props.disabled) }} disabled={props.disabled} onPress={props.onPress} className={`min-h-[44px] items-center justify-center px-3 ${props.className ?? ''}`}>
      <Text className={`text-center text-[15px] font-bold ${LINK_TONE[props.tone ?? 'muted']}`}>{props.label}</Text>
    </Pressable>
  );
}

export type Choice<K extends string | number> = { key: K; label: string; testID: string; accessibilityLabel?: string };

/** Two or three ways of seeing or writing the same thing (prototype `.sg`): the chosen one is filled. */
export function FillSegments<K extends string | number>(props: { choices: readonly Choice<K>[]; value: K; onChange: (key: K) => void }) {
  return (
    <View accessibilityRole="tablist" className="flex-row gap-1 rounded-3xl bg-surface p-1">
      {props.choices.map((choice) => {
        const on = choice.key === props.value;
        return (
          <Pressable key={choice.key} testID={choice.testID} accessibilityRole="tab" accessibilityLabel={choice.accessibilityLabel} accessibilityState={{ selected: on }} onPress={() => props.onChange(choice.key)} className={`min-h-[44px] flex-1 items-center justify-center rounded-[20px] px-2 ${on ? 'bg-on-surface' : ''}`}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className={`text-[15px] font-bold ${on ? 'text-surface' : 'text-on-surface-variant'}`}>{choice.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Choices side by side (prototype `.pills` and `.rs`): the ones in `selected` are filled. `grows`: the
 * same width for all. `on`: what they sit on, so the ones not chosen still read as buttons.
 */
export function ChoicePills<K extends string | number>(props: { choices: readonly Choice<K>[]; selected: readonly K[]; onPress: (key: K) => void; grows?: boolean; on?: 'card' | 'ground'; tone?: 'ink' | 'tint'; disabled?: boolean }) {
  const rest = props.on === 'ground' ? 'bg-surface' : 'bg-background';
  const fill = props.tone === 'tint' ? 'bg-primary/[0.14]' : 'bg-on-surface';
  const ink = props.tone === 'tint' ? 'text-primary' : 'text-surface';
  return (
    <View className={`flex-row gap-2 ${props.grows ? '' : 'flex-wrap'}`}>
      {props.choices.map((choice) => {
        const on = props.selected.includes(choice.key);
        return (
          <Pressable key={choice.key} testID={choice.testID} accessibilityRole="button" accessibilityLabel={choice.accessibilityLabel} accessibilityState={{ selected: on, disabled: Boolean(props.disabled) }} disabled={props.disabled} onPress={() => props.onPress(choice.key)} className={`min-h-[44px] items-center justify-center rounded-full ${props.grows ? 'flex-1 px-2' : 'px-4'} ${on ? fill : rest}`}>
            <Text numberOfLines={1} adjustsFontSizeToFit={props.grows} minimumFontScale={0.8} className={`text-[14px] font-bold ${on ? ink : 'text-on-surface'}`}>{choice.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
