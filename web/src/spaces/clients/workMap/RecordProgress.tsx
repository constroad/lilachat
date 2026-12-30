import { useBackCloses } from '../../../pwa/useBackCloses';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Hand, X } from 'lucide-react';
import { GPS_UNAVAILABLE, recordedProgressIdOf, layerDraftFor, manualEndFromGps, nudgeManualEnd, pickManualWork, progressPreviewOf, RECORD_NUDGE_M, RECORD_PERCENT_LABEL, cleanDecimalText, decimalOf, decimalTextFollows, recordAtPercent, recordDoneText, recordFrameOf, recordLeaveAsks, RECORD_LEAVE_QUESTION, RECORD_LEAVE_YES, RECORD_STAY, streetPercentOf, recordDropAt, recordHint, recordMapOf, recordProblem, recordTitle, recordWholeStreet, recordWorkRows, runManualProgress, youAreOn, type GpsStreet, type ManualPhotoUpload, type ManualProgressDraft, type MapEditSend, type RecordBusy, type StreetEnd, type WorkMap, type WorkMapPoint } from '@lilachat/shared';
import { DrivePhotoInput } from '../ServiceDriveWeb';
import type { PickerHandle } from '../../../chat/camera/cameraRequests';
import { lazyChunk } from '../../../ui/lazyChunk';
import { readGpsOnce } from './useGpsWalk';
import { RecordSteps, type ReachProps } from './RecordSteps';

const WorkMapCanvas = lazyChunk(() => import('./WorkMapCanvas'));

type Answer = { ok: boolean; message: string } | null;
const STREET_ONLY = { workId: null, fromM: 0, toM: 0 };
/** The record made: its id when Portal answered it, whether a photo went with it, and what it was (José 30/12). */
export type RecordAnswer = { ok: true; message: string; progressId: string | null; withPhoto: boolean; workName: string; detail: string };
export type RecordScreenProps = { map: WorkMap; streetId: string; send: MapEditSend; uploadPhoto?: ManualPhotoUpload<File>; initial?: ManualProgressDraft; /** The layer picked on opening (ma01), when the street carries it. */ workId?: string | null; located: GpsStreet | null; onChangeStreet: () => void; onClose: () => void; onAnswer: (answer: RecordAnswer) => void };

/** The ring's place as % of the street: a slider and a typed % in one compact row (José 28/11). */
function PercentControl(props: { percent: number; onPercent: (percent: number) => void }) {
  const [text, setText] = useState(String(props.percent));
  useEffect(() => {
    setText((typed) => decimalTextFollows(typed, props.percent));
  }, [props.percent]);
  const typed = (raw: string) => {
    const cleaned = cleanDecimalText(raw);
    setText(cleaned);
    const value = decimalOf(cleaned);
    if (value !== null) props.onPercent(value);
  };
  return (
    <div className="flex items-center gap-2">
      <input type="range" min={0} max={100} step={0.1} aria-label={RECORD_PERCENT_LABEL} data-testid="avance-porcentaje-slider" value={props.percent} onChange={(event) => props.onPercent(Number(event.target.value))} className="h-11 min-w-0 flex-1 accent-primary" />
      <label className="flex h-11 shrink-0 items-center gap-1 rounded-xl border border-outline/25 bg-surface px-2 text-[15px] font-semibold text-on-surface focus-within:border-primary">
        <input inputMode="decimal" aria-label={RECORD_PERCENT_LABEL} data-testid="avance-porcentaje" value={text} onFocus={(event) => event.currentTarget.select()} onChange={(event) => typed(event.target.value)} className="w-14 bg-transparent text-right outline-none" />%
      </label>
    </div>
  );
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
  const [entryId] = useState(() => crypto.randomUUID());
  const [answer, setAnswer] = useState<Answer>(null);
  const [busy, setBusy] = useState<RecordBusy>(null);
  const [photo, setPhoto] = useState<File | null>(null);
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
  const workName = start.works.find((work) => work.id === draft.workId)?.name ?? null;
  /** The photo of step 4 goes to the service's Drive first, then the progress with its id. */
  const submit = async () => {
    const problem = recordProblem(props.map, props.streetId, lengthM, draft);
    if (problem) return setAnswer({ ok: false, message: problem });
    setBusy('main');
    const uploaded = photo && props.uploadPhoto ? await props.uploadPhoto(photo) : null;
    if (uploaded && !uploaded.ok) { setBusy(null); return setAnswer(uploaded); }
    const photoIds = uploaded?.ok ? [uploaded.mediaId] : [];
    const sent = await runManualProgress({ map: props.map, streetId: props.streetId, lengthM, draft: { ...draft, photoIds: [...draft.photoIds, ...photoIds] }, entryId, send: props.send, now: new Date() });
    setBusy(null);
    if (!sent.ok) return setAnswer(sent);
    return props.onAnswer({ ok: true, message: sent.message, progressId: recordedProgressIdOf(sent), withPhoto: draft.photoIds.length + photoIds.length > 0, workName: workName ?? '', detail: recordDoneText(street?.name ?? '', draft, street?.widthM) });
  };
  return { street, lengthM, rows, workName, draft, opened, drops, answer, busy, photo, setPhoto, change, moved, drop, toMe, submit };
}

/** The four steps (José 30/12) beside or under the map; the map keeps the ring to drag. */
function RecordFoot(props: { record: ReturnType<typeof useRecord>; map: WorkMap; streetId: string; canPhoto: boolean; located: GpsStreet | null; onChangeStreet: () => void }) {
  const { record } = props;
  const camera = useRef<PickerHandle>(null);
  const reach: ReachProps = {
    draft: record.draft, lengthM: record.lengthM, widthM: record.street?.widthM, streetName: record.street?.name ?? '', busy: record.busy,
    percent: <PercentControl percent={streetPercentOf(record.draft.toM, record.lengthM)} onPercent={(percent) => record.moved(recordAtPercent(record.draft, record.lengthM, percent))} />,
    onNudge: (sign) => record.moved(nudgeManualEnd(record.draft, sign * RECORD_NUDGE_M, record.lengthM)),
    onToMe: () => void record.toMe(),
    onToEnd: () => record.moved(recordWholeStreet(props.map, props.streetId, record.draft, record.lengthM)),
    onChange: props.onChangeStreet,
  };
  // A second tap takes the photo off; the first opens the camera or the files.
  const photo = () => (record.photo ? record.setPhoto(null) : camera.current?.click());
  return (
    <>
      {props.canPhoto ? <DrivePhotoInput ref={camera} testId="avance-foto-archivo" onFile={(file) => { if (file) record.setPhoto(file); }} /> : null}
      <RecordSteps rows={record.rows} workName={record.workName} located={props.located} reach={reach} photo={record.photo?.name ?? null} canPhoto={props.canPhoto} error={record.answer?.ok === false ? record.answer.message : null}
        onWork={(workId) => record.change(pickManualWork(props.map, props.streetId, record.draft, workId))} onPhoto={photo} onNote={(note) => record.change({ ...record.draft, note })} onSend={() => void record.submit()} />
    </>
  );
}

/** Leaving with a progress set and not sent asks first (José 01/12), as marking streets does. */
function LeaveQuestion(props: { onAnswer: (leave: boolean) => void }) {
  return (
    <div data-testid="avance-salir-pregunta" role="alertdialog" className="space-y-2 border-b border-outline/15 bg-surface px-4 py-3">
      <p className="text-[15px] font-semibold text-on-surface">{RECORD_LEAVE_QUESTION}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" data-testid="avance-salir-si" onClick={() => props.onAnswer(true)} className="h-12 rounded-xl border border-error bg-surface text-[15px] font-bold text-error">{RECORD_LEAVE_YES}</button>
        <button type="button" data-testid="avance-salir-no" onClick={() => props.onAnswer(false)} className="h-12 rounded-xl bg-primary text-[15px] font-bold text-on-primary">{RECORD_STAY}</button>
      </div>
    </div>
  );
}

/** Design ma04 on the web: the map on top and the foot below; side by side on a wide screen. */
export function RecordScreen(props: RecordScreenProps) {
  const record = useRecord(props);
  const shown = useMemo(() => recordMapOf(props.map, props.streetId, record.draft, record.drops), [props.map, props.streetId, record.draft, record.drops]);
  // Framed once per street: the ring moving does not move the camera.
  // With room around the street, so its end and chainage tag stay clear of the zoom buttons.
  const view = useMemo(() => recordFrameOf(progressPreviewOf(props.map, props.streetId, STREET_ONLY).view), [props.map, props.streetId]);
  const { workName } = record;
  const [asking, setAsking] = useState(false);
  const close = () => (recordLeaveAsks(record.draft, record.opened) ? setAsking(true) : props.onClose());
  useBackCloses(true, close);
  return (
    <div data-testid="avance-manual" className="flex min-h-0 flex-1 flex-col">
      {/* The hint lives in the top bar, on the surface token (José 28/11: no light banner on dark). */}
      <div className="flex items-center gap-2 border-b border-outline/15 bg-surface px-4 py-1.5">
        <div className="min-w-0 flex-1">
          <p data-testid="avance-titulo" className="truncate text-[18px] font-bold text-on-surface">{recordTitle(workName ?? null)}</p>
          {workName ? <p data-testid="avance-pista" className="flex items-center gap-1.5 text-[13px] text-on-surface-variant"><Hand size={14} className="shrink-0 text-warning" /><span className="truncate">{recordHint(workName)}</span></p> : null}
        </div>
        <button type="button" data-testid="avance-cerrar" aria-label="Cerrar" onClick={close} className="flex h-11 w-11 items-center justify-center rounded-full text-on-surface"><X size={22} /></button>
      </div>
      {asking ? <LeaveQuestion onAnswer={(leave) => (leave ? props.onClose() : setAsking(false))} /> : null}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="relative min-h-[240px] flex-1 overflow-hidden bg-surface-variant">
          <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-surface-variant" />}>
            <WorkMapCanvas view={view} expanded stretches={shown.stretch} stations={shown.stations} handles={shown.handles} onHandleDrop={record.drop} />
          </Suspense>
          {props.located ? <p data-testid="avance-ubicado" className="pointer-events-none absolute right-3 top-3 rounded-xl border border-outline/20 bg-surface px-3 py-2 text-[14px] text-on-surface shadow-md">{youAreOn(props.located)}</p> : null}
        </div>
        <div className="max-h-[52dvh] overflow-y-auto rounded-t-3xl bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:max-h-none md:w-[380px] md:rounded-none">
          <RecordFoot record={record} map={props.map} streetId={props.streetId} canPhoto={Boolean(props.uploadPhoto)} located={props.located} onChangeStreet={props.onChangeStreet} />
        </div>
      </div>
    </div>
  );
}
