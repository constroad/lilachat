import { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, Paperclip, Share2 } from 'lucide-react';
import { debtDayLabel, debtMoney, debtStatement, debtSummary, debtTimeline, type Debt, type DebtTimelineRow } from '@lilachat/shared';
import { copiarTexto } from '../copiarTexto';
import { todayKey } from './debtFormat';
import { CARD, DebtDialog, THIN_BUTTON } from './DebtParts';
import { lendMoreLabel } from './MovementDialogs';

type Props = {
  debt: Debt;
  /** The row to come back to after correcting it. */
  focusId?: string;
  onEdit: (movementId: string) => void;
  onLendMore: () => void;
  onPlan: () => void;
  onClose: () => void;
};

const COPIED_MS = 2000;
/** «S/ 125,000.00» still fits a third of a phone; longer figures go one under the other. */
const FITS_A_THIRD = 13;
const ROOMY = 11;

function Figures({ debt }: { debt: Debt }) {
  const { lentCents, paidCents, leftCents } = debtSummary(debt, todayKey());
  const owe = debt.direction === 'owe';
  const figures = [
    { label: owe ? 'Me prestó' : 'Le presté', text: debtMoney(lentCents, debt.currency) },
    { label: owe ? 'Pagué' : 'Me pagó', text: debtMoney(paidCents, debt.currency) },
    { label: 'Me falta', text: debtMoney(leftCents, debt.currency), accent: true },
  ];
  const longest = Math.max(...figures.map((one) => one.text.length));
  const stacked = longest > FITS_A_THIRD;
  return (
    <dl data-testid="cifras-deuda" className={`${CARD} grid ${stacked ? 'grid-cols-1 divide-y' : 'grid-cols-3 divide-x'} divide-outline/20`}>
      {figures.map((one) => (
        <div key={one.label} className={stacked ? 'flex items-baseline justify-between gap-2 px-3 py-2' : 'min-w-0 px-2.5 py-3.5'}>
          <dt className="text-[12px] text-on-surface-variant">{one.label}</dt>
          <dd className={`whitespace-nowrap font-bold tabular-nums tracking-tight ${longest > ROOMY ? 'text-[12px] sm:text-[14px]' : 'text-[14px]'} ${one.accent ? 'text-primary' : ''}`}>{one.text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The first loan is the whole story of its row: what is left is the loan itself. */
const opensTheDebt = (row: DebtTimelineRow) => row.kind === 'loan' && row.leftAfterCents === row.cents;

function MovementRow({ debt, row, focused, onEdit }: { debt: Debt; row: DebtTimelineRow; focused: boolean; onEdit: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focused) button.current?.focus();
  }, [focused]);
  const day = debtDayLabel(row.day, todayKey());
  const payment = row.kind === 'payment';
  const clip = row.proofs?.length ? <Paperclip data-testid={`clip-${row.id}`} size={14} aria-label="Con comprobante" className="shrink-0 text-on-surface-variant" /> : null;
  return (
    <button ref={button} type="button" data-testid={`movimiento-${row.id}`} onClick={onEdit} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-background">
      {opensTheDebt(row) ? (
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[14px]"><span className="truncate">{day} · Préstamo</span>{clip}</span>
      ) : (
        <>
          <span className="w-12 shrink-0 text-[13px] leading-4 text-on-surface-variant">{day}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[14px] font-semibold">{payment ? 'Pago' : 'Préstamo'}{clip}</span>
            <span className="block truncate text-[12px] tabular-nums text-on-surface-variant">Queda {debtMoney(row.leftAfterCents, debt.currency)}</span>
          </span>
        </>
      )}
      <span className={`shrink-0 text-[14px] font-bold tabular-nums ${payment ? 'text-en-linea' : ''}`}>{payment ? '−' : '+'} {debtMoney(row.cents, debt.currency)}</span>
    </button>
  );
}

function ReminderRow({ debt, onPlan }: { debt: Debt; onPlan: () => void }) {
  const rings = Boolean(debt.plan && debt.remind);
  const Icon = rings ? Bell : BellOff;
  return (
    <div data-testid="fila-recordatorio" className={`${CARD} flex min-h-[56px] items-center gap-3 px-4`}>
      <Icon size={18} className="shrink-0 text-on-surface-variant" />
      <span className="min-w-0 flex-1 text-[13px]">{rings ? `Recordatorio: cada día ${debt.plan!.dueDay}, 9:00 a. m.` : 'Recordatorio: apagado'}</span>
      <button type="button" data-testid="btn-cambiar-recordatorio" onClick={onPlan} className="min-h-[44px] shrink-0 rounded-lg px-2 text-[13px] font-semibold text-primary hover:bg-primary/10">
        Cambiar
      </button>
    </div>
  );
}

/** Sharing the account as text, where the browser has a share sheet. */
function ShareButton({ text }: { text: string }) {
  if (typeof navigator.share !== 'function') return null;
  const share = () =>
    navigator.share({ text }).catch((error: unknown) => {
      // Closing the share sheet is not a failure.
      if (error instanceof Error && error.name !== 'AbortError') console.warn('[debts] could not share:', error.message);
    });
  return (
    <button type="button" data-testid="btn-compartir-resumen" aria-label="Compartir resumen" title="Compartir resumen" onClick={() => void share()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-background">
      <Share2 size={20} />
    </button>
  );
}

function CopyButton({ text }: { text: string }) {
  const [outcome, setOutcome] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (outcome === 'idle') return undefined;
    const timer = setTimeout(() => setOutcome('idle'), COPIED_MS);
    return () => clearTimeout(timer);
  }, [outcome]);
  const copy = async () => setOutcome((await copiarTexto(text)) ? 'copied' : 'failed');
  return (
    <button type="button" data-testid="btn-copiar-resumen" aria-live="polite" onClick={() => void copy()} className={THIN_BUTTON}>
      {outcome === 'copied' ? 'Copiado' : outcome === 'failed' ? 'No se pudo copiar' : 'Copiar resumen'}
    </button>
  );
}

/** «Movimientos» (design du-05): the whole account, each row correctable. */
export function MovementsDialog({ debt, focusId, onEdit, onLendMore, onPlan, onClose }: Props) {
  const statement = debtStatement(debt, todayKey());
  const { settled } = debtSummary(debt, todayKey());
  return (
    <DebtDialog title="Movimientos" subtitle={debt.person} action={<ShareButton text={statement} />} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Figures debt={debt} />
        <div data-testid="lista-movimientos" className={`${CARD} divide-y divide-outline/20 overflow-hidden`}>
          {debtTimeline(debt.movements).map((row) => (
            <MovementRow key={row.id} debt={debt} row={row} focused={row.id === focusId} onEdit={() => onEdit(row.id)} />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" data-testid="btn-presto-mas" onClick={onLendMore} className={THIN_BUTTON}>{lendMoreLabel(debt)}</button>
          <CopyButton text={statement} />
        </div>
        {settled ? null : <ReminderRow debt={debt} onPlan={onPlan} />}
      </div>
    </DebtDialog>
  );
}
