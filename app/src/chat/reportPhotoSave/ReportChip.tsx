import { createContext, useContext } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AlertTriangle, Check, Clock, FileText } from 'lucide-react-native';
import { reportCopyChip, type ReportCopy } from '@lilachat/shared';
import { useColores, type Colores } from '../../ui/tema';

/**
 * Under a photo or an album of a client's channel: the report (and tramo) it went to and how it is going (José 23/12,
 * prototype `.rchip`). A tap opens «En el informe». Only for who sees the service's reports.
 */
export type ReportChipContextValue = { open: (seqs: number[]) => void };
export const ReportChipContext = createContext<ReportChipContextValue | null>(null);

type ChipItem = { seq: number; reportCopies?: ReportCopy[] };
const ICON = 15;

/** Whether the row has a report chip to draw: the time then goes on its own line, not over the photo. */
export function useHasReportChip(items: readonly ChipItem[] | null): boolean {
  const context = useContext(ReportChipContext);
  return Boolean(context && items?.some((one) => one.reportCopies?.length));
}

/** What a screen reader says of each state (and what the E2E waits for). */
const STATE_WORD: Record<string, string> = { done: 'agregada', saving: 'agregando', queued: 'en cola', failed: 'no se pudo agregar' };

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

export function ReportChipRow({ items, mine }: { items: readonly ChipItem[] | null; mine: boolean }) {
  const context = useContext(ReportChipContext);
  const colors = useColores();
  if (!context || !items) return null;
  const chip = reportCopyChip(items.map((one) => one.reportCopies), items.length);
  if (!chip) return null;
  const ink = mine ? colors['on-burbuja-propia'] : colors['on-surface-variant'];
  const seqs = items.filter((one) => one.reportCopies?.length).map((one) => one.seq);
  return (
    <Animated.View entering={FadeInDown.duration(220)} className="px-1 pt-1.5">
      <Pressable testID={`informe-chip-${items[0]!.seq}`} accessibilityRole="button" accessibilityLabel={`En el informe, ${STATE_WORD[chip.state] ?? chip.state}: ${chip.label}. Tocar para ver o quitar`} onPress={() => context.open(seqs)} className={`min-h-[34px] flex-row items-center gap-2 rounded-xl px-2.5 py-1.5 ${mine ? 'bg-white/10' : 'bg-black/5'}`}>
        <FileText size={ICON} color={ink} />
        <Text numberOfLines={1} className={`min-w-0 flex-1 text-[13px] font-bold ${mine ? 'text-on-burbuja-propia' : 'text-on-surface'}`}>{chip.label}</Text>
        <StateMark state={chip.state} ink={ink} colors={colors} />
      </Pressable>
    </Animated.View>
  );
}
