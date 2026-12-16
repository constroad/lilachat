import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, Factory, Play, Truck } from 'lucide-react';
import { companyChips, leftToSendLine, currentStep, limaTime, loadOf, orderProgress, queueDays, queueCounts, queueScreenOf, showsCompany, type DispatchDesk, type DeskState, type PlantDispatch, type PlantQueue, type QueueCompany, type QueueSegment } from '@lilachat/shared';
import { SegmentedTabs } from '../../ui/SegmentedTabs';
import { ListSkeleton } from '../../ui/ListCard';
import { Overlay } from '../../ui/Overlay';
import { CARD, CompanyMark, MAIN_BUTTON, PickedCheck } from './dispatchPieces';

const DAYS_OFFERED = 7;
const PRODUCTION = { idle: 'Producción sin iniciar', running: 'Producción en marcha', ended: 'Producción terminada' } as const;

function Strip({ queue, dayLabel, onDay }: { queue: PlantQueue; dayLabel: string; onDay: () => void }) {
  const counts = queueCounts(queue);
  const cell = 'flex flex-1 flex-col items-center justify-center gap-0.5 py-3.5';
  return (
    <div className={`${CARD} flex divide-x divide-outline/15`}>
      <button type="button" data-testid="despachos-dia" onClick={onDay} className={cell}><small className="text-[13px] text-on-surface-variant">Día</small><b className="text-lg">{dayLabel}</b></button>
      <span className={cell}><small className="text-[13px] text-on-surface-variant">Viajes</small><b className="text-lg tabular-nums">{counts.trips}</b></span>
      <span className={`${cell} text-primary`}><small className="text-[13px]">En cola</small><b data-testid="despachos-en-cola" className="text-lg tabular-nums">{counts.waiting}</b></span>
    </div>
  );
}

/** How each company's production stands today. Starting and ending it come with Portal's second batch of tools. */
function Production({ company, named }: { company: QueueCompany; named: boolean }) {
  const { state, since, by } = company.production;
  const detail = [since ? `Desde las ${limaTime(since)}` : '', by ?? ''].filter(Boolean).join(' · ');
  return (
    <div className="flex items-center gap-3.5 border-t border-outline/15 px-4 py-3 first:border-t-0">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${state === 'running' ? 'bg-primary/10 text-primary' : 'bg-surface-variant'}`}>{state === 'running' ? <Play size={20} /> : <Factory size={20} />}</span>
      <span className="min-w-0 flex-1"><b className="block text-[16px]">{PRODUCTION[state]}</b>{detail ? <small className="block truncate text-[13px] text-on-surface-variant">{detail}</small> : null}</span>
      {named ? <CompanyMark company={company} /> : null}
    </div>
  );
}

function Progress({ queue, companyId }: { queue: PlantQueue; companyId: string | null }) {
  const orders = orderProgress(queue, companyId);
  if (!orders.length) return null;
  return (
    <div className={`${CARD} pb-2`} data-testid="avance-por-pedido">
      <b className="block px-[18px] pt-3.5 text-[15px]">Avance por pedido</b>
      {orders.map((order) => (
        <div key={order.id} className="px-[18px] py-2.5">
          <div className="flex items-end gap-3">
            <span className="min-w-0 flex-1">
              {showsCompany(queue) && order.company ? <CompanyMark company={order.company} /> : null}
              <span className="mt-1 block truncate text-sm font-semibold">{order.site || order.client}</span>
            </span>
            <span className="shrink-0 text-sm tabular-nums text-on-surface-variant"><b className="text-base text-on-surface">{order.dispatchedM3}</b>{order.plannedM3 === null ? '' : ` / ${order.plannedM3}`} m³</span>
          </div>
          {order.percent === null ? null : <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-outline/15"><i className="block h-full rounded-full bg-primary" style={{ width: `${order.percent}%` }} /></span>}
        </div>
      ))}
    </div>
  );
}

const PLATE_PENDING = 'Placa por asignar';

function InProgress({ dispatch, company, onOpen }: { dispatch: PlantDispatch; company: ReactNode; onOpen: () => void }) {
  return (
    <div data-testid="despacho-en-curso" className={`${CARD} p-[18px]`}>
      <span className="flex items-center justify-between gap-2 text-[13px] font-bold text-primary">En curso, paso {currentStep(dispatch)} de 3 <span className="text-on-surface">{company}</span></span>
      <b className="mt-2 block text-[30px] leading-9 tracking-tight">{dispatch.truck?.plate ?? PLATE_PENDING}</b>
      <span className="text-[15px] font-bold text-primary">{loadOf(dispatch)}</span>
      <span className="mb-3.5 mt-1 block truncate text-sm text-on-surface-variant">{[dispatch.client, dispatch.site].filter(Boolean).join(' · ')}</span>
      <button type="button" data-testid={`despacho-${dispatch.id}`} onClick={onOpen} className={MAIN_BUTTON}>Continuar despacho<ArrowRight size={20} /></button>
    </div>
  );
}

function Row({ dispatch, company, onOpen }: { dispatch: PlantDispatch; company: ReactNode; onOpen: () => void }) {
  const out = dispatch.state === 'dispatched';
  const left = dispatch.departedAt ? ` · ${limaTime(dispatch.departedAt)}` : '';
  return (
    <button type="button" data-testid={`despacho-${dispatch.id}`} onClick={onOpen} className="flex min-h-[78px] w-full items-center gap-3 border-t border-outline/15 px-4 py-3 text-left first:border-t-0 hover:bg-on-surface/5">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${out ? 'bg-primary/10 text-primary' : 'bg-surface-variant'}`}>{out ? <Check size={20} /> : <Truck size={20} />}</span>
      <span className="min-w-0 flex-1">
        <b className="block text-base">{dispatch.truck?.plate ?? PLATE_PENDING}{out ? left : ''}</b>
        <span className="block truncate text-sm text-on-surface-variant">{[loadOf(dispatch), dispatch.client].filter(Boolean).join(' · ')}</span>
        {dispatch.siteless ? <span className="block text-[13px] font-semibold text-warning">El pedido todavía no tiene planta</span> : null}
      </span>
      {company}
    </button>
  );
}

function Days({ desk, now, onClose }: { desk: DispatchDesk; now: number; onClose: () => void }) {
  return (
    <Overlay look="sheet" title="¿De qué día?" onClose={onClose}>
      <div className={CARD}>
        {queueDays(now, DAYS_OFFERED).map(({ day, label }) => (
          <button key={day} type="button" data-testid={`dia-${day}`} onClick={() => (onClose(), void desk.load(day))} className="flex min-h-[56px] w-full items-center border-t border-outline/15 px-[18px] text-left text-[16px] font-bold first:border-t-0"><span className="flex-1">{label}</span>{desk.state.day === day ? <PickedCheck /> : null}</button>
        ))}
        <label className="flex min-h-[56px] items-center gap-3 border-t border-outline/15 px-[18px] text-[16px] font-bold">Otra fecha<input type="date" aria-label="Otra fecha" max={queueDays(now, 1)[0]!.day} value={desk.state.day} onChange={(event) => event.target.value && (onClose(), void desk.load(event.target.value))} className="ml-auto min-h-[44px] bg-transparent text-base" /></label>
      </div>
    </Overlay>
  );
}

/** The day's queue (prototype `cola`). */
export function QueueView({ desk, state }: { desk: DispatchDesk; state: DeskState }) {
  const [segment, setSegment] = useState<QueueSegment>('queue');
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [days, setDays] = useState(false);
  const { queue } = state;
  if (!queue) {
    if (!state.failed) return <ListSkeleton rows={5} testId="despachos-cargando" />;
    return <button type="button" data-testid="despachos-reintentar" onClick={() => void desk.load()} className="w-full rounded-[26px] bg-error/10 px-4 py-4 text-left text-sm text-error">{state.failed} Toca para reintentar.</button>;
  }
  const now = Date.now();
  const left = leftToSendLine(state.uploads);
  const { several, counts, going, rest, emptyLine, dayLabel } = queueScreenOf(queue, { segment, companyId, day: state.day, now, daysOffered: DAYS_OFFERED });
  const markOf = (dispatch: PlantDispatch) => (several ? <CompanyMark company={dispatch.company} /> : null);
  return (
    <div className="space-y-3 pb-6">
      <Strip queue={queue} dayLabel={dayLabel} onDay={() => setDays(true)} />
      {left ? <button type="button" data-testid="fotos-por-subir" onClick={() => void desk.retryUploads()} className="flex min-h-[56px] w-full items-center justify-between rounded-[26px] bg-error/10 px-[18px] text-[15px] font-bold text-error">{left}<span className="underline">Reintentar</span></button> : null}
      {queue.companies.length ? <div className={CARD}>{queue.companies.map((company) => <Production key={company.id} company={company} named={several} />)}</div> : null}
      <Progress queue={queue} companyId={companyId} />
      <SegmentedTabs active={segment} onChange={setSegment} segments={[{ key: 'queue', label: 'En cola', count: counts.waiting, testId: 'ver-en-cola' }, { key: 'dispatched', label: 'Despachados', count: counts.dispatched, testId: 'ver-despachados' }]} />
      {several ? (
        <div className="flex gap-2 overflow-x-auto pb-1" data-testid="filtro-empresa">
          {companyChips(queue).map((chip) => (
            <button key={chip.id ?? 'all'} type="button" aria-pressed={companyId === chip.id} onClick={() => setCompanyId(chip.id)} className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-bold ${companyId === chip.id ? 'bg-primary text-on-primary' : 'bg-surface'}`}>{chip.label}</button>
          ))}
        </div>
      ) : null}
      {going.map((dispatch) => <InProgress key={dispatch.id} dispatch={dispatch} company={markOf(dispatch)} onOpen={() => void desk.open(dispatch.id)} />)}
      {rest.length ? <div className={CARD}>{rest.map((dispatch) => <Row key={dispatch.id} dispatch={dispatch} company={markOf(dispatch)} onOpen={() => void desk.open(dispatch.id)} />)}</div> : null}
      {emptyLine ? <p data-testid="despachos-vacio" className="px-4 py-8 text-center text-sm text-on-surface-variant">{emptyLine}</p> : null}
      {days ? <Days desk={desk} now={now} onClose={() => setDays(false)} /> : null}
    </div>
  );
}
