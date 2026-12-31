import type { LiftRow } from './workMap/WorkMapItems';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { afterQuietReload, keptStateOf, keptWorkMapOf, openWorkMap, refreshWorkMap, rememberWorkMap, rememberedWorkMap, withKeptMapLink, type KeptWorkMap, deleteThenReload, editThenReload, type ManualPhotoUpload, type MapEditSend, type TraceUpload, type ServiceMapInReport, serviceMapPage, type ChannelLinks, type UnitDischarge, type MapPhoto, type WorkMap, type WorkMapState } from '@lilachat/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../../api/client';
import { spaceDiskKey } from '../spaceCache';
import { jsonCall } from '../../api/jsonCall';
import type { PhotoAsset } from './workMap/ManualProgress';
import type { TraceFile } from './useDriveUpload';
import { WorkMapBoard } from './workMap/WorkMapBoard';
import { MapLoading } from './workMap/MapFloating';
import type { ProgressSend } from './workMap/WorkMapDischarges';
import { WorkMapFirst } from './workMap/WorkMapFirst';
import { EMPTY_STREET, EMPTY_WORK_MAP, streetDraftOf, TRAMO_TEXTS, type WorkMapStreet } from '@lilachat/shared';
import { ImportTrace } from './workMap/ImportTrace';
import { ServiceCroquisButton } from './workMap/ServiceCroquis';
import { WorkStreetEditor } from './workMap/WorkStreetEditor';
import { WorkStreetBatch } from './workMap/WorkStreetBatch';
import type { StreetDeleteSend } from './workMap/StreetDelete';
import { placeAsker, type StreetSend } from './workMap/workProgressSender';

/** The map's own states (loading, failed, first street) keep the padding of the other sections. */
const BODY = { padding: 16, gap: 12, paddingBottom: 40 };

type ServiceTarget = { kind: 'service'; clientId: string; serviceId: string };

/**
 * The map of the service (José 30/12: it loaded on every visit and not at all without signal): the kept copy at
 * once, read again behind only when old (`openWorkMap`); after an edit, quietly with the link on screen. Only the
 * latest question answers.
 */
function useServiceMap(jwt: string, links: ChannelLinks, target: ServiceTarget) {
  const { clientId, serviceId } = target;
  const memoryKey = `${clientId}:${serviceId}`;
  const [state, setState] = useState<WorkMapState>(() => {
    const remembered = rememberedWorkMap(memoryKey);
    return remembered ? keptStateOf(remembered, Date.now()) : { kind: 'loading' };
  });
  const shown = useRef(state);
  shown.current = state;
  const latestLinks = useRef(links);
  latestLinks.current = links;
  const turn = useRef(0);
  const read = useCallback((link: string) => jsonCall<{ map: WorkMap | null }>(`${BASE_URL}/api/service-work-map`, jwt, { method: 'POST', body: JSON.stringify({ link, serviceId }) }), [jwt, serviceId]);
  const link = useCallback(() => latestLinks.current.map({ kind: 'service', clientId, serviceId }), [clientId, serviceId]);
  const keep = useCallback((kept: KeptWorkMap) => {
    rememberWorkMap(memoryKey, kept);
    AsyncStorage.setItem(workMapKey(clientId, serviceId), JSON.stringify(kept)).catch((failure: Error) => console.warn('work map: not kept', failure.name));
  }, [memoryKey, clientId, serviceId]);
  /** `quiet` after an edit: the map on screen stays while Portal answers (an open street does not close). */
  const ask = useCallback(async (quiet = false) => {
    turn.current += 1;
    const asked = turn.current;
    const show = (next: WorkMapState) => {
      if (asked === turn.current) setState((previous) => (quiet ? afterQuietReload(previous, next) : next));
    };
    if (quiet) {
      const fresh = await refreshWorkMap(shown.current, link, read);
      if (fresh.kind === 'ready') keep({ url: fresh.url, map: fresh.map, fetchedAt: Date.now() });
      show(fresh);
      return;
    }
    const kept = rememberedWorkMap(memoryKey) ?? await keptWorkMap(clientId, serviceId);
    await openWorkMap({ kept, now: Date.now(), link, read, show, keep });
  }, [memoryKey, clientId, serviceId, link, read, keep]);
  useEffect(() => {
    void ask();
    return () => {
      turn.current += 1;
    };
  }, [ask]);
  return { state, ask };
}

const workMapKey = (clientId: string, serviceId: string) => spaceDiskKey(`work-map:${clientId}:${serviceId}`);
async function keptWorkMap(clientId: string, serviceId: string): Promise<KeptWorkMap | null> {
  const raw = await AsyncStorage.getItem(workMapKey(clientId, serviceId)).catch(() => null);
  try {
    return raw ? keptWorkMapOf(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

const PortalLink = (props: { url: string }) => (
  <Pressable testID="mapa-abrir" onPress={() => void Linking.openURL(props.url)} className="mt-2 min-h-[48px] items-center justify-center">
    <Text className="text-[15px] font-semibold text-primary">Abrir en Portal</Text>
  </Pressable>
);

/**
 * «Mapa» of a service (José 06/11: «el mapa literal de la obra»), drawn with what Portal shows a
 * client. José 20/11 (design mapa-v2): it takes the rest of the screen under the service's head.
 */
export function ServiceMapPanel(props: { jwt: string; links: ChannelLinks; target: ServiceTarget; title: string; badge?: ReactNode; /** Where the streets are drawn today (Portal's «Mapa» tab). */ drawUrl?: string | null; discharges?: UnitDischarge[]; /** Field photos with their place (José 08/11). */ mapPhotos?: MapPhoto[]; /** The service's place (Portal da5382a5). */ start?: { lat: number; lng: number }; send?: ProgressSend; /** «Guardar calle» (o-02): everyone draws (José 07/11). */ drawStreet?: StreetSend; /** «Borrar calle»: anyone, an admin restores (José 07/11). */ deleteStreet?: StreetDeleteSend; /** Stretches, stages and works (o-03 to o-05). */ editMap?: MapEditSend; /** A space admin: «Borrados» (José 07/11). */ admin?: boolean; /** Photos of «Registrar avance» (o-06). */ uploadPhoto?: ManualPhotoUpload<PhotoAsset>; /** KMZ or KML for «Importar» (o-12). */ uploadTrace?: TraceUpload<TraceFile>; /** «Incluir en el informe» as Portal has it. */ mapInReport?: ServiceMapInReport; /** «Levantar» on an open observation (José 27/11). */ onLift?: (row: LiftRow) => void }) {
  // The map's link is made once per service and day, not on every visit (`withKeptMapLink`).
  const links = useMemo(() => withKeptMapLink(props.links, `${props.target.clientId}:${props.target.serviceId}`), [props.links, props.target.clientId, props.target.serviceId]);
  const { state, ask } = useServiceMap(props.jwt, links, props.target);
  /** `area`: ma02's several streets; `single`: the one-street editor (o-02). */
  const [drawing, setDrawing] = useState<'area' | 'single' | null>(null);
  /** What the last save answered («Calle guardada…»): the editor closes, so the board says it. */
  const [notice, setNotice] = useState<string | null>(null);
  // «Editar» the tramo picked in the map's select (José 30/12): the street editor opens with it.
  const [editing, setEditing] = useState<WorkMapStreet | null>(null);
  const drawWith = (way: 'area' | 'single') => (props.drawStreet ? () => { setNotice(null); setDrawing(way); } : undefined);
  // «+ Nuevo tramo» brings the stage picked over the map; a button's click event is no stage.
  const [drawStage, setDrawStage] = useState<string | undefined>(undefined);
  const onDraw = props.drawStreet ? (stageId?: unknown) => { setNotice(null); setDrawStage(typeof stageId === 'string' ? stageId : undefined); setDrawing('single'); } : undefined;
  const pageOf = (url: string) => serviceMapPage(url, props.target.serviceId);
  const deleteStreet = deleteThenReload(props.deleteStreet, () => ask(true));
  const editMap = editThenReload(props.editMap, () => ask(true));
  if (state.kind === 'loading') return <View className="flex-1"><MapLoading /></View>;
  if (state.kind === 'failed') {
    return (
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={BODY}>
        <View testID="mapa-fallo" className="rounded-2xl border border-outline/15 bg-surface p-4">
          <Text className="text-[15px] font-semibold text-on-surface">{state.message}</Text>
          <Pressable testID="mapa-reintentar" onPress={() => void ask()} className="mt-3 min-h-[48px] items-center justify-center rounded-xl border border-primary/30">
            <Text className="text-[15px] font-semibold text-primary">Reintentar</Text>
          </Pressable>
          {state.url ? <PortalLink url={pageOf(state.url)} /> : null}
        </View>
      </ScrollView>
    );
  }
  const saved = (message: string) => { setNotice(message); setDrawing(null); setEditing(null); void ask(true); };
  const onEditStreet = props.drawStreet ? (streetId: string) => { setNotice(null); setEditing(state.map?.streets.find((one) => one.id === streetId) ?? null); } : undefined;
  const editor = props.drawStreet ? (
    <>
      <WorkStreetEditor key={drawStage ?? 'nuevo'} open={drawing === 'single'} initial={drawStage ? { ...EMPTY_STREET, stageId: drawStage } : undefined} title={props.title} map={state.map} send={props.drawStreet} findPlace={placeAsker(props.jwt)} start={props.start} onClose={() => setDrawing(null)} onSaved={saved} />
      {editing ? <WorkStreetEditor key={editing.id} open title={TRAMO_TEXTS.editTitle(editing.name)} map={state.map} send={props.drawStreet} findPlace={placeAsker(props.jwt)} initial={streetDraftOf(editing, state.map)} saveLabel={TRAMO_TEXTS.save} onClose={() => setEditing(null)} onSaved={saved} /> : null}
      {drawing === 'area' ? <WorkStreetBatch open title={props.title} map={state.map} send={props.drawStreet} start={props.start} onClose={() => setDrawing(null)} onSaved={saved} onPartial={() => void ask(true)} /> : null}
    </>
  ) : null;
  // Photos or units with a place and no street yet: the map still shows where they are (Portal via José 09/11).
  const media = Boolean(props.mapPhotos?.length || props.discharges?.length);
  if (!state.map && !media) return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={BODY}>{editor}<WorkMapFirst drawUrl={props.drawUrl ?? null} onDraw={onDraw} trace={editMap ? <View className="gap-2">{props.uploadTrace ? <ImportTrace send={editMap} upload={props.uploadTrace} /> : null}<ServiceCroquisButton send={editMap} title={props.title} onDone={() => void ask(true)} /></View> : null} /></ScrollView>;
  return <>{editor}<WorkMapBoard onLift={props.onLift} map={state.map ?? EMPTY_WORK_MAP} pageUrl={state.url ? pageOf(state.url) : ''} title={props.title} serviceId={props.target.serviceId} badge={props.badge} discharges={props.discharges} mapPhotos={props.mapPhotos} send={props.send} onDraw={onDraw} onEditStreet={onEditStreet} onArea={drawWith('area')} deleteStreet={deleteStreet} editMap={editMap} admin={props.admin} uploadPhoto={props.uploadPhoto} uploadTrace={props.uploadTrace} mapInReport={props.mapInReport} notice={notice} reload={() => void ask(true)} /></>;
}
