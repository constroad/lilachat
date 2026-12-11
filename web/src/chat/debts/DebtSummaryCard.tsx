import type { ReactNode } from 'react';
import { Bell, CheckCircle2, ChevronDown, ChevronUp, Pencil, TriangleAlert } from 'lucide-react';
import { debtDayLabel, debtLeftLabel, debtMoney, debtSummary, type Debt, type DebtSummary } from '@lilachat/shared';
import { useCardFold } from './debtCardFold';
import type { DebtState } from './debtStore';
import { todayKey } from './debtFormat';
import { CARD, DebtProgress, KICKER, PRIMARY_BUTTON, THIN_BUTTON } from './DebtParts';

type Actions = { onPay: () => void; onMovements: () => void; /** The next payment was touched: its amount and its dates are changed there. */ onPlan: () => void };

/** One row: what is left (or that it is paid) and the chevron that opens the card. */
function FoldedRow({ debt, summary, testId, onOpen }: { debt: Debt; summary: DebtSummary; testId: string; onOpen: () => void }) {
  return (
    <button type="button" data-testid={testId} aria-expanded={false} onClick={onOpen} className={`${CARD} flex min-h-[44px] w-full items-center gap-2 px-4 text-left shadow-sm`}>
      <span className="min-w-0 flex-1 truncate text-[13px] text-on-surface-variant">{summary.settled ? 'Deuda pagada' : debtLeftLabel(debt.direction)}</span>
      <span className="shrink-0 text-[15px] font-bold tabular-nums">{debtMoney(summary.settled ? summary.lentCents : summary.leftCents, debt.currency)}</span>
      <ChevronDown size={18} className="shrink-0 text-on-surface-variant" />
    </button>
  );
}

function Headline({ debt, summary }: { debt: Debt; summary: DebtSummary }) {
  if (summary.settled) {
    return (
      <p className="flex items-center gap-2 text-[24px] lg:col-start-1 font-extrabold leading-[38px] tracking-tight">
        <CheckCircle2 size={24} className="shrink-0 text-en-linea" />
        Deuda pagada
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 lg:col-start-1 lg:justify-start lg:gap-x-3">
      <p data-testid="deuda-falta" className="text-[32px] font-extrabold leading-[38px] tabular-nums tracking-tight">{debtMoney(summary.leftCents, debt.currency)}</p>
      <p className="text-[14px] tabular-nums text-on-surface-variant">de {debtMoney(summary.lentCents, debt.currency)}</p>
    </div>
  );
}

function NextDue({ debt, summary, onPlan }: { debt: Debt; summary: DebtSummary; onPlan: () => void }) {
  const due = summary.nextDue;
  if (!due) return null;
  const day = debtDayLabel(due.day, todayKey());
  const Icon = due.overdue ? TriangleAlert : Bell;
  return (
    <button type="button" data-testid="deuda-proximo" title="Cambiar la cuota y sus fechas" onClick={onPlan} className={`flex min-h-[44px] w-full items-center gap-2 border-t border-outline/20 py-2.5 text-left text-[14px] hover:text-primary lg:w-auto font-medium tabular-nums lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mr-9 lg:self-start lg:rounded-lg lg:border-0 lg:bg-background lg:px-3 lg:py-1.5 lg:text-[12px] ${due.overdue ? 'text-warning' : ''}`}>
      <Icon size={18} className={`shrink-0 ${due.overdue ? '' : 'text-on-surface-variant'}`} />
      {due.overdue ? `Venció el ${day}` : `Próximo: ${day}`} · {debtMoney(due.cents, debt.currency)}
      <Pencil size={16} className="ml-auto shrink-0 text-primary" />
    </button>
  );
}

function OpenCard({ debt, summary, onFold, onPay, onMovements, onPlan }: Actions & { debt: Debt; summary: DebtSummary; onFold: () => void }) {
  return (
    <div data-testid="tarjeta-resumen-deuda" className={`${CARD} relative p-4 shadow-sm`}>
      {/* The whole corner folds the card: a finger does not have to hit the arrow. */}
      <button type="button" data-testid="btn-plegar-deuda" aria-expanded aria-label="Plegar el resumen" title="Plegar" onClick={onFold} className="absolute right-1 top-0.5 grid h-11 w-11 place-items-center rounded-full text-on-surface-variant hover:bg-background">
        <ChevronUp size={18} />
      </button>
      {/* On a computer the next instalment goes to the corner and the buttons keep their own width (du-03 desktop). */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto]">
        <p className={`${KICKER} mb-1 pr-10 lg:col-start-1 lg:pr-0`}>{summary.settled ? debtMoney(summary.lentCents, debt.currency) : debtLeftLabel(debt.direction)}</p>
        <Headline debt={debt} summary={summary} />
        <div className="my-3 flex flex-col gap-1.5 lg:col-span-2 lg:flex-col-reverse">
          <DebtProgress percent={summary.percent} />
          <p className="text-[12px] font-semibold tabular-nums text-primary">{summary.percent} % pagado</p>
        </div>
        <NextDue debt={debt} summary={summary} onPlan={onPlan} />
        <div className={`grid gap-2.5 lg:col-span-2 lg:mt-1 lg:flex lg:[&>button]:w-auto lg:[&>button]:px-6 ${summary.settled ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {summary.settled ? null : <button type="button" data-testid="btn-registrar-pago" onClick={onPay} className={PRIMARY_BUTTON}>Registrar pago</button>}
          <button type="button" data-testid="btn-ver-movimientos" onClick={onMovements} className={THIN_BUTTON}>Ver movimientos</button>
        </div>
      </div>
    </div>
  );
}

/**
 * What is left of the debt, fixed under the header of its chat (design du-03).
 * It folds to one row with its chevron, remembered per chat, and on its own
 * while the phone's keyboard is open (`index.css`).
 */
export function DebtSummaryCard({ chatId, state, onRetry, onPay, onMovements, onPlan }: Actions & { chatId: string; state: DebtState; onRetry: () => void }) {
  const [folded, setFolded] = useCardFold(chatId);
  const { debt } = state;
  if (state.status === 'gone') return null;
  if (!debt) {
    return (
      <Band>
        {state.status === 'error' ? (
          <div role="alert" data-testid="deuda-con-fallo" className={`${CARD} flex min-h-[44px] items-center gap-2 px-4 text-[13px]`}>
            <span className="min-w-0 flex-1 text-on-surface-variant">{state.message ?? 'No se pudo cargar la deuda.'}</span>
            <button type="button" data-testid="btn-reintentar-deuda" onClick={onRetry} className="min-h-[44px] shrink-0 px-1 font-semibold text-primary">Reintentar</button>
          </div>
        ) : (
          <div data-testid="deuda-cargando" className={`animate-pulse rounded-card bg-surface ${folded ? 'h-11' : 'h-[245px]'}`} />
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
      <div className="debt-summary-chosen"><OpenCard debt={debt} summary={summary} onFold={() => setFolded(true)} onPay={onPay} onMovements={onMovements} onPlan={onPlan} /></div>
      <div className="debt-summary-row-typing"><FoldedRow debt={debt} summary={summary} testId="deuda-fila-al-escribir" onOpen={stopWriting} /></div>
    </Band>
  );
}

function Band({ children }: { children: ReactNode }) {
  return <section aria-label="Resumen de la deuda" data-testid="resumen-deuda" className="relative z-[5] shrink-0 bg-background px-4 pb-3 pt-2 lg:px-6">{children}</section>;
}
