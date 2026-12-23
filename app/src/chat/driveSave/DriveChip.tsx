import { createContext, useContext } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AlertTriangle, Check, Clock, Folder } from 'lucide-react-native';
import { driveCopyChip, type DriveCopy, type SpaceClientService } from '@lilachat/shared';
import { useColores, type Colores } from '../../ui/tema';

/**
 * Under a photo, video or album of a client's channel: where it was kept in a service's Drive and how it is going
 * (José 22/12, prototype `.dchip`). A tap opens «Cambiar en el Drive». Only for who sees the channel's Drive.
 */
export type DriveChipContextValue = { services: readonly SpaceClientService[]; open: (seqs: number[]) => void };
export const DriveChipContext = createContext<DriveChipContextValue | null>(null);

type ChipItem = { seq: number; driveCopy?: DriveCopy };
const ICON = 15;

/** Whether the row has a chip to draw: the time then goes on its own line, not over the photo. */
export function useHasDriveChip(items: readonly ChipItem[] | null): boolean {
  const context = useContext(DriveChipContext);
  return Boolean(context && items?.some((one) => one.driveCopy));
}

/** What a screen reader says of each state (and what the E2E waits for). */
const STATE_WORD: Record<string, string> = { done: 'guardado', saving: 'guardando', queued: 'en cola', failed: 'no se pudo guardar' };

function StateMark({ state, ink, colors }: { state: string; ink: string; colors: Colores }) {
  if (state === 'saving') return <ActivityIndicator size="small" color={ink} />;
  if (state === 'queued') return <Clock size={ICON} color={colors.warning} />;
  if (state === 'failed') return <AlertTriangle size={ICON} color={colors.error} />;
  return (
    <View className="h-[18px] w-[18px] items-center justify-center rounded-full bg-en-linea">
      <Check size={12} strokeWidth={3} color={colors['on-avatar']} />
    </View>
  );
}

export function DriveChipRow({ items, mine }: { items: readonly ChipItem[] | null; mine: boolean }) {
  const context = useContext(DriveChipContext);
  const colors = useColores();
  if (!context || !items) return null;
  const chip = driveCopyChip(items.map((one) => one.driveCopy), items.length, context.services);
  if (!chip) return null;
  const ink = mine ? colors['on-burbuja-propia'] : colors['on-surface-variant'];
  const seqs = items.filter((one) => one.driveCopy).map((one) => one.seq);
  return (
    <Animated.View entering={FadeInDown.duration(220)} className="px-1 pt-1.5">
      <Pressable testID={`drive-chip-${items[0]!.seq}`} accessibilityRole="button" accessibilityLabel={`En el Drive, ${STATE_WORD[chip.state] ?? chip.state}: ${chip.label}. Tocar para cambiar`} onPress={() => context.open(seqs)} className={`min-h-[34px] flex-row items-center gap-2 rounded-xl px-2.5 py-1.5 ${mine ? 'bg-white/10' : 'bg-black/5'}`}>
        <Folder size={ICON} color={ink} />
        <Text numberOfLines={1} className={`min-w-0 flex-1 text-[13px] font-bold ${mine ? 'text-on-burbuja-propia' : 'text-on-surface'}`}>{chip.label}</Text>
        <StateMark state={chip.state} ink={ink} colors={colors} />
      </Pressable>
    </Animated.View>
  );
}
