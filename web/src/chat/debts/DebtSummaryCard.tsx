import type { ReactNode } from 'react';
import { Bell, CheckCircle2, ChevronDown, ChevronUp, Pencil } from 'lucide-react';
import { debtLeftLabel, debtLongDay, debtMoney, debtSummary, type Debt, type DebtSummary } from '@lilachat/shared';
import { Cta, TextLink } from '../../ui/form/FormActions';
import { FormRow } from '../../ui/form/FormCard';
import { useCardFold } from './debtCardFold';
import type { DebtState } from './debtStore';
import { todayKey } from './debtFormat';
import { DebtProgress } from './DebtParts';
import { lendMoreLabel } from './MovementDialogs';

type Actions = { onPay: () => void; /** «Me prestó más». */ onLend: () => void; onMovements: () => void; /** The next payment was touched: its amount and its dates are changed there. */ onPlan: () => void };

/** One row: what is left (or that it is paid) and the chevron that opens the card. */
function FoldedRow({ debt, summary, testId, onOpen }: { debt: Debt; summary: DebtSummary; testId: string; onOpen: () => void }) {
  return (
    <button type="button" data-testid={testId} aria-expanded={false} onClick={onOpen} className="flex min-h-[52px] w-full items-center gap-2 rounded-[26px] bg-surface px-5 text-left hover:bg-surface-variant">
      <span className="min-w-0 flex-1 truncate text-sm text-on-surface-variant">{summary.settled ? 'Deuda pagada' : debtLeftLabel(debt.direction)}</span>
      <span className="shrink-0 text-base font-extrabold tabular-nums">{debtMoney(summary.settled ? summary.lentCents : summary.leftCents, debt.currency)}</span>
      <ChevronDown size={20} className="shrink-0 text-on-surface-variant" />
    </button>
  );
}

function Headline({ debt, summary }: { debt: Debt; summary: DebtSummary }) {
  const lent = debtMoney(summary.lentCents, debt.currency);
  return (
    <>
      {summary.settled ? (
        <p className="flex items-center gap-2 text-[28px] font-extrabold leading-[42px] tracking-[-0.02em]"><CheckCircle2 size={26} className="shrink-0 text-primary" />Deuda pagada</p>
      ) : (
        <p data-testid="deuda-falta" className="truncate text-4xl font-extrabold leading-[42px] tabular-nums tracking-[-0.03em]">{debtMoney(summary.leftCents, debt.currency)}</p>
      )}
      <p className="text-sm tabular-nums text-on-surface-variant">{`${summary.settled ? lent : `de ${lent}`} · ${summary.percent} % pagado`}</p>
    </>
  );
}

function NextDue({ debt, due, onPlan }: { debt: Debt; due: NonNullable<DebtSummary['nextDue']>; onPlan: () => void }) {
  const day = debtLongDay(due.day, todayKey());
  const amount = debtMoney(due.cents, debt.currency);
  const detail = due.overdue ? `Venció el ${day}` : day;
  return <FormRow testId="deuda-proximo" Icon={Bell} title="Próximo pago" detail={detail} detailTone={due.overdue ? 'error' : 'muted'} value={amount} valueTone="muted" right={<Pencil size={18} className="shrink-0 text-on-surface-variant" />} label={`Próximo pago: ${detail}, ${amount}. Cambiar la cuota y sus fechas`} onClick={onPlan} />;
}

/** On a computer the buttons go beside the card, so the messages keep their room. */
function OpenCard({ debt, summary, onFold, onPay, onLend, onMovements, onPlan }: Actions & { debt: Debt; summary: DebtSummary; onFold: () => void }) {
  return (
    <div data-testid="tarjeta-resumen-deuda" className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
      <div className="min-w-0 overflow-hidden rounded-[26px] bg-surface lg:flex-1">
        <div className="px-5 pb-4 pt-1.5">
          <div className="-mr-4 flex items-center">
            <p className="min-w-0 flex-1 truncate text-base text-on-surface-variant">{summary.settled ? 'Resumen' : debtLeftLabel(debt.direction)}</p>
            <TextLink testId="btn-ver-movimientos" tone="accent" onClick={onMovements}>Movimientos</TextLink>
            <button type="button" data-testid="btn-plegar-deuda" aria-expanded aria-label="Plegar el resumen" title="Plegar" onClick={onFold} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-background">
              <ChevronUp size={20} />
            </button>
          </div>
          <Headline debt={debt} summary={summary} />
          <div className="mt-3"><DebtProgress percent={summary.percent} /></div>
        </div>
        {summary.nextDue ? <NextDue debt={debt} due={summary.nextDue} onPlan={onPlan} /> : null}
      </div>
      {summary.settled ? null : (
        <div className="flex gap-2.5 lg:w-[220px] lg:shrink-0 lg:flex-col">
          <Cta testId="btn-registrar-pago" onClick={onPay}>Registrar pago</Cta>
          <Cta tone="card" testId="btn-resumen-presto-mas" onClick={onLend}>{lendMoreLabel(debt)}</Cta>
        </div>
      )}
    </div>
  );
}

/**
 * What is left of the debt, fixed under the header of its chat (prototype `dchat`).
 * It folds to one row with its chevron, remembered per chat, and on its own
 * while the phone's keyboard is open (`index.css`).
 */
export function DebtSummaryCard({ chatId, state, onRetry, ...actions }: Actions & { chatId: string; state: DebtState; onRetry: () => void }) {
  const [folded, setFolded] = useCardFold(chatId);
  const { debt } = state;
  if (state.status === 'gone') return null;
  if (!debt) {
    return (
      <Band>
        {state.status === 'error' ? (
          <div role="alert" data-testid="deuda-con-fallo" className="flex min-h-[52px] items-center gap-2 rounded-[26px] bg-surface pl-5 pr-2 text-sm">
            <span className="min-w-0 flex-1 text-on-surface-variant">{state.message ?? 'No se pudo cargar la deuda.'}</span>
            <TextLink testId="btn-reintentar-deuda" tone="accent" onClick={onRetry}>Reintentar</TextLink>
          </div>
        ) : (
          <div data-testid="deuda-cargando" className={`animate-pulse rounded-[26px] bg-surface motion-reduce:animate-none ${folded ? 'h-[52px]' : 'h-[280px] lg:h-[216px]'}`} />
        )}
      </Band>
    );
  }
  const summary = debtSummary(debt, todayKey());
  if (folded) return <Band><FoldedRow debt={debt} summary={summary} testId="btn-abrir-deuda" onOpen={() => setFolded(false)} /></Band>;
  // Opening it while writing puts the keyboard away, and the card comes back by itself.
  const stopWriting = () => document.activeElement instanceof HTMLElement && document.activeElement.blur();
  return (
    <Band>
      <div className="debt-summary-chosen"><OpenCard debt={debt} summary={summary} onFold={() => setFolded(true)} {...actions} /></div>
      <div className="debt-summary-row-typing"><FoldedRow debt={debt} summary={summary} testId="deuda-fila-al-escribir" onOpen={stopWriting} /></div>
    </Band>
  );
}

function Band({ children }: { children: ReactNode }) {
  return <section aria-label="Resumen de la deuda" data-testid="resumen-deuda" className="relative z-[5] shrink-0 bg-background px-4 pb-3 pt-2 lg:px-6">{children}</section>;
}
