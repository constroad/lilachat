import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowLeft, Menu, RefreshCw } from 'lucide-react-native';
import { closeDispatches, noticeMs, openDispatches, showsCompany, unitTitle, watchOpenDispatches, type DeskNotice, type DeskState, type DispatchDesk, type OpenDispatches, type PlantDispatch, type PlantPage } from '@lilachat/shared';
import { alConectar, getSocket } from '../../chat/socketClient';
import { Modal } from '../../ui/Modal';
import { ABOVE_OVERLAYS } from '../../ui/overlay/OverlayHost';
import { reportarError } from '../../ui/reportarError';
import { useColores } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { sendWaitingDispatches } from './dispatchApi';
import { CompanyBand } from './dispatchPieces';
import { KeptPlantLine } from './KeptPlantLine';
import { LabView } from './LabView';
import { PlantMenu } from './PlantMenu';
import { QueueView } from './QueueView';
import { TanksView } from './TanksView';
import { UnitView } from './UnitView';

const PAGE_TITLE: Record<PlantPage, string> = { lab: 'Fotos de laboratorio', tanks: 'Tanques' };
/** Below the header, so «Volver» and the plant's menu stay in reach while it shows (E2E 16/12). */
const HEADER = 56;
const ROUND = 'h-12 w-12 items-center justify-center rounded-full';
/** On a tablet or a turned phone the screen keeps a readable width, in the middle. */
const MAX_WIDTH = 720;

/** What just happened, in a layer over everything, an open sheet included. A removed photo can come back from here. */
function Notice({ desk, notice }: { desk: DispatchDesk; notice: DeskNotice }) {
  const margins = useMargenes();
  useEffect(() => {
    const timer = setTimeout(() => desk.say(null), noticeMs(notice));
    return () => clearTimeout(timer);
  }, [desk, notice]);
  return (
    <View pointerEvents="box-none" accessibilityRole="alert" accessibilityLiveRegion="polite" testID="aviso-despachos" style={[ABOVE_OVERLAYS, { top: margins.cabecera + HEADER }]} className="absolute inset-x-4 min-h-[56px] flex-row items-center gap-3 rounded-[22px] bg-on-surface px-5 py-2">
      <Text className="min-w-0 flex-1 text-[15px] font-semibold text-background">{notice.message}</Text>
      {notice.undo ? <Pressable testID="deshacer" onPress={() => void desk.undoRemove(notice.undo!)} className="min-h-[48px] justify-center"><Text className="text-[15px] font-extrabold text-background underline">Deshacer</Text></Pressable> : null}
    </View>
  );
}

/** The day, one unit, or why there is nothing to see. */
function Content({ place, desk, state, dispatch, canWrite, page }: OpenDispatches & { state: DeskState; page: PlantPage | null; dispatch: PlantDispatch | null; canWrite: boolean }) {
  const { pie } = useMargenes();
  const { queue, closed } = state;
  if (closed) return <Text testID="despachos-sin-acceso" className="m-4 rounded-[26px] bg-surface p-5 text-[15px] leading-6 text-on-surface">{closed}</Text>;
  if (queue && page === 'lab') return <LabView desk={desk} place={place} state={state} bottom={pie} />;
  if (queue && page === 'tanks') return <TanksView desk={desk} state={state} bottom={pie} />;
  if (!dispatch || !queue) return <QueueView desk={desk} place={place} state={state} bottom={pie} />;
  const several = showsCompany(queue);
  return (
    <>
      {several ? <CompanyBand dispatch={dispatch} /> : null}
      <UnitView desk={desk} state={state} place={place} queue={queue} dispatch={dispatch} canWrite={canWrite} showCompany={several} bottom={pie} />
    </>
  );
}

/** «Despachos»: the plant's day with every company it works for, and one unit at a time (José 16/12, `out_o9/v13`). */
export function DispatchScreen({ place, desk, onClose }: OpenDispatches & { onClose: () => void }) {
  const state = useSyncExternalStore(desk.subscribe, desk.snapshot);
  const colors = useColores();
  const margins = useMargenes();
  const [menu, setMenu] = useState(false);
  const [page, setPage] = useState<PlantPage | null>(null);
  const { queue } = state;
  const dispatch = desk.unit;
  const canWrite = queue?.companies.find((one) => one.id === dispatch?.company.id)?.canWrite ?? false;
  const back = () => (page ? setPage(null) : desk.state.unitId ? desk.close() : onClose());
  return (
    <Modal visible animationType="slide" onRequestClose={back} fullWindow>
      <View testID="pantalla-despachos" className="flex-1 bg-background">
        <View className="w-full flex-1 self-center" style={{ maxWidth: MAX_WIDTH }}>
          <View className="min-h-[56px] flex-row items-center px-2 pb-1" style={{ paddingTop: margins.cabecera }}>
            <Pressable testID="despachos-volver" accessibilityLabel="Volver" onPress={back} className={ROUND}><ArrowLeft size={22} color={colors['on-surface']} /></Pressable>
            <Text accessibilityRole="header" numberOfLines={1} className="min-w-0 flex-1 text-[20px] font-bold text-on-surface">{page ? PAGE_TITLE[page] : dispatch ? unitTitle(dispatch) : 'Despachos'}</Text>
            {dispatch || page ? null : <Pressable testID="despachos-actualizar" accessibilityLabel="Actualizar" disabled={state.loading} onPress={() => void desk.load()} className={`${ROUND} ${state.loading ? 'opacity-40' : ''}`}><RefreshCw size={20} color={colors['on-surface']} /></Pressable>}
            {queue && !page ? <Pressable testID="acciones-de-planta" accessibilityLabel="Acciones de planta" onPress={() => setMenu(true)} className={ROUND}><Menu size={22} color={colors['on-surface']} /></Pressable> : null}
          </View>
          <KeptPlantLine desk={desk} state={state} />
          <Content place={place} desk={desk} state={state} dispatch={dispatch} canWrite={canWrite} page={page} />
        </View>
      </View>
      {menu ? <PlantMenu desk={desk} state={state} dispatch={dispatch} canWrite={canWrite} onPage={(next) => { setMenu(false); setPage(next); }} onClose={() => setMenu(false)} /> : null}
    </Modal>
  );
}

/** Its own layer, mounted after the screen's and its sheets': the last one on top. */
function NoticeLayer({ desk }: { desk: DispatchDesk }) {
  const { notice } = useSyncExternalStore(desk.subscribe, desk.snapshot);
  return notice ? <Notice desk={desk} notice={notice} /> : null;
}

/** At the root of the session: whoever opened it can be built again under it (a turned phone). */
export function DispatchScreenHost() {
  const open = useSyncExternalStore(watchOpenDispatches, openDispatches);
  useEffect(() => {
    const send = () => void sendWaitingDispatches().catch((error: unknown) => reportarError('sendWaitingDispatches', error));
    if (getSocket()?.connected) send();
    const stop = alConectar(send);
    return () => void stop();
  }, []);
  return open ? <DispatchScreen place={open.place} desk={open.desk} onClose={closeDispatches} /> : null;
}
export function DispatchNoticeHost() {
  const open = useSyncExternalStore(watchOpenDispatches, openDispatches);
  return open ? <NoticeLayer desk={open.desk} /> : null;
}
