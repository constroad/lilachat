import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { debtSummary, type Debt, type DebtProof } from '@lilachat/shared';
import type { ChatSummary, MensajeEnPantalla } from '../types';
import { todayKey } from './debtFormat';
import { DebtSummaryCard } from './DebtSummaryCard';
import { useDebt } from './debtStore';
import { EditMovementDialog, LendMoreDialog } from './MovementDialogs';
import { MovementsDialog } from './MovementsDialog';
import { proofOf } from './proofOf';
import { PaymentDialog } from './PaymentDialog';
import { PlanDialog } from './PlanDialog';

/** One dialog at a time; what opens from «Movimientos» goes back to it. */
type DebtScreen = { name: 'payment'; proof?: DebtProof } | { name: 'movements'; focusId?: string } | { name: 'lend'; fromSummary?: boolean } | { name: 'plan'; /** Opened from the summary, so it closes to the chat. */ fromSummary?: boolean } | { name: 'edit'; movementId: string };

function DebtScreens(props: { debt: Debt; jwt: string; screen: DebtScreen; go: (screen: DebtScreen | null) => void; onNotice: (text: string) => void }) {
  const { debt, jwt, screen, go, onNotice } = props;
  const back = () => go({ name: 'movements' });
  const common = { debt, jwt, onNotice, onClose: back, onSaved: back };
  if (screen.name === 'payment') return <PaymentDialog debt={debt} jwt={jwt} proof={screen.proof} onNotice={onNotice} onClose={() => go(null)} onSaved={() => go(null)} />;
  if (screen.name === 'lend' || screen.name === 'plan') {
    const leave = () => (screen.fromSummary ? go(null) : back());
    return screen.name === 'lend' ? <LendMoreDialog {...common} onClose={leave} onSaved={leave} /> : <PlanDialog debt={debt} jwt={jwt} onClose={leave} onSaved={leave} />;
  }
  const movement = screen.name === 'edit' ? debt.movements.find((one) => one.id === screen.movementId) : undefined;
  if (movement) {
    const toRow = () => go({ name: 'movements', focusId: movement.id });
    return <EditMovementDialog key={movement.id} {...common} movement={movement} onClose={toRow} onSaved={toRow} />;
  }
  return (
    <MovementsDialog debt={debt} focusId={screen.name === 'movements' ? screen.focusId : undefined} onEdit={(movementId) => go({ name: 'edit', movementId })} onLendMore={() => go({ name: 'lend' })} onPlan={() => go({ name: 'plan' })} onClose={() => go(null)} />
  );
}

/**
 * What a notes chat gains when it is a debt (`chat.debtId`): the fixed summary,
 * its dialogs and «Registrar como pago» on a file. Any other chat gets nothing
 * and asks nothing.
 */
export function useDebtChat(params: { chat: ChatSummary; jwt: string; onNotice: (text: string) => void }): { summary: ReactNode; dialogs: ReactNode; onRegisterPayment?: (message: MensajeEnPantalla) => void } {
  const { chat, jwt, onNotice } = params;
  const { state, reload } = useDebt(jwt, chat.debtId);
  const [screen, setScreen] = useState<DebtScreen | null>(null);
  useEffect(() => {
    setScreen(null);
  }, [chat.id]);
  const registerPayment = useCallback((message: MensajeEnPantalla) => {
    const proof = proofOf(message);
    if (proof) setScreen({ name: 'payment', proof });
  }, []);
  if (!chat.debtId) return { summary: null, dialogs: null };
  const { debt } = state;
  const open = debt !== null && !debtSummary(debt, todayKey()).settled;
  return {
    summary: <DebtSummaryCard chatId={chat.id} state={state} onRetry={reload} onPay={() => setScreen({ name: 'payment' })} onLend={() => setScreen({ name: 'lend', fromSummary: true })} onMovements={() => setScreen({ name: 'movements' })} onPlan={() => setScreen({ name: 'plan', fromSummary: true })} />,
    dialogs: debt && screen ? <DebtScreens debt={debt} jwt={jwt} screen={screen} go={setScreen} onNotice={onNotice} /> : null,
    onRegisterPayment: open ? registerPayment : undefined,
  };
}
