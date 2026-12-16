import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Play, Send, Vibrate } from 'lucide-react-native';
import { winkPanelGroups, type Wink, type WinkId } from '@lilachat/shared';
import { WinkCharacter } from './WinkCharacter';
import { replayWink } from './nudge';
import { useColores } from '../ui/tema';
import { itemEntering } from './stickers/panelEntering';
import { useAvailableWidth } from '../ui/availableWidth';

/** One UI (José 15/12, prototype `.stk`): every group in a grid of four, cells radius 18 on the surface. */
const COLUMNS = 4;
const SIDE_PADDING = 12;
const GAP = 10;
/** The local preview has no message yet: any fixed seed. */
const PREVIEW_SEED = 0;
/** A character in its tile (dp). */
const TILE_CHARACTER = 46;

/**
 * The «Guiños» tab of the emoji panel (design `m-02-guinos-panel`): tapping a
 * wink previews it over the chat and shows «Enviar» under its name. Three
 * groups (José, 21/10): the full-body characters, the construction ones and
 * the first emoji winks; in season its winks go first (pending 73). Each tile
 * shows what the other person will see.
 */
export function WinkPanel(props: { recipient: string; onSend: (wink: WinkId) => void; onNudge?: () => void }) {
  const colors = useColores();
  const reducedMotion = useReducedMotion();
  const width = useAvailableWidth();
  const [selected, setSelected] = useState<WinkId | null>(null);
  const groups = useMemo(() => winkPanelGroups(new Date()), []);
  // Whole dp: with fractions the four tiles rounded up to a pixel more than the sheet and the fourth wrapped (16/12).
  const tile = Math.floor((width - SIDE_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const pick = (wink: WinkId) => {
    setSelected(wink);
    replayWink(PREVIEW_SEED, wink);
  };
  return (
    <ScrollView testID="panel-guinos" contentContainerStyle={{ paddingHorizontal: SIDE_PADDING, paddingBottom: 24 }}>
      <View className="mb-3 flex-row items-end gap-3 px-1">
        <View className="min-w-0 flex-1">
          <Text className="text-[13px] text-on-surface-variant" numberOfLines={2}>
            Una animación a pantalla completa para {props.recipient}
          </Text>
        </View>
        {selected ? (
          <Pressable testID="guino-vista-previa" onPress={() => replayWink(PREVIEW_SEED, selected)} className="h-[34px] flex-row items-center gap-1.5 rounded-full border border-outline/25 px-[13px]">
            <Play size={14} color={colors.primary} />
            <Text className="text-[13px] font-bold text-on-surface">Vista previa</Text>
          </Pressable>
        ) : null}
      </View>
      {props.onNudge ? (
        <Pressable testID="panel-zumbido" onPress={props.onNudge} className="mb-4 min-h-[56px] flex-row items-center gap-3.5 rounded-[22px] bg-surface px-4 active:opacity-80">
          <View className="h-10 w-10 items-center justify-center rounded-full bg-primary/10">
            <Vibrate size={20} color={colors.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="text-[15px] font-semibold text-on-surface">Zumbido</Text>
            <Text className="text-[12px] text-on-surface-variant" numberOfLines={1}>Sacude la pantalla de {props.recipient}</Text>
          </View>
        </Pressable>
      ) : null}
      {groups.map(({ key, title, winks }, groupIndex) => (
        <View key={key} testID={`grupo-guinos-${key}`} className="mb-4">
          <Text className="mb-2 px-1 text-[12px] font-extrabold uppercase tracking-wider text-on-surface-variant">{title}</Text>
          <View className="flex-row flex-wrap" style={{ gap: GAP }}>
            {winks.map((wink, index) => (
              // The first group's tiles rise when the tab opens (35 ms apart, the first ten).
              <Animated.View key={wink.id} entering={groupIndex === 0 ? itemEntering(index, reducedMotion) : undefined}>
                <WinkTile wink={wink} width={tile} active={wink.id === selected} onPick={() => pick(wink.id)} onSend={() => props.onSend(wink.id)} />
              </Animated.View>
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function WinkTile(props: { wink: Wink; width: number; active: boolean; onPick: () => void; onSend: () => void }) {
  const colors = useColores();
  const { wink } = props;
  return (
    <Pressable testID={`guino-${wink.id}`} onPress={props.onPick} style={{ width: props.width }} className={`items-center rounded-[18px] bg-surface px-1 py-2.5 ${props.active ? 'border-2 border-primary' : 'border-2 border-transparent'}`}>
      <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-full">
        {wink.kind === 'character' ? <WinkCharacter wink={wink} size={TILE_CHARACTER} /> : <Text style={{ fontSize: 36 }}>{wink.hero}</Text>}
      </View>
      <Text className="mt-1 min-h-[30px] text-center text-[12px] font-semibold leading-[15px] text-on-surface" numberOfLines={2}>
        {wink.name}
      </Text>
      {props.active ? (
        <Pressable testID={`enviar-guino-${wink.id}`} onPress={props.onSend} className="mt-1.5 h-9 w-full flex-row items-center justify-center gap-1 rounded-full bg-primary">
          <Send size={14} color={colors['on-primary']} />
          <Text className="text-[13px] font-bold text-on-primary">Enviar</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}
