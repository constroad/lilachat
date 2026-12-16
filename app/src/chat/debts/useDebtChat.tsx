import { useState, type ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MAX_DEBT_PROOFS } from '@lilachat/shared';
import type { ChatMessage } from '../useChat';
import { canBeProof } from './debtForm';
import { DebtMovementsScreen } from './DebtMovementsScreen';
import { DebtSummaryCard } from './DebtSummaryCard';
import { MovementSheet } from './MovementSheet';
import type { PickedMessage } from './ProofField';
import { ReminderSheet } from './ReminderSheet';
import { useDebt } from './useDebt';

type Params = { debtId?: string; jwt: string; /** The messages chosen with a long press. */ selected: readonly ChatMessage[]; clearSelection: () => void };
export type DebtChat = { /** The account, fixed under the header. */ card: ReactElement | null; screens: ReactElement | null; /** Whose initials the header draws. */ person?: string };

const asPicked = (message: ChatMessage): PickedMessage => ({ seq: message.seq, name: message.media?.fileName ?? 'archivo', ...(message.kind === 'image' ? { thumb: message.media?.thumbUrl ?? message.media?.url } : {}) });

/** The place of the summary while it arrives, so the conversation does not jump when it does. */
function SummaryPending({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <View className="bg-fondo-chat px-3 py-2">
      {failed ? (
        <Pressable testID="deuda-resumen-reintentar" accessibilityRole="button" onPress={onRetry} className="min-h-[64px] justify-center rounded-[26px] bg-surface px-5">
          <Text className="text-[14px] text-on-surface-variant">No se pudo cargar la deuda. Toca para reintentar.</Text>
        </Pressable>
      ) : (
        <View testID="deuda-resumen-cargando" className="h-[278px] rounded-[26px] bg-surface-variant" />
      )}
    </View>
  );
}

/**
 * All that a debt's chat adds to the conversation (spec DEUDAS-PERSONALES §4):
 * the fixed summary, «Registrar pago», «Me prestó más» and «Movimientos». With files of the chat
 * selected, the main button registers them as a payment.
 */
export function useDebtChat({ debtId, jwt, selected, clearSelection }: Params): DebtChat {
  const { debt, failed, retry } = useDebt(debtId, jwt);
  const [open, setOpen] = useState<{ picked: readonly PickedMessage[] } | 'loan' | 'movements' | 'plan' | null>(null);
  if (!debt) return { card: debtId && debt === undefined ? <SummaryPending failed={failed} onRetry={retry} /> : null, screens: null };
  const asPayment = selected.length > 0 && selected.every(canBeProof);
  const pay = () => {
    setOpen({ picked: asPayment ? selected.slice(0, MAX_DEBT_PROOFS).map(asPicked) : [] });
    if (asPayment) clearSelection();
  };
  const close = () => setOpen(null);
  const screenOf = (shown: NonNullable<typeof open>) => {
    if (shown === 'movements') return <DebtMovementsScreen debt={debt} jwt={jwt} onClose={close} />;
    if (shown === 'plan') return <ReminderSheet debt={debt} jwt={jwt} onClose={close} />;
    return <MovementSheet debt={debt} jwt={jwt} request={shown === 'loan' ? { kind: 'loan' } : { kind: 'payment', picked: shown.picked }} onClose={close} />;
  };
  return {
    person: debt.person,
    card: <DebtSummaryCard debt={debt} asPayment={asPayment} onPay={pay} onLoan={() => setOpen('loan')} onMovements={() => setOpen('movements')} onPlan={() => setOpen('plan')} />,
    screens: open ? screenOf(open) : null,
  };
}
