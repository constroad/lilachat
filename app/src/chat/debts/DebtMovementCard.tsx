import { Pressable, Text, View } from 'react-native';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import { debtDayLabel, debtMoney, debtMovementTitle, limaDayKey, type Debt, type DebtTimelineRow, type MessageRef } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { TABULAR } from './DebtFields';
import { movementOfCard } from './debtLabels';
import { DebtProofs } from './DebtProofs';
import { useDebt } from './useDebt';

/** A note this short goes beside the day («15 nov · Yape»); a longer one has its own line. */
const SHORT_NOTE = 10;

/**
 * Which side the card goes on: the money I gave on my side, the one I received
 * on the other (design du-03). Every other message keeps the side of its author,
 * and so does a card that a thread draws on the left.
 */
export function useCardOnMySide(item: { seq: number; ref?: MessageRef }, jwt: string, mine: boolean): boolean {
  const { debt } = useDebt(item.ref?.tipo === 'deuda' ? item.ref.id : undefined, jwt);
  const movement = debt ? movementOfCard(debt, item.seq) : null;
  if (!mine || !debt || !movement) return mine;
  return (debt.direction === 'owe') === (movement.kind === 'payment');
}

/** A movement in its debt's chat: what it was, how much, its day, its proofs and what was left. All the cards share one read (`useDebt`). */
export function DebtMovementCard(props: { debtId: string; seq: number; jwt: string; onLongPress?: () => void }) {
  const { debt, failed, retry } = useDebt(props.debtId, props.jwt);
  if (debt === undefined) {
    return failed ? (
      <Pressable testID={`deuda-reintentar-${props.seq}`} onPress={retry} onLongPress={props.onLongPress} className="min-h-[48px] justify-center rounded-[22px] bg-surface px-4">
        <Text className="text-[14px] text-on-surface-variant">No se pudo cargar el movimiento. Toca para reintentar.</Text>
      </Pressable>
    ) : (
      <View className="h-28 rounded-[22px] bg-surface-variant" />
    );
  }
  const movement = debt ? movementOfCard(debt, props.seq) : null;
  if (!debt || !movement) return <Text testID={`deuda-borrado-${props.seq}`} className="px-1 text-[14px] italic text-on-surface-variant">Este movimiento se borró.</Text>;
  return <MovementCard debt={debt} movement={movement} onLongPress={props.onLongPress} />;
}

function MovementCard({ debt, movement, onLongPress }: { debt: Debt; movement: DebtTimelineRow; onLongPress?: () => void }) {
  const colors = useColores();
  const day = debtDayLabel(movement.day, limaDayKey(new Date()));
  const { note } = movement;
  const Direction = movement.kind === 'payment' ? ArrowDownLeft : ArrowUpRight;
  const besideDay = note && note.length <= SHORT_NOTE ? ` · ${note}` : '';
  const isFirstLoan = movement.kind === 'loan' && movement.leftAfterCents === movement.cents;
  return (
    <View testID={`deuda-movimiento-${movement.seq}`} className="gap-1.5 rounded-[22px] bg-surface p-3.5">
      <View className="flex-row items-center gap-2">
        <Direction size={18} color={colors.primary} />
        <Text className="min-w-0 flex-1 text-[13px] font-semibold text-on-surface-variant" numberOfLines={2}>{debtMovementTitle(debt, movement.kind)}</Text>
        <Text className="text-[13px] text-on-surface-variant">{`${day}${besideDay}`}</Text>
      </View>
      <Text style={TABULAR} className="text-[26px] font-extrabold tracking-tight text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{debtMoney(movement.cents, debt.currency)}</Text>
      {note && !besideDay ? <Text className="text-[14px] leading-5 text-on-surface">{note}</Text> : null}
      <DebtProofs proofs={movement.proofs ?? []} when={day} onLongPress={onLongPress} />
      {isFirstLoan ? null : (
        <View className="mt-1 border-t border-outline/15 pt-2">
          <Text testID={`deuda-queda-${movement.seq}`} style={TABULAR} className="text-[14px] text-on-surface-variant">{`Queda ${debtMoney(movement.leftAfterCents, debt.currency)}`}</Text>
        </View>
      )}
    </View>
  );
}
