import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Check, ChevronRight, X } from 'lucide-react-native';
import { addPhotoToProgress, layerRecordMap, RECORD_STEP_TEXTS, locateRecordStreet, type RecordLocation, progressPreviewOf, RECORD_LOCATING, RECORD_WHICH_STREET, recordStageOf, recordStreetChoices, recordTitle, type ManualPhotoUpload, type ManualProgressDraft, type MapEditSend, type ProgressPhotoResult, type WorkMap } from '@lilachat/shared';
import type { CapturedShot } from '../../../chat/camara/cameraRequests';
import { Modal } from '../../../ui/Modal';
import { useColores } from '../../../ui/tema';
import { useMargenes } from '../../../ui/useMargenes';
import { readGpsOnce } from './useGpsWalk';
import { takeFieldPhoto } from '../useDriveUpload';
import { AddProgressPhoto } from './AddProgressPhoto';
import { RecordScreen, type RecordAnswer } from './RecordProgress';
import { WorkMapSurface } from './WorkMapSurface';

export type PhotoAsset = CapturedShot;

/** The street in the street's detail (design o-03): what is done on it. */
export function ProgressPreview(props: { map: WorkMap; streetId: string; draft: Pick<ManualProgressDraft, 'workId' | 'fromM' | 'toM'> }) {
  const preview = useMemo(() => progressPreviewOf(props.map, props.streetId, props.draft), [props.map, props.streetId, props.draft]);
  return (
    <View testID="avance-mapa" pointerEvents="none" className="h-[200px] overflow-hidden rounded-xl border-[1.5px] border-outline/15 bg-surface-variant">
      <WorkMapSurface view={preview.view} moves={false} stretches={preview.stretch} stations={preview.stations} />
    </View>
  );
}

/** One GPS read when the screen opens: which worked street the phone is on (design ma04). */
function useLocatedStreet(map: WorkMap): RecordLocation {
  const [located, setLocated] = useState<RecordLocation>(null);
  const latest = useRef(map);
  latest.current = map;
  useEffect(() => { const stop = locateRecordStreet(readGpsOnce, () => latest.current, setLocated); return stop; }, []);
  return located;
}

/** «¿En qué calle?»: the GPS could not tell, or the person tapped «Cambiar». */
function StreetChooser(props: { map: WorkMap; problem: string | null; locating: boolean; onPick: (streetId: string) => void; onClose: () => void }) {
  const colors = useColores();
  const streets = recordStreetChoices(props.map);
  return (
    <ScrollView testID="avance-elegir-calle" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 8 }}>
      <View className="flex-row items-center justify-between">
        <Text className="text-[22px] font-bold text-on-surface">{RECORD_WHICH_STREET}</Text>
        <Pressable accessibilityLabel="Cerrar" onPress={props.onClose} className="h-11 w-11 items-center justify-center rounded-full"><X size={22} color={colors['on-surface']} /></Pressable>
      </View>
      {props.locating ? <Text testID="avance-ubicando" className="text-[14px] text-on-surface-variant">{RECORD_LOCATING}</Text> : null}
      {props.problem ? <Text className="text-[14px] text-on-surface-variant">{props.problem}</Text> : null}
      {streets.map((street) => (
        <Pressable key={street.id} testID={`avance-calle-${street.id}`} onPress={() => props.onPick(street.id)} className="min-h-[56px] flex-row items-center justify-between rounded-xl border border-outline/20 bg-surface px-4">
          <Text className="flex-1 text-[16px] font-semibold text-on-surface">{street.name}</Text>
          <ChevronRight size={18} color={colors['on-surface-variant']} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** «Avance registrado» (José 30/12): what was saved, «Deshacer» while Portal has it, and «Agregar foto» if it went without. */
function Sent(props: { message: string; recorded: RecordAnswer | null; addPhoto?: { id: string; add: () => Promise<ProgressPhotoResult | null> }; onUndo?: () => Promise<string | null>; onDone: () => void }) {
  const colors = useColores();
  const [undo, setUndo] = useState<{ busy: boolean; said: string | null }>({ busy: false, said: null });
  const { recorded } = props;
  const run = async () => {
    if (!props.onUndo) return;
    setUndo({ busy: true, said: null });
    const failure = await props.onUndo();
    if (!failure) return props.onDone();
    return setUndo({ busy: false, said: failure });
  };
  return (
    <View className="flex-1 justify-center gap-4 p-6">
      <View className="items-center gap-2">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-primary/15"><Check size={28} color={colors.primary} /></View>
        <Text testID="avance-registrado" className="text-[22px] font-bold text-on-surface">{RECORD_STEP_TEXTS.doneTitle}</Text>
        {recorded?.workName ? <Text className="text-[16px] font-bold text-on-surface">{recorded.workName}</Text> : null}
        {recorded?.detail ? <Text testID="avance-registrado-detalle" className="text-center text-[14px] text-on-surface-variant">{recorded.detail}</Text> : null}
        <Text testID="avance-manual-respuesta" className="text-center text-[14px] text-on-surface-variant">{props.message}</Text>
        {props.onUndo ? <Text className="text-center text-[13px] text-on-surface-variant">{RECORD_STEP_TEXTS.doneHint}</Text> : null}
      </View>
      {props.addPhoto ? <AddProgressPhoto id={props.addPhoto.id} photos={0} add={props.addPhoto.add} /> : null}
      {undo.said ? <Text accessibilityRole="alert" className="text-[14px] font-semibold text-error">{undo.said}</Text> : null}
      <View className="flex-row gap-2">
        {props.onUndo ? <Pressable testID="avance-deshacer" disabled={undo.busy} onPress={() => void run()} className={`h-14 flex-1 items-center justify-center rounded-xl border border-outline/25 ${undo.busy ? 'opacity-60' : ''}`}><Text className="text-[15px] font-bold text-on-surface">{RECORD_STEP_TEXTS.undo}</Text></Pressable> : null}
        <Pressable testID="avance-listo" onPress={props.onDone} className="h-14 flex-1 items-center justify-center rounded-xl bg-primary"><Text className="text-[15px] font-bold text-on-primary">{RECORD_STEP_TEXTS.ok}</Text></Pressable>
      </View>
    </View>
  );
}

/** `streetId`: the street it opens on; null lets the GPS pick it. `initial`: already filled (#253). */
type Props = { map: WorkMap; streetId: string | null; send: MapEditSend; uploadPhoto?: ManualPhotoUpload<PhotoAsset>; initial?: ManualProgressDraft; /** The layer it opens on (ma01 «Registrar avance de <capa>»). */ workId?: string | null; /** «Deshacer» on the record just made (José 30/12); a failure says why. */ onUndo?: (progressId: string) => Promise<string | null>; onDone: () => void };

/** «Registrar avance» (design ma04, José 28/11): a full screen over the map; it waits for an admin's approval. */
export function ManualProgress(props: Props) {
  const margins = useMargenes();
  // From a layer (ma01) the GPS and «¿En qué calle?» look only at that layer's streets.
  const layerMap = useMemo(() => layerRecordMap(props.map, props.workId ?? null), [props.map, props.workId]);
  const located = useLocatedStreet(layerMap);
  const [picked, setPicked] = useState<string | null>(props.streetId);
  const [choosing, setChoosing] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<RecordAnswer | null>(null);
  const stage = recordStageOf({ picked, located, choosing, sent });
  const answered = (answer: RecordAnswer) => { setRecorded(answer); setSent(answer.message); };
  const { uploadPhoto, send } = props;
  const later = recorded?.progressId && !recorded.withPhoto && uploadPhoto ? { id: recorded.progressId, add: () => addPhotoToProgress({ take: takeFieldPhoto, upload: uploadPhoto, send, progressId: recorded.progressId! }) } : undefined;
  const undo = recorded?.progressId && props.onUndo ? () => props.onUndo!(recorded.progressId!) : undefined;
  const body = stage.kind === 'sent' ? <Sent message={stage.message} recorded={recorded} addPhoto={later} onUndo={undo} onDone={props.onDone} />
    : stage.kind === 'record' ? <RecordScreen key={stage.streetId} map={props.map} streetId={stage.streetId} send={props.send} uploadPhoto={props.uploadPhoto} initial={stage.streetId === props.streetId ? props.initial : undefined} located={stage.located} workId={props.workId ?? null} onChangeStreet={() => setChoosing(true)} onClose={props.onDone} onAnswer={answered} />
      : <StreetChooser map={layerMap} problem={stage.problem} locating={stage.locating} onPick={(id) => { setPicked(id); setChoosing(false); }} onClose={props.onDone} />;
  return (
    <Modal visible animationType="slide" onRequestClose={props.onDone}>
      {/* The record screen pads its own foot (system bar), so that room stays inside its scroll. */}
      <View accessibilityLabel={recordTitle(null)} className="flex-1 bg-background" style={{ paddingTop: margins.cabecera, paddingBottom: stage.kind === 'record' ? 0 : margins.pie }}>{body}</View>
    </Modal>
  );
}
