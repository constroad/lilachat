import { useContext, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Hand, X } from 'lucide-react-native';
import { GPS_UNAVAILABLE, recordedProgressIdOf, layerDraftFor, manualEndFromGps, nudgeManualEnd, pickManualWork, progressPreviewOf, recordAtPercent, recordDoneText, recordFrameOf, recordLeaveAsks, RECORD_LEAVE_QUESTION, RECORD_LEAVE_YES, RECORD_NUDGE_M, RECORD_STAY, recordDropAt, recordHint, recordTitle, recordMapOf, recordProblem, recordWholeStreet, recordWorkRows, runManualProgress, youAreOn, type GpsStreet, type ManualPhotoUpload, type ManualProgressDraft, type MapEditSend, type RecordBusy, type StreetEnd, type WorkManualProgressRequest, type WorkMap, type WorkMapPoint } from '@lilachat/shared';
import type { CapturedShot } from '../../../chat/camara/cameraRequests';
import { useColores } from '../../../ui/tema';
import { useDisposicion } from '../../../ui/useDisposicion';
import { useMargenes } from '../../../ui/useMargenes';
import { takeFieldPhoto } from '../useDriveUpload';
import { ServiceScopeContext } from '../serviceScope';
import { enqueueManualProgress, MANUAL_QUEUED } from './manualProgressJobs';
import { readGpsOnce } from './useGpsWalk';
import { WorkMapSurface } from './WorkMapSurface';
import { RecordSteps, type ReachProps } from './RecordSteps';

type Answer = { ok: boolean; message: string } | null;
const STREET_ONLY = { workId: null, fromM: 0, toM: 0 };
/** The side panel beside the map on a tablet or a phone turned sideways. */
const SIDE_WIDTH = 380;
/** On a phone the map keeps most of the height (José 28/11): the foot scrolls past this share. */
const FOOT_MAX_SHARE = 0.5;

/** The record made: its id when Portal answered it (not when it went to the phone's queue), whether a photo went with it, and what it was. */
export type RecordAnswer = { ok: true; message: string; progressId: string | null; withPhoto: boolean; workName: string; detail: string };
export type RecordScreenProps = { map: WorkMap; streetId: string; send: MapEditSend; uploadPhoto?: ManualPhotoUpload<CapturedShot>; initial?: ManualProgressDraft; /** The layer picked on opening (ma01), when the street carries it. */ workId?: string | null; located: GpsStreet | null; onChangeStreet: () => void; onClose: () => void; onAnswer: (answer: RecordAnswer) => void };

/** The phone's queue when inside a service (José 26/11): the progress and its photo go with or without signal. */
function useQueuedSend(note: string): ((shots: CapturedShot[]) => MapEditSend) | null {
  const scope = useContext(ServiceScopeContext);
  if (!scope) return null;
  return (shots) => async (request) => {
    await enqueueManualProgress(scope, request as WorkManualProgressRequest, note, shots);
    return { ok: true, message: MANUAL_QUEUED };
  };
}

type Evidence = { shots: CapturedShot[]; photoIds: string[] };
const NO_EVIDENCE: Evidence = { shots: [], photoIds: [] };

/** The photo taken in step 4: kept for the queue, or uploaded to the service's Drive when it is sent. */
async function evidenceOf(shot: CapturedShot | null, queued: boolean, upload: ManualPhotoUpload<CapturedShot> | undefined): Promise<Evidence | { message: string }> {
  if (!shot) return NO_EVIDENCE;
  if (queued || !upload) return { shots: [shot], photoIds: [] };
  const uploaded = await upload(shot);
  return uploaded.ok ? { shots: [], photoIds: [uploaded.mediaId] } : { message: uploaded.message };
}

/** One street: the work, the ring from where it stopped, the photo and the note, and ONE send. */
function useRecord(props: RecordScreenProps) {
  const street = props.map.streets.find((one) => one.id === props.streetId);
  const lengthM = street?.lengthM ?? 0;
  const start = useMemo(() => layerDraftFor(props.map, props.streetId, props.workId ?? null), [props.map, props.streetId, props.workId]);
  const rows = useMemo(() => recordWorkRows(props.map, props.streetId), [props.map, props.streetId]);
  const [draft, setDraft] = useState<ManualProgressDraft>(props.initial ?? start.draft);
  const [opened] = useState<ManualProgressDraft>(draft);
  const [drops, setDrops] = useState(0);
  const [entryId] = useState(() => randomUUID());
  const [answer, setAnswer] = useState<Answer>(null);
  const [busy, setBusy] = useState<RecordBusy>(null);
  const [shot, setShot] = useState<CapturedShot | null>(null);
  const queued = useQueuedSend(draft.note);
  const change = (next: ManualProgressDraft) => { setAnswer(null); setDraft(next); };
  const moved = (next: ManualProgressDraft) => { setDrops((count) => count + 1); change(next); };
  const drop = (_end: StreetEnd, point: WorkMapPoint) => moved(recordDropAt(draft, street?.line ?? [], lengthM, point));
  const toMe = async () => {
    setBusy('gps');
    const fix = await readGpsOnce();
    setBusy(null);
    const placed = fix ? manualEndFromGps(draft, street?.line ?? [], lengthM, fix) : { problem: GPS_UNAVAILABLE };
    if ('draft' in placed) moved(placed.draft); else setAnswer({ ok: false, message: placed.problem });
  };
  // Step 4: the camera opens now; a second tap takes the photo off.
  const photo = async () => {
    if (shot) return setShot(null);
    const taken = await takeFieldPhoto();
    if (taken && 'message' in taken) setAnswer({ ok: false, message: taken.message });
    else if (taken) setShot(taken.shot);
    return undefined;
  };
  const workName = start.works.find((work) => work.id === draft.workId)?.name ?? null;
  const submit = async () => {
    const problem = recordProblem(props.map, props.streetId, lengthM, draft);
    if (problem) return setAnswer({ ok: false, message: problem });
    setBusy('main');
    const evidence = await evidenceOf(shot, Boolean(queued), props.uploadPhoto);
    if ('message' in evidence) { setBusy(null); return setAnswer({ ok: false, message: evidence.message }); }
    const via = queued ? queued(evidence.shots) : props.send;
    const sent = await runManualProgress({ map: props.map, streetId: props.streetId, lengthM, draft: { ...draft, photoIds: [...draft.photoIds, ...evidence.photoIds] }, entryId, send: via, now: new Date() });
    setBusy(null);
    if (!sent.ok) return setAnswer(sent);
    return props.onAnswer({ ok: true, message: sent.message, progressId: recordedProgressIdOf(sent), withPhoto: Boolean(shot) || draft.photoIds.length > 0, workName: workName ?? '', detail: recordDoneText(street?.name ?? '', draft, street?.widthM) });
  };
  return { street, lengthM, rows, workName, draft, opened, drops, answer, busy, shot, canPhoto: Boolean(queued || props.uploadPhoto), change, moved, drop, toMe, photo, submit };
}

/** The four steps (José 30/12) under the map; the map keeps the ring to drag. */
function RecordFoot(props: { record: ReturnType<typeof useRecord>; map: WorkMap; streetId: string; located: GpsStreet | null; onChangeStreet: () => void }) {
  const { record } = props;
  const reach: ReachProps = {
    draft: record.draft, lengthM: record.lengthM, widthM: record.street?.widthM, streetName: record.street?.name ?? '', busy: record.busy,
    onNudge: (sign) => record.moved(nudgeManualEnd(record.draft, sign * RECORD_NUDGE_M, record.lengthM)),
    onToMe: () => void record.toMe(),
    onToEnd: () => record.moved(recordWholeStreet(props.map, props.streetId, record.draft, record.lengthM)),
    onPercent: (percent) => record.moved(recordAtPercent(record.draft, record.lengthM, percent)),
    onChange: props.onChangeStreet,
  };
  return (
    <RecordSteps rows={record.rows} workName={record.workName} located={props.located} reach={reach} photo={Boolean(record.shot)} canPhoto={record.canPhoto} error={record.answer?.ok === false ? record.answer.message : null}
      onWork={(workId) => record.change(pickManualWork(props.map, props.streetId, record.draft, workId))} onPhoto={() => void record.photo()} onNote={(note) => record.change({ ...record.draft, note })} onSend={() => void record.submit()} />
  );
}

/** Leaving with a progress set and not sent asks first (José 01/12), as marking streets does. */
function LeaveQuestion(props: { onAnswer: (leave: boolean) => void }) {
  return (
    <View testID="avance-salir-pregunta" accessibilityRole="alert" className="gap-2 border-b border-outline/15 bg-surface px-4 py-3">
      <Text className="text-[15px] font-semibold text-on-surface">{RECORD_LEAVE_QUESTION}</Text>
      <View className="flex-row gap-2">
        <Pressable testID="avance-salir-si" onPress={() => props.onAnswer(true)} className="h-12 flex-1 items-center justify-center rounded-xl border border-error bg-surface"><Text className="text-[15px] font-bold text-error">{RECORD_LEAVE_YES}</Text></Pressable>
        <Pressable testID="avance-salir-no" onPress={() => props.onAnswer(false)} className="h-12 flex-1 items-center justify-center rounded-xl bg-primary"><Text className="text-[15px] font-bold text-on-primary">{RECORD_STAY}</Text></Pressable>
      </View>
    </View>
  );
}

/** Design ma04 on the phone: the map takes the top, the foot the bottom; side by side when the screen is wide. */
export function RecordScreen(props: RecordScreenProps) {
  const colors = useColores();
  const { amplia } = useDisposicion();
  const { height } = useWindowDimensions();
  const record = useRecord(props);
  const margins = useMargenes();
  const shown = useMemo(() => recordMapOf(props.map, props.streetId, record.draft, record.drops), [props.map, props.streetId, record.draft, record.drops]);
  // Framed once per street: the ring moving does not move the camera.
  // With room around the street, so its end and chainage tag stay clear of the zoom buttons.
  const view = useMemo(() => recordFrameOf(progressPreviewOf(props.map, props.streetId, STREET_ONLY).view), [props.map, props.streetId]);
  const { workName } = record;
  const [asking, setAsking] = useState(false);
  const close = () => (recordLeaveAsks(record.draft, record.opened) ? setAsking(true) : props.onClose());
  return (
    <View testID="avance-manual" className="flex-1">
      {/* The hint lives in the top bar, on the surface token (José 28/11: no light banner on dark). */}
      <View className="flex-row items-center gap-2 border-b border-outline/15 bg-surface px-4 py-1.5">
        <View className="min-w-0 flex-1">
          <Text testID="avance-titulo" numberOfLines={1} className="text-[18px] font-bold text-on-surface">{recordTitle(workName ?? null)}</Text>
          {workName ? <View className="flex-row items-center gap-1.5"><Hand size={14} color={colors.warning} /><Text testID="avance-pista" numberOfLines={1} className="shrink text-[13px] text-on-surface-variant">{recordHint(workName)}</Text></View> : null}
        </View>
        <Pressable testID="avance-cerrar" accessibilityLabel="Cerrar" onPress={close} className="h-11 w-11 items-center justify-center rounded-full"><X size={22} color={colors['on-surface']} /></Pressable>
      </View>
      {asking ? <LeaveQuestion onAnswer={(leave) => (leave ? props.onClose() : setAsking(false))} /> : null}
      {/* `padding` on Android too: edge-to-edge does not shrink the window for the keyboard (as PantallaEnModal). The map gives way, the % field stays in sight. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View className={`flex-1 ${amplia ? 'flex-row' : ''}`}>
        <View className="flex-1 overflow-hidden bg-surface-variant">
          <WorkMapSurface view={view} moves stretches={shown.stretch} stations={shown.stations} handles={shown.handles} onHandleDrop={record.drop} />
          {props.located ? <View pointerEvents="none" className="absolute right-3 top-3 rounded-xl border border-outline/20 bg-surface px-3 py-2"><Text testID="avance-ubicado" className="text-[14px] text-on-surface">{youAreOn(props.located)}</Text></View> : null}
        </View>
        {/* The system bar's room is outside the scroll (APK 01/12: «Registrar sin foto» started behind the navigation bar). */}
        <View className="rounded-t-3xl bg-surface" style={amplia ? { width: SIDE_WIDTH, paddingBottom: margins.pie } : { paddingBottom: margins.pie }}>
          <ScrollView keyboardShouldPersistTaps="handled" style={amplia ? { flexGrow: 0 } : { flexGrow: 0, maxHeight: height * FOOT_MAX_SHARE }} contentContainerStyle={{ padding: 12 }}>
            <RecordFoot record={record} map={props.map} streetId={props.streetId} located={props.located} onChangeStreet={props.onChangeStreet} />
          </ScrollView>
        </View>
      </View>
      </KeyboardAvoidingView>
    </View>
  );
}
