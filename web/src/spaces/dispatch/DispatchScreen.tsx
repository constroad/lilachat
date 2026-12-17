import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Menu, RefreshCw } from 'lucide-react';
import { closeDispatches, noticeMs, openDispatches, showsCompany, unitTitle, watchOpenDispatches, type DeskNotice, type DeskState, type DispatchDesk, type OpenDispatches, type PlantDispatch, type PlantPage } from '@lilachat/shared';
import { renewDesk, sendWaitingDispatches } from './dispatchApi';
import { CompanyBand } from './dispatchPieces';
import { KeptPlantLine } from './KeptPlantLine';
import { LabView } from './LabView';
import { PlantMenu } from './PlantMenu';
import { QueueView } from './QueueView';
import { TanksView } from './TanksView';
import { UnitView } from './UnitView';
import { useBackCloses } from '../../pwa/useBackCloses';

const PAGE_TITLE: Record<PlantPage, string> = { lab: 'Fotos de laboratorio', tanks: 'Tanques' };
const ROUND = 'grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-surface';
const OVER_THE_SCREEN = '[data-testid="overlay"],[data-testid="visor-evidencia"]';

/** What just happened. Over everything, also an open sheet: a refused plate was said behind it (E2E 16/12). A removed photo can come back from here. */
function Notice({ desk, notice }: { desk: DispatchDesk; notice: DeskNotice }) {
  useEffect(() => {
    const timer = setTimeout(() => desk.say(null), noticeMs(notice));
    return () => clearTimeout(timer);
  }, [desk, notice]);
  return createPortal(
    <div className="pointer-events-none fixed inset-x-4 top-[calc(66px+env(safe-area-inset-top))] z-50 flex justify-center"><div role={notice.failed ? 'alert' : 'status'} data-testid="aviso-despachos" className="flex min-h-[52px] w-full max-w-md items-center gap-3 rounded-[22px] bg-on-surface px-5 py-2 text-[15px] font-semibold text-background shadow-xl">
      <span className="flex-1">{notice.message}</span>
      {notice.undo ? <button type="button" data-testid="deshacer" onClick={() => void desk.undoRemove(notice.undo!)} className="pointer-events-auto min-h-[44px] font-extrabold underline">Deshacer</button> : null}
    </div></div>,
    document.body,
  );
}

/** The day, one unit, or why there is nothing to see. */
function Content({ place, desk, state, dispatch, canWrite, page }: OpenDispatches & { state: DeskState; page: PlantPage | null; dispatch: PlantDispatch | null; canWrite: boolean }) {
  const { queue, closed } = state;
  if (closed) return <p data-testid="despachos-sin-acceso" className="m-4 rounded-[26px] bg-surface p-5 text-[15px] leading-6">{closed}</p>;
  if (queue && page === 'lab') return <LabView desk={desk} place={place} state={state} />;
  if (queue && page === 'tanks') return <TanksView desk={desk} state={state} />;
  if (!dispatch || !queue) return <div className="min-h-0 flex-1 overflow-y-auto px-4"><QueueView desk={desk} place={place} state={state} /></div>;
  const several = showsCompany(queue);
  return (
    <>
      {several ? <CompanyBand dispatch={dispatch} /> : null}
      <UnitView desk={desk} state={state} place={place} queue={queue} dispatch={dispatch} canWrite={canWrite} showCompany={several} />
    </>
  );
}

/** «Despachos»: the plant's day with every company it works for, and one unit at a time (José 16/12, `out_o9/v13`). */
export function DispatchScreen({ place, desk, onClose }: OpenDispatches & { onClose: () => void }) {
  const state = useSyncExternalStore(desk.subscribe, desk.snapshot);
  const [menu, setMenu] = useState(false);
  const [page, setPage] = useState<PlantPage | null>(null);
  const { queue } = state;
  const dispatch = desk.unit;
  const back = useCallback(() => (page ? setPage(null) : desk.state.unitId ? desk.close() : onClose()), [desk, onClose, page]);
  useBackCloses(1 + Number(Boolean(page)) + Number(Boolean(state.unitId)), back);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !document.querySelector(OVER_THE_SCREEN) && back();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back]);
  const canWrite = queue?.companies.find((one) => one.id === dispatch?.company.id)?.canWrite ?? false;
  return createPortal(
    <div className="fixed inset-0 z-30 flex justify-center bg-black/40 sm:items-center sm:p-4">
      <section role="dialog" aria-label="Despachos" data-testid="pantalla-despachos" className="relative flex h-full w-full flex-col overflow-hidden bg-list pt-[env(safe-area-inset-top)] text-on-surface sm:h-[92%] sm:max-w-2xl sm:rounded-[30px] sm:shadow-2xl dark:sm:ring-1 dark:sm:ring-outline/20">
        <header className="flex min-h-[62px] shrink-0 items-center gap-1 px-2">
          <button type="button" aria-label="Volver" data-testid="despachos-volver" onClick={back} className={ROUND}><ArrowLeft size={22} /></button>
          <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{page ? PAGE_TITLE[page] : dispatch ? unitTitle(dispatch) : 'Despachos'}</h2>
          {dispatch || page ? null : <button type="button" aria-label="Actualizar" data-testid="despachos-actualizar" disabled={state.loading} onClick={() => void desk.load()} className={ROUND}><RefreshCw size={20} className={state.loading && queue ? 'animate-spin motion-reduce:animate-none' : ''} /></button>}
          {queue && !page ? <button type="button" aria-label="Acciones de planta" data-testid="acciones-de-planta" onClick={() => setMenu(true)} className={ROUND}><Menu size={22} /></button> : null}
        </header>
        <KeptPlantLine desk={desk} state={state} />
        <Content place={place} desk={desk} state={state} dispatch={dispatch} canWrite={canWrite} page={page} />
        {state.notice ? <Notice desk={desk} notice={state.notice} /> : null}
        {menu ? <PlantMenu desk={desk} state={state} dispatch={dispatch} canWrite={canWrite} onPage={(next) => (setMenu(false), setPage(next))} onClose={() => setMenu(false)} /> : null}
      </section>
    </div>,
    document.body,
  );
}

/** Beside the camera's, at the root of the app: whoever opened it can be built again under it. */
export function DispatchScreenHost({ jwt }: { jwt: string }) {
  const open = useSyncExternalStore(watchOpenDispatches, openDispatches);
  const place = open && { ...open.place, jwt: jwt || open.place.jwt };
  useEffect(() => {
    if (place) renewDesk(place);
    const send = () => void sendWaitingDispatches(jwt).catch((error: unknown) => console.warn('[dispatch] what waits did not go:', error instanceof Error ? error.message : error));
    send();
    window.addEventListener('online', send);
    return () => window.removeEventListener('online', send);
  }, [jwt]);
  return open ? <DispatchScreen place={place!} desk={open.desk} onClose={closeDispatches} /> : null;
}
