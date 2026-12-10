import { useCallback, useEffect, useState } from 'react';
import { Bell, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { debtDayLabel, debtMoney, debtSummary, debtTotals, suscribirTarjeta, type Debt, type DebtDirection } from '@lilachat/shared';
import { todayKey } from './debtFormat';
import { CARD, DebtAvatar, DebtProgress, KICKER, PRIMARY_BUTTON, TwoWay } from './DebtParts';
import { fetchDebts } from './debtsApi';

type ListState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; debts: readonly Debt[] };

const DIRECTIONS = [{ value: 'owe', label: 'Debo' }, { value: 'owed', label: 'Me deben' }] as const;
const countLabel = (count: number) => (count === 1 ? '1 deuda' : `${count} deudas`);

/** My debts, live: a payment made anywhere reads them again, and what was on screen stays until the new ones arrive. */
function useDebtsList(jwt: string, version: string) {
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const load = useCallback(async () => {
    setState((shown) => (shown.status === 'ready' ? shown : { status: 'loading' }));
    const response = await fetchDebts(jwt);
    if (response.ok) return setState({ status: 'ready', debts: response.data.debts });
    setState((shown) => (shown.status === 'ready' ? shown : { status: 'error', message: response.message }));
  }, [jwt]);
  useEffect(() => {
    void load();
  }, [load, version]);
  const ids = state.status === 'ready' ? state.debts.map((debt) => debt.id).join(' ') : '';
  useEffect(() => {
    const stops = ids.split(' ').filter(Boolean).map((id) => suscribirTarjeta('deuda', id, () => void load()));
    return () => stops.forEach((stop) => stop());
  }, [ids, load]);
  return { state, load };
}

/** «Debo en total», a figure by currency: soles and dollars are never added up. */
function Totals({ debts, direction }: { debts: readonly Debt[]; direction: DebtDirection }) {
  const totals = debtTotals(debts, direction, todayKey());
  if (totals.length === 0) return null;
  return (
    <section data-testid="total-deudas" className="px-1">
      <h3 className={KICKER}>{direction === 'owe' ? 'Debo en total' : 'Me deben en total'}</h3>
      {totals.map((total) => (
        <div key={total.currency} className="mt-1">
          <p className="text-[32px] font-extrabold leading-[38px] tabular-nums tracking-tight">{debtMoney(total.leftCents, total.currency)}</p>
          <p className="text-[14px] text-on-surface-variant">{countLabel(total.count)}</p>
        </div>
      ))}
    </section>
  );
}

function DebtCard({ debt, onOpen }: { debt: Debt; onOpen: () => void }) {
  const summary = debtSummary(debt, todayKey());
  const due = summary.nextDue;
  const day = due ? debtDayLabel(due.day, todayKey()) : '';
  return (
    <button type="button" data-testid={`deuda-${debt.id}`} onClick={onOpen} className={`${CARD} flex w-full flex-col gap-3 p-4 text-left shadow-sm hover:border-primary/40`}>
      <span className="flex w-full items-center gap-3">
        <DebtAvatar person={debt.person} />
        <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{debt.person}</span>
        <span className="shrink-0 text-right tabular-nums">
          <span className="block text-[18px] font-extrabold leading-6">{debtMoney(summary.leftCents, debt.currency)}</span>
          <span className="block text-[12px] text-on-surface-variant">de {debtMoney(summary.lentCents, debt.currency)}</span>
        </span>
      </span>
      <DebtProgress percent={summary.percent} slim />
      {due?.overdue ? (
        <span className="self-start rounded-lg border border-warning/30 bg-warning/10 px-2.5 py-1 text-[12px] font-bold uppercase tracking-wide text-warning">Venció el {day}</span>
      ) : due ? (
        <span className="flex items-center gap-2 text-[12px] tabular-nums text-on-surface-variant"><Bell size={16} className="shrink-0" /> Próximo pago: {day} · {debtMoney(due.cents, debt.currency)}</span>
      ) : null}
    </button>
  );
}

function SettledRow({ debts, onOpen }: { debts: readonly Debt[]; onOpen: (debt: Debt) => void }) {
  const [unfolded, setUnfolded] = useState(false);
  if (debts.length === 0) return null;
  const Arrow = unfolded ? ChevronDown : ChevronRight;
  return (
    <div className={`${CARD} overflow-hidden shadow-sm`}>
      <button type="button" data-testid="btn-pagadas" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)} className="flex min-h-[48px] w-full items-center px-4 text-left text-[14px] font-semibold hover:bg-background">
        <span className="flex-1">Pagadas · {debts.length}</span>
        <Arrow size={20} className="text-on-surface-variant" />
      </button>
      {unfolded ? debts.map((debt) => (
        <button key={debt.id} type="button" data-testid={`deuda-${debt.id}`} onClick={() => onOpen(debt)} className="flex min-h-[52px] w-full items-center gap-3 border-t border-outline/20 px-4 text-left text-[14px] hover:bg-background">
          <span className="min-w-0 flex-1 truncate">{debt.person}</span>
          <span className="shrink-0 tabular-nums text-on-surface-variant">{debtMoney(debtSummary(debt, todayKey()).lentCents, debt.currency)}</span>
        </button>
      )) : null}
    </div>
  );
}

const isSettled = (debt: Debt) => debtSummary(debt, todayKey()).settled;

function DebtsList({ debts, onOpen }: { debts: readonly Debt[]; onOpen: (debt: Debt) => void }) {
  // Whoever only lends starts on «Me deben».
  const [direction, setDirection] = useState<DebtDirection>(() => (debts.some((debt) => debt.direction === 'owe') ? 'owe' : 'owed'));
  const mine = debts.filter((debt) => debt.direction === direction);
  const open = mine.filter((debt) => !isSettled(debt));
  return (
    <div className="flex flex-col gap-4">
      <TwoWay label="Tipo de deuda" testId="deudas" value={direction} options={DIRECTIONS} onChange={setDirection} />
      <Totals debts={mine} direction={direction} />
      {open.map((debt) => <DebtCard key={debt.id} debt={debt} onOpen={() => onOpen(debt)} />)}
      {open.length === 0 ? <p data-testid="deudas-lado-vacio" className="py-6 text-center text-[14px] text-on-surface-variant">{direction === 'owe' ? 'No debes nada.' : 'Nadie te debe.'}</p> : null}
      <SettledRow debts={mine.filter(isSettled)} onOpen={onOpen} />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div data-testid="deudas-cargando" className="flex animate-pulse flex-col gap-4">
      <div className="h-[54px] rounded-card bg-background" />
      <div className="h-[76px] w-1/2 rounded-card bg-background" />
      <div className="h-[118px] rounded-card bg-background" />
      <div className="h-[118px] rounded-card bg-background" />
    </div>
  );
}

const WIDE_PRIMARY = 'mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-card bg-primary px-5 text-[14px] font-semibold text-on-primary';

function DebtsBody({ state, load, onNew, onOpenChat }: { state: ListState; load: () => Promise<void>; onNew: () => void; onOpenChat: (chatId: string) => void }) {
  if (state.status === 'loading') return <ListSkeleton />;
  if (state.status === 'error') {
    return (
      <div role="alert" data-testid="deudas-con-fallo" className="py-8 text-center">
        <p className="text-[14px] text-on-surface-variant">{state.message}</p>
        <button type="button" data-testid="btn-reintentar-deudas" onClick={() => void load()} className={WIDE_PRIMARY}>Reintentar</button>
      </div>
    );
  }
  if (state.debts.length === 0) {
    return (
      <div data-testid="deudas-vacio" className="py-8 text-center">
        <p className="text-[14px] text-on-surface-variant">Todavía no tienes deudas anotadas.</p>
        <button type="button" data-testid="btn-nueva-deuda-vacio" onClick={onNew} className={WIDE_PRIMARY}><Plus size={18} /> Nueva deuda</button>
      </div>
    );
  }
  return <DebtsList debts={state.debts} onOpen={(debt) => onOpenChat(debt.chatId)} />;
}

const hasDebts = (state: ListState) => state.status === 'ready' && state.debts.length > 0;

/**
 * «Deudas» (design du-01): what I owe and what they owe me, in the chat list
 * under its chip (José 10/12: the menu that hid it «no fue nada intuitivo»).
 * `version` changes when a debt appears or goes away; payments arrive live.
 */
export function DebtsPanel({ jwt, version, onNew, onOpenChat }: { jwt: string; version: string; onNew: () => void; onOpenChat: (chatId: string) => void }) {
  const { state, load } = useDebtsList(jwt, version);
  return (
    <section data-testid="panel-deudas" aria-label="Deudas" className="px-3 pb-6 pt-2">
      {hasDebts(state) ? (
        <button type="button" data-testid="btn-nueva-deuda-panel" onClick={onNew} className={`${PRIMARY_BUTTON} mb-4 gap-2`}>
          <Plus size={18} /> Nueva deuda
        </button>
      ) : null}
      <DebtsBody state={state} load={load} onNew={onNew} onOpenChat={onOpenChat} />
    </section>
  );
}
