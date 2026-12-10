import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { debtDayLabel, debtMoney, debtMovementTitle, debtTimeline, formatClock, type Debt, type DebtMovement, type DebtTimelineRow } from '@lilachat/shared';
import { useConversacion } from '../contextoDeLaConversacion';
import { TarjetaCargando, TarjetaConFallo, TarjetaQueNoEsta } from '../tarjetas/EstadosDeTarjeta';
import type { MensajeEnPantalla } from '../types';
import { todayKey } from './debtFormat';
import { CARD, KICKER } from './DebtParts';
import { useDebt } from './debtStore';
import { useProofs } from './ProofViewer';

/** The card is published an instant before its movement says which message it is. */
const JUST_WRITTEN_MS = 8_000;
/** A longer note leaves the corner of the day and takes its own line. */
const SHORT_NOTE = 16;

export const movementOfMessage = (debt: Debt | null, seq: number): DebtMovement | undefined => debt?.movements.find((one) => one.seq === seq);

/** Money that left me goes on my side: what I pay when I owe, what I lend when they owe me. */
export const isOnMySide = (debt: Debt, movement: DebtMovement): boolean => (debt.direction === 'owe') === (movement.kind === 'payment');

/** True while a card this new may still be waiting for its movement. */
function useJustWritten(at: string): boolean {
  const [fresh, setFresh] = useState(() => Date.now() - new Date(at).getTime() < JUST_WRITTEN_MS);
  useEffect(() => {
    if (!fresh) return undefined;
    const timer = setTimeout(() => setFresh(false), JUST_WRITTEN_MS);
    return () => clearTimeout(timer);
  }, [fresh]);
  return fresh;
}

/** «Quedan…» on the last movement, «Quedaban…» on the ones before it; nothing on the loan that opened the debt. */
function leftLine(debt: Debt, rows: readonly DebtTimelineRow[], row: DebtTimelineRow): string | null {
  if (row.kind === 'loan' && row.leftAfterCents === row.cents) return null;
  const isLast = rows[0]?.id === row.id;
  if (isLast && row.leftAfterCents === 0) return 'Deuda pagada';
  return `${isLast ? 'Quedan' : 'Quedaban'} ${debtMoney(row.leftAfterCents, debt.currency)}`;
}

function MovementBody({ debt, row, rows, message }: { debt: Debt; row: DebtTimelineRow; rows: readonly DebtTimelineRow[]; message: MensajeEnPantalla }) {
  const proofs = useProofs(row.proofs ?? [], message);
  const shortNote = row.note && row.note.length <= SHORT_NOTE ? row.note : null;
  const left = leftLine(debt, rows, row);
  return (
    <>
      {/* On a phone the day sits in the corner and the amount under the title; on a computer they swap places (du-03 desktop). */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
        <p className={`${KICKER} col-start-1 row-start-1 flex min-w-0 items-center gap-1.5 lg:text-[14px] lg:font-semibold lg:normal-case lg:leading-5 lg:tracking-normal lg:text-on-surface ${row.kind === 'payment' ? 'text-on-surface' : ''}`}>
          {row.kind === 'payment' ? <CheckCircle2 size={17} className="shrink-0 text-en-linea" /> : null}
          <span className="truncate">{debtMovementTitle(debt, row.kind)}</span>
        </p>
        <p className="col-start-2 row-start-1 text-[12px] text-on-surface-variant lg:col-start-1 lg:row-start-2">{debtDayLabel(row.day, todayKey())}{shortNote ? ` · ${shortNote}` : ''}</p>
        <p className="col-start-1 row-start-2 min-h-[40px] whitespace-nowrap text-[24px] font-bold leading-10 tabular-nums lg:col-start-2 lg:row-start-1 lg:min-h-0 lg:text-[18px] lg:leading-6">{debtMoney(row.cents, debt.currency)}</p>
        {proofs.beside ? <div className="col-start-2 row-start-2 lg:col-start-1 lg:row-start-3 lg:mt-2">{proofs.beside}</div> : null}
      </div>
      {row.note && !shortNote ? <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-[18px] text-on-surface-variant">{row.note}</p> : null}
      {proofs.under}
      {left ? <p data-testid={`queda-${message.seq}`} className="mt-2.5 border-t border-outline/20 pt-2 text-[12px] tabular-nums text-on-surface-variant">{left}</p> : null}
      {proofs.viewer}
    </>
  );
}

/**
 * One movement of the debt, in the place of its message (design du-03): the one
 * whose `seq` is the message's. It reads the same debt the summary does.
 */
export function DebtMovementCard({ message }: { message: MensajeEnPantalla }) {
  const { jwt } = useConversacion();
  const { state, reload } = useDebt(jwt, message.ref?.id);
  const justWritten = useJustWritten(message.at);
  const rows = state.debt ? debtTimeline(state.debt.movements) : [];
  const row = rows.find((one) => one.seq === message.seq);
  const waiting = state.status === 'loading' || (state.status === 'ready' && justWritten);
  return (
    <div data-testid={`tarjeta-deuda-${message.seq}`} title={formatClock(message.at)} className={`${CARD} w-[310px] max-w-full p-3.5 lg:w-[448px] lg:p-4 text-on-surface shadow-sm`}>
      {state.debt && row ? (
        <MovementBody debt={state.debt} row={row} rows={rows} message={message} />
      ) : state.status === 'error' ? (
        <TarjetaConFallo texto="No se pudo cargar el movimiento." onReintentar={reload} />
      ) : waiting ? (
        <TarjetaCargando />
      ) : (
        <TarjetaQueNoEsta texto="Este movimiento se borró." />
      )}
    </div>
  );
}
