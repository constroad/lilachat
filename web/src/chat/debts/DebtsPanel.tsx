import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { debtDueLine, debtMoney, debtSummary, debtTotals, suscribirTarjeta, type Debt, type DebtDirection } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { Cta, FillSegments, type Choice } from '../../ui/form/FormActions';
import { FormCard, FormRow } from '../../ui/form/FormCard';
import { todayKey } from './debtFormat';
import { DebtProgress } from './DebtParts';
import { fetchDebts } from './debtsApi';

type ListState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; debts: readonly Debt[] };

const DIRECTIONS: readonly Choice<DebtDirection>[] = [{ key: 'owe', label: 'Debo', testId: 'deudas-owe' }, { key: 'owed', label: 'Me deben', testId: 'deudas-owed' }];
const AVATAR = 48;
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
  const owe = direction === 'owe';
  if (totals.length === 0) return <p data-testid="deudas-lado-vacio" className="rounded-[26px] bg-surface px-5 py-6 text-base text-on-surface-variant">{owe ? 'No debes nada.' : 'Nadie te debe.'}</p>;
  return (
    <section data-testid="total-deudas" className="rounded-[26px] bg-surface px-5 py-[18px] text-on-surface-variant">
      <h3 className="text-base">{owe ? 'Debo en total' : 'Me deben en total'}</h3>
      {totals.map((total, index) => (
        <div key={total.currency} className={index ? 'mt-3' : ''}>
          <p className="break-words text-4xl font-extrabold leading-[42px] tabular-nums tracking-[-0.03em] text-on-surface">{debtMoney(total.leftCents, total.currency)}</p>
          <p className="text-sm">{countLabel(total.count)}</p>
        </div>
      ))}
    </section>
  );
}

/** Someone's debt: what is left of it, how much is paid and what comes next. */
function PersonRow({ debt, onOpen }: { debt: Debt; onOpen: () => void }) {
  const summary = debtSummary(debt, todayKey());
  const due = summary.nextDue;
  return (
    <button type="button" data-testid={`deuda-${debt.id}`} onClick={onOpen} className="flex w-full gap-3 px-4 py-3.5 text-left hover:bg-background/60">
      <Avatar name={debt.person} size={AVATAR} />
      <span className="min-w-0 flex-1">
        <span className="flex min-h-[48px] items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-base font-semibold">{debt.person}</span>
          <span className="shrink-0 text-right tabular-nums">
            <span className="block text-base font-extrabold">{debtMoney(summary.leftCents, debt.currency)}</span>
            <span className="block text-[13px] text-on-surface-variant">de {debtMoney(summary.lentCents, debt.currency)}</span>
          </span>
        </span>
        <span className="mt-2 block"><DebtProgress percent={summary.percent} slim /></span>
        {due ? <span className={`mt-1.5 block text-[13px] leading-[18px] tabular-nums ${due.overdue ? 'font-bold text-error' : 'text-on-surface-variant'}`}>{debtDueLine(due, debt.currency, todayKey())}</span> : null}
      </span>
    </button>
  );
}

function SettledCard({ debts, onOpen }: { debts: readonly Debt[]; onOpen: (debt: Debt) => void }) {
  const [unfolded, setUnfolded] = useState(false);
  if (debts.length === 0) return null;
  const Arrow = unfolded ? ChevronUp : ChevronDown;
  return (
    <FormCard>
      <FormRow flush testId="btn-pagadas" title="Pagadas" value={debts.length} valueTone="muted" right={<Arrow size={20} className="shrink-0 text-on-surface-variant" />} expanded={unfolded} onClick={() => setUnfolded(!unfolded)} />
      {unfolded ? debts.map((debt) => <FormRow key={debt.id} flush testId={`deuda-${debt.id}`} title={debt.person} detail="Deuda pagada" value={debtMoney(debtSummary(debt, todayKey()).lentCents, debt.currency)} valueTone="muted" onClick={() => onOpen(debt)} />) : null}
    </FormCard>
  );
}

const isSettled = (debt: Debt) => debtSummary(debt, todayKey()).settled;

function DebtsList({ debts, onNew, onOpen }: { debts: readonly Debt[]; onNew: () => void; onOpen: (debt: Debt) => void }) {
  // Whoever only lends starts on «Me deben».
  const [direction, setDirection] = useState<DebtDirection>(() => (debts.some((debt) => debt.direction === 'owe') ? 'owe' : 'owed'));
  const mine = debts.filter((debt) => debt.direction === direction);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><FillSegments choices={DIRECTIONS} value={direction} onChange={setDirection} /></div>
        <button type="button" data-testid="btn-nueva-deuda-panel" aria-label="Nueva deuda" title="Nueva deuda" onClick={onNew} className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-on-surface text-surface hover:opacity-90"><Plus size={24} /></button>
      </div>
      <Totals debts={mine} direction={direction} />
      <div className="overflow-hidden rounded-[26px] bg-surface empty:hidden">
        {mine.filter((debt) => !isSettled(debt)).map((debt, index) => (
          <Fragment key={debt.id}>
            {index ? <span aria-hidden className="ml-[76px] mr-4 block h-px bg-outline/15" /> : null}
            <PersonRow debt={debt} onOpen={() => onOpen(debt)} />
          </Fragment>
        ))}
      </div>
      <SettledCard debts={mine.filter(isSettled)} onOpen={onOpen} />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div data-testid="deudas-cargando" className="flex animate-pulse flex-col gap-3 motion-reduce:animate-none">
      <div className="h-[52px] rounded-3xl bg-surface" />
      <div className="h-[120px] rounded-[26px] bg-surface" />
      <div className="h-[232px] rounded-[26px] bg-surface" />
    </div>
  );
}

/**
 * «Deudas» (prototype `dlista`): what I owe and what they owe me, in the chat
 * list under its chip (José 10/12: the menu that hid it «no fue nada
 * intuitivo»). `version` changes when a debt appears or goes away; payments
 * arrive live.
 */
export function DebtsPanel({ jwt, version, onNew, onOpenChat }: { jwt: string; version: string; onNew: () => void; onOpenChat: (chatId: string) => void }) {
  const { state, load } = useDebtsList(jwt, version);
  return (
    <section data-testid="panel-deudas" aria-label="Deudas" className="px-3 pb-6 pt-2">
      {state.status === 'loading' ? <ListSkeleton /> : state.status === 'error' ? (
        <Message testId="deudas-con-fallo" alert text={state.message}><Cta testId="btn-reintentar-deudas" onClick={() => void load()}>Reintentar</Cta></Message>
      ) : state.debts.length === 0 ? (
        <Message testId="deudas-vacio" text="Todavía no tienes deudas anotadas."><Cta testId="btn-nueva-deuda-vacio" Icon={Plus} onClick={onNew}>Nueva deuda</Cta></Message>
      ) : (
        <DebtsList debts={state.debts} onNew={onNew} onOpen={(debt) => onOpenChat(debt.chatId)} />
      )}
    </section>
  );
}

function Message(props: { testId: string; alert?: boolean; text: string; children: ReactNode }) {
  return (
    <div role={props.alert ? 'alert' : undefined} data-testid={props.testId} className="mx-auto flex max-w-[220px] flex-col gap-5 py-10 text-center">
      <p className="text-[15px] leading-6 text-on-surface-variant">{props.text}</p>
      {props.children}
    </div>
  );
}
