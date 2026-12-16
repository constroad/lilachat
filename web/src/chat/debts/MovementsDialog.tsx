import { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Bell, BellOff, Paperclip, Share2 } from 'lucide-react';
import { debtLongDay, debtMoney, debtStatement, debtSummary, debtTimeline, type Debt, type DebtTimelineRow } from '@lilachat/shared';
import { Cta } from '../../ui/form/FormActions';
import { FormCard, FormRow, FormStack } from '../../ui/form/FormCard';
import { copiarTexto } from '../copiarTexto';
import { todayKey } from './debtFormat';
import { DebtDialog } from './DebtParts';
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
    <dl data-testid="cifras-deuda" className={`grid rounded-[26px] bg-surface px-2 ${stacked ? 'grid-cols-1 py-2' : 'grid-cols-3'}`}>
      {figures.map((one) => (
        <div key={one.label} className={stacked ? 'flex items-baseline justify-between gap-2 px-3 py-2' : 'min-w-0 px-2.5 py-4'}>
          <dt className="text-[13px] text-on-surface-variant">{one.label}</dt>
          <dd className={`whitespace-nowrap font-extrabold tabular-nums tracking-tight ${longest > ROOMY ? 'text-[13px] sm:text-[15px]' : 'text-base'} ${one.accent ? 'text-primary' : ''}`}>{one.text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The first loan is the whole story of its row: what is left is the loan itself. */
const opensTheDebt = (row: DebtTimelineRow) => row.kind === 'loan' && row.leftAfterCents === row.cents;

function MovementRow({ debt, row, focused, onEdit }: { debt: Debt; row: DebtTimelineRow; focused: boolean; onEdit: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) holder.current?.querySelector('button')?.focus();
  }, [focused]);
  const payment = row.kind === 'payment';
  const detail = [debtLongDay(row.day, todayKey()), opensTheDebt(row) ? '' : `queda ${debtMoney(row.leftAfterCents, debt.currency)}`, row.note ?? ''].filter(Boolean).join(' · ');
  const clip = row.proofs?.length ? <Paperclip data-testid={`clip-${row.id}`} size={16} aria-label="Con comprobante" className="shrink-0 text-on-surface-variant" /> : null;
  return (
    <div ref={holder}>
      <FormRow testId={`movimiento-${row.id}`} Icon={payment ? ArrowDownLeft : ArrowUpRight} title={payment ? 'Pago' : 'Préstamo'} detail={<span className="line-clamp-2 tabular-nums">{detail}</span>} value={debtMoney(row.cents, debt.currency)} valueTone="muted" right={clip} onClick={onEdit} />
    </div>
  );
}

function ReminderRow({ debt, onPlan }: { debt: Debt; onPlan: () => void }) {
  const rings = Boolean(debt.plan && debt.remind);
  return <FormCard testId="fila-recordatorio"><FormRow testId="btn-cambiar-recordatorio" Icon={rings ? Bell : BellOff} title={rings ? `Recordatorio: cada día ${debt.plan!.dueDay}, 9:00 a. m.` : 'Recordatorio apagado'} value="Cambiar" onClick={onPlan} /></FormCard>;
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
    <div aria-live="polite" className="min-w-0 flex-1"><Cta tone="card" testId="btn-copiar-resumen" onClick={() => void copy()}>{outcome === 'copied' ? 'Copiado' : outcome === 'failed' ? 'No se pudo copiar' : 'Copiar resumen'}</Cta></div>
  );
}

/** «Movimientos» (prototype `dchat`; a window of its own because the chat keeps its messages): the whole account, each row correctable. */
export function MovementsDialog({ debt, focusId, onEdit, onLendMore, onPlan, onClose }: Props) {
  const statement = debtStatement(debt, todayKey());
  const { settled } = debtSummary(debt, todayKey());
  return (
    <DebtDialog title="Movimientos" subtitle={debt.person} action={<ShareButton text={statement} />} onClose={onClose}>
      <FormStack>
        <Figures debt={debt} />
        <FormCard testId="lista-movimientos">
          {debtTimeline(debt.movements).map((row) => <MovementRow key={row.id} debt={debt} row={row} focused={row.id === focusId} onEdit={() => onEdit(row.id)} />)}
        </FormCard>
        <div className="flex gap-2.5">
          <div className="min-w-0 flex-1"><Cta tone="card" testId="btn-presto-mas" onClick={onLendMore}>{lendMoreLabel(debt)}</Cta></div>
          <CopyButton text={statement} />
        </div>
        {settled ? null : <ReminderRow debt={debt} onPlan={onPlan} />}
      </FormStack>
    </DebtDialog>
  );
}
