import type { ReactNode } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { tabRowEntering } from './clientTabEntering';

/**
 * The pieces every tab of a client's channel is drawn with in One UI (José
 * 15/12, prototype `out_o9/v5`: `.card`, `.row`, `.ico`, `.st`, `.lbl2`,
 * `.fc`): rounded cards on the chat's background, rows of 66 dp with a 44 dp
 * tile and a separator that starts at 72 dp. Literal class strings, so
 * NativeWind sees them. They only draw.
 */
/** The body of a tab (prototype `tabBody`: padding 6 12 40, gap 12). */
export const TAB_BODY = { paddingTop: 6, paddingHorizontal: 12, paddingBottom: 40, gap: 12 } as const;
/** Prototype `.card`: surface, radius 26. */
export const TAB_CARD = 'overflow-hidden rounded-[26px] bg-surface';
/** Prototype `.row`: min 66, gap 12, padding 10 16. */
export const TAB_ROW = 'min-h-[66px] flex-row items-center gap-3 px-4 py-2.5';
/** Prototype `.t1` and `.t2`. */
export const ROW_TITLE = 'text-[16px] font-bold text-on-surface';
export const ROW_LINE = 'text-[14px] text-on-surface-variant';

/** Prototype `.fc`: a filter chip of 34 dp; the one on is the theme's ink. */
export function FilterChip(props: { label: string; count?: number; /** A count that is not a number, like «3/7». */ countText?: string; on: boolean; onPress: () => void; testID: string; /** A section of a service is a tab. */ role?: 'button' | 'tab'; onLayout?: (event: LayoutChangeEvent) => void }) {
  return (
    <Pressable testID={props.testID} onPress={props.onPress} onLayout={props.onLayout} accessibilityRole={props.role ?? 'button'} accessibilityState={{ selected: props.on }} hitSlop={{ top: 5, bottom: 5 }} className={`h-[34px] flex-row items-center gap-1.5 rounded-[17px] border px-[13px] ${props.on ? 'border-on-surface bg-on-surface' : 'border-outline/25'}`}>
      <Text numberOfLines={1} className={`text-[13px] font-bold ${props.on ? 'text-surface' : 'text-on-surface'}`}>{props.label}</Text>
      {props.count !== undefined || props.countText ? <Text className={`text-[12px] font-extrabold ${props.on ? 'text-surface opacity-80' : 'text-primary'}`}>{props.countText ?? String(props.count)}</Text> : null}
    </Pressable>
  );
}

/** Prototype `.ico`: the 44 dp tile at the start of a row. */
export function RowTile(props: { className: string; children: ReactNode }) {
  return <View className={`h-11 w-11 items-center justify-center rounded-[15px] ${props.className}`}>{props.children}</View>;
}

/** Prototype `.st`: a state pill (11, extra bold). */
export function StatePill(props: { label: string; className: string; testID?: string }) {
  return <Text testID={props.testID} numberOfLines={1} className={`overflow-hidden rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase ${props.className}`}>{props.label}</Text>;
}

/** Prototype `.lbl2`: a list's label over its card (12, extra bold, uppercase). */
export function TabLabel({ children }: { children: string }) {
  return <Text className="px-1.5 pt-1 text-[12px] font-extrabold uppercase tracking-[0.72px] text-on-surface-variant">{children}</Text>;
}

/** The line between two rows of a card, from 72 dp (after the tile). */
export function RowSeparator(props: { from?: number }) {
  return <View pointerEvents="none" className="absolute right-0 top-0 h-px bg-outline/15" style={{ left: props.from ?? 72 }} />;
}

/**
 * A row (or a box) that rises when the tab opens (prototype `rise`, 35 ms after the one before,
 * only the first ten); with reduced motion it is simply there.
 */
export function Rise(props: { index: number; children: ReactNode; className?: string; testID?: string }) {
  const reducedMotion = useReducedMotion();
  return <Animated.View testID={props.testID} entering={tabRowEntering(props.index, reducedMotion)} className={props.className}>{props.children}</Animated.View>;
}
