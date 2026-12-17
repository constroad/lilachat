import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, Droplet, Factory, FlaskConical, Search, TriangleAlert } from 'lucide-react';
import { matchTrucks, showsCompany, type DeskState, type DispatchDesk, type PlantDispatch } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { CARD, CompanyMark } from './dispatchPieces';
import { Finder, PlantSheet, QuestionSheet, TruckBadge } from './UnitSheets';

type Step = 'menu' | 'cubication' | 'plant' | 'cancel';
type Props = { desk: DispatchDesk; state: DeskState; dispatch: PlantDispatch | null; canWrite: boolean; onPage: (page: PlantPage) => void; onClose: () => void };
/** What opens as a page of its own inside «Despachos». */
export type PlantPage = 'lab' | 'tanks';

/** «Consultar cubicaje»: every company's fleet, without touching the queue. */
function Cubication({ desk, state, onClose }: Pick<Props, 'desk' | 'state' | 'onClose'>) {
  const [typed, setTyped] = useState('');
  const { queue } = state;
  useEffect(() => {
    void desk.loadEveryOptions();
  }, [desk]);
  const groups = (queue?.companies ?? []).map((company) => ({ company, trucks: matchTrucks(state.options[company.id]?.trucks ?? [], typed) })).filter((group) => group.trucks.length);
  return (
    <Overlay look="sheet" title="Consultar cubicaje" onClose={onClose}>
      <div className="space-y-3">
        <Finder testId="consultar-placa" value={typed} placeholder="Buscar placa…" onChange={setTyped} />
        {groups.map(({ company, trucks }) => (
          <div key={company.id} className={CARD}>
            {queue && showsCompany(queue) ? <div className="px-[18px] pt-3"><CompanyMark company={company} /></div> : null}
            {trucks.map((truck) => <div key={truck.id} className="flex min-h-[58px] items-center gap-3 px-[18px]"><b className="flex-1 text-lg">{truck.plate}</b><TruckBadge {...truck} /></div>)}
          </div>
        ))}
        {groups.length ? null : <p className="px-4 py-4 text-center text-sm text-on-surface-variant">No hay placas que mostrar.</p>}
      </div>
    </Overlay>
  );
}

/** «Acciones de planta» (prototype `acc`). Starting and ending the production are on each company's row of the queue. */
export function PlantMenu({ desk, state, dispatch, canWrite, onPage, onClose }: Props) {
  const [step, setStep] = useState<Step>('menu');
  const options = dispatch ? state.options[dispatch.company.id] : undefined;
  const going = canWrite && dispatch?.state === 'progress';
  if (step === 'cubication') return <Cubication desk={desk} state={state} onClose={onClose} />;
  if (step === 'plant' && dispatch && options) return <PlantSheet desk={desk} dispatch={dispatch} options={options} onClose={onClose} />;
  if (step === 'cancel') {
    return <QuestionSheet title="¿Cancelar despacho?" text="Se reinician transporte, conductor y temperatura. El viaje vuelve a la cola." confirm="Cancelar despacho" testId="confirmar-cancelar" busy={Boolean(state.busy)} onConfirm={() => void desk.cancel().then(onClose)} onClose={onClose} />;
  }
  const row = (testId: string, icon: ReactNode, title: string, line: string, onPress: () => void, danger = false) => (
    <button type="button" data-testid={testId} onClick={onPress} className={`flex min-h-[66px] w-full items-center gap-3 border-t border-outline/15 px-4 text-left first:border-t-0 hover:bg-on-surface/5 ${danger ? 'text-error' : ''}`}>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${danger ? 'bg-error/10' : 'bg-surface-variant'}`}>{icon}</span>
      <span className="min-w-0"><b className="block text-base">{title}</b>{line ? <span className="block truncate text-sm text-on-surface-variant">{line}</span> : null}</span>
    </button>
  );
  return (
    <Overlay look="sheet" title="Acciones de planta" onClose={onClose}>
      <div className={CARD}>
        {row('accion-laboratorio', <FlaskConical size={20} />, 'Fotos de laboratorio', 'Registro por pedido del día', () => onPage('lab'))}
        {row('accion-cubicaje', <Search size={20} />, 'Consultar cubicaje', 'Buscar placa y ver m³ sin tocar la cola', () => setStep('cubication'))}
        {going && options?.plants.length ? row('accion-planta', <Factory size={20} />, 'Planta de despacho', dispatch.plant ? `Actual: ${dispatch.plant.name}` : 'Sin elegir', () => setStep('plant')) : null}
        {state.queue?.companies.some((company) => company.tanks) ? row('accion-tanques', <Droplet size={20} />, 'Ver tanques', 'Niveles y cálculo de aditivo', () => onPage('tanks')) : null}
        {dispatch ? row('accion-volver', <ArrowLeft size={20} />, 'Volver a la cola', '', () => (onClose(), desk.close())) : null}
        {going ? row('accion-cancelar', <TriangleAlert size={20} />, 'Cancelar despacho', 'Reinicia los datos del viaje', () => setStep('cancel'), true) : null}
      </div>
    </Overlay>
  );
}
