import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { ChevronLeft, Crosshair, Flag, MapPin, MoreHorizontal, Plus } from 'lucide-react-native';
import { STAGE_AMOUNTS, STAGE_TEXTS, draftStage, fixLineOf, fixProblemOf, nextStageName, progressProblemOf, stageEndsRequest, stageLineOf, stageProgressRequest, stageStepOf, stageWriteDone, type SiteStage, type StageEnd, type StageFix, type WorkStageWrite } from '@lilachat/shared';
import { CardRows } from '../../../ui/CardRows';
import { Sheet } from '../../../ui/Sheet';
import { SheetRow, SheetTitle } from '../../../ui/SheetMenu';
import { useColores } from '../../../ui/tema';
import type { ServiceScope } from '../serviceScope';
import { enqueueStageWrite } from './stageJobs';
import { useLiveFix } from './useLiveFix';
import { useSiteStages } from './useSiteStages';
import { useStageEndsExit } from './stageEndsSlot';

/** Which stage is open: by its id once Portal has it, by its name while it is born on the phone. */
type Picked = { id: string | null; name: string };
const isPicked = (stage: SiteStage, picked: Picked) => (picked.id && stage.id ? stage.id === picked.id : stage.name.trim().toLowerCase() === picked.name.trim().toLowerCase());

/**
 * «Etapas» of a service in the field (José 23/12, prototype «Obrix · campo»): the list, and one stage at a
 * time with ONE big action: fix its start here, then its end, then mark its progress. The rest goes in «⋯».
 * Every write leaves by the field queue, so the site without signal works the same.
 */
export function SiteStagesPanel({ scope }: { scope: ServiceScope }) {
  const stages = useSiteStages(scope);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [draft, setDraft] = useState<SiteStage | null>(null);
  const all = stages.list?.stages ?? [];
  const open = picked ? all.find((stage) => isPicked(stage, picked)) ?? (draft && isPicked(draft, picked) ? draft : null) : null;
  const startNew = () => {
    const fresh = draftStage(nextStageName(all));
    setDraft(fresh);
    setPicked({ id: null, name: fresh.name });
  };
  if (open) return <StageScreen scope={scope} stage={open} onPicked={setPicked} onBack={() => { setPicked(null); setDraft(null); }} />;
  return (
    <View testID="etapas-obra" className="w-full max-w-[720px] gap-3 self-center">
      <ExitRow />
      <StagesState stages={stages} />
      <StageRows stages={all} onPick={setPicked} />
      {stages.list || stages.failed ? <NewStageButton onPress={startNew} /> : null}
    </View>
  );
}

/** Inside the map's «Etapas»: the one way back to its cards (José 23/12: no second «volver»). */
function ExitRow() {
  const exit = useStageEndsExit();
  const colors = useColores();
  if (!exit) return null;
  return (
    <Pressable testID="etapas-gps-volver" onPress={exit} className="min-h-[44px] flex-row items-center gap-1 self-start pr-3">
      <ChevronLeft size={20} color={colors.primary} />
      <Text className="text-[15px] font-semibold text-primary">{STAGE_TEXTS.backToMap}</Text>
    </Pressable>
  );
}

/** Loading, empty, or the kept copy without signal with «Reintentar». */
function StagesState({ stages }: { stages: ReturnType<typeof useSiteStages> }) {
  if (stages.list === null && stages.loading) return <View testID="etapas-cargando" className="h-32 rounded-2xl bg-surface-variant" />;
  if (stages.failed) {
    return (
      <View className="flex-row items-center gap-2 rounded-xl bg-surface-variant px-3 py-2">
        <Text className="flex-1 text-[13px] text-on-surface-variant">{stages.list ? STAGE_TEXTS.savedCopy : STAGE_TEXTS.loadFailed}</Text>
        <Pressable testID="etapas-reintentar" onPress={() => void stages.reload()} className="min-h-[44px] justify-center px-2">
          <Text className="text-[14px] font-semibold text-primary">{STAGE_TEXTS.retry}</Text>
        </Pressable>
      </View>
    );
  }
  return stages.list?.stages.length === 0 ? <Text testID="etapas-vacio" className="px-1 text-[15px] text-on-surface-variant">{STAGE_TEXTS.empty}</Text> : null;
}

function StageRows({ stages, onPick }: { stages: SiteStage[]; onPick: (picked: Picked) => void }) {
  if (!stages.length) return null;
  return (
    <CardRows>
      {stages.map((stage, index) => (
        <Pressable key={stage.id ?? stage.name} testID={`etapa-fila-${index}`} onPress={() => onPick({ id: stage.id, name: stage.name })} className="min-h-[64px] justify-center px-4 py-3">
          <Text className="text-[16px] font-bold text-on-surface">{stage.name}{stage.pending ? ' · en cola' : ''}</Text>
          <Text className="text-[13px] text-on-surface-variant">{stageLineOf(stage)}</Text>
        </Pressable>
      ))}
    </CardRows>
  );
}

function NewStageButton({ onPress }: { onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="etapa-nueva" onPress={onPress} className="min-h-[52px] flex-row items-center justify-center gap-2 rounded-xl border border-outline">
      <Plus size={18} color={colors['on-surface']} />
      <Text className="text-[15px] font-semibold text-on-surface">{STAGE_TEXTS.newStage}</Text>
    </Pressable>
  );
}

const STEP_LABEL = { start: STAGE_TEXTS.fixStart, end: STAGE_TEXTS.fixEnd, progress: STAGE_TEXTS.markProgress } as const;
const STEP_HINT = { start: STAGE_TEXTS.startHint, end: STAGE_TEXTS.endHint, waiting: STAGE_TEXTS.waitingHint, progress: '' } as const;

function StageScreen(props: { scope: ServiceScope; stage: SiteStage; onPicked: (picked: Picked) => void; onBack: () => void }) {
  const { stage } = props;
  const colors = useColores();
  const step = stageStepOf(stage);
  const live = useLiveFix(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [marking, setMarking] = useState(false);
  const problem = live.denied ? 'Obrix necesita tu ubicación para fijar la etapa. Actívala en los ajustes del teléfono.' : fixProblemOf(live.fix);
  const queue = async (write: WorkStageWrite) => {
    await enqueueStageWrite(props.scope, write, stage.name);
    props.onPicked({ id: stage.id, name: stage.name });
    setNotice(stageWriteDone(write));
  };
  const fixEnd = (which: StageEnd) => {
    setMore(false);
    if (problem || !live.fix) return setNotice(problem);
    void queue(stageEndsRequest(stage, which, live.fix, Crypto.randomUUID()));
  };
  const blocker = step === 'progress' ? progressProblemOf(stage) : problem;
  const onMain = () => (blocker ? setNotice(blocker) : step === 'progress' ? setMarking(true) : step === 'waiting' ? undefined : fixEnd(step));
  return (
    <View testID="etapa-pantalla" className="w-full max-w-[720px] gap-4 self-center">
      <View className="flex-row items-center">
        <Pressable testID="etapa-volver" onPress={props.onBack} className="min-h-[44px] flex-row items-center gap-1 pr-3">
          <ChevronLeft size={20} color={colors.primary} />
          <Text className="text-[15px] font-semibold text-primary">{STAGE_TEXTS.back}</Text>
        </Pressable>
        <View className="flex-1" />
        {step === 'progress' || step === 'waiting' ? (
          <Pressable testID="etapa-mas" accessibilityLabel={STAGE_TEXTS.more} onPress={() => setMore(true)} className="h-11 w-11 items-center justify-center">
            <MoreHorizontal size={22} color={colors['on-surface']} />
          </Pressable>
        ) : null}
      </View>
      <View>
        <Text testID="etapa-nombre" className="text-[22px] font-extrabold text-on-surface">{stage.name}</Text>
        <Text testID="etapa-linea" className="text-[14px] text-on-surface-variant">{stageLineOf(stage)}</Text>
      </View>
      <FixCard fix={live.fix} stage={stage} />
      {STEP_HINT[step] ? <Text className="text-[15px] text-on-surface">{STEP_HINT[step]}</Text> : null}
      {step !== 'waiting' ? (
        <Pressable testID="etapa-accion" onPress={onMain} className={`min-h-[64px] items-center justify-center rounded-2xl px-4 ${blocker ? 'bg-surface-variant' : 'bg-primary'}`}>
          <Text className={`text-[17px] font-bold ${blocker ? 'text-on-surface-variant' : 'text-on-primary'}`}>{STEP_LABEL[step]}</Text>
        </Pressable>
      ) : null}
      {blocker ? <Text testID="etapa-problema" className="text-[14px] text-on-surface-variant">{blocker}</Text> : null}
      {notice ? <Text testID="etapa-aviso" className="text-[14px] font-semibold text-on-surface">{notice}</Text> : null}
      <Sheet visible={more} onClose={() => setMore(false)} tone="background" testID="etapa-menu">
        <SheetTitle onClose={() => setMore(false)} closeTestID="etapa-menu-cerrar">{stage.name}</SheetTitle>
        <CardRows>
          <SheetRow testID="etapa-mover-inicio" Icon={MapPin} label={STAGE_TEXTS.moveStart} onPress={() => fixEnd('start')} />
          <SheetRow testID="etapa-mover-fin" Icon={Flag} label={STAGE_TEXTS.moveEnd} onPress={() => fixEnd('end')} />
        </CardRows>
      </Sheet>
      <ProgressSheet visible={marking} stage={stage} onClose={() => setMarking(false)} onSave={(partidaId, pct) => { setMarking(false); void queue(stageProgressRequest(stage, partidaId, pct, new Date(), Crypto.randomUUID())); }} />
    </View>
  );
}

/** «Tu ubicación ±6 m» always on screen, and where the stage's ends already are. */
function FixCard({ fix, stage }: { fix: StageFix | null; stage: SiteStage }) {
  const colors = useColores();
  const endLine = (label: string, point: StageFix | null) => `${label}: ${point ? `fijado${point.accuracyM !== null ? ` ±${Math.round(point.accuracyM)} m` : ''}` : 'falta'}`;
  return (
    <View className="gap-1 rounded-2xl bg-surface-variant px-4 py-3">
      <View className="flex-row items-center gap-2">
        <Crosshair size={18} color={fix ? colors.primary : colors['on-surface-variant']} />
        <Text testID="etapa-gps" className="text-[16px] font-semibold text-on-surface">{fixLineOf(fix)}</Text>
      </View>
      <Text className="text-[13px] text-on-surface-variant">{endLine('Inicio', stage.start)} · {endLine('Fin', stage.end)}</Text>
    </View>
  );
}

function Chip(props: { testID: string; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable testID={props.testID} onPress={props.onPress} className={`min-h-[44px] justify-center rounded-full border px-4 ${props.on ? 'border-primary bg-primary' : 'border-outline'}`}>
      <Text className={`text-[15px] font-semibold ${props.on ? 'text-on-primary' : 'text-on-surface'}`}>{props.label}</Text>
    </Pressable>
  );
}

/** One partida and how much of the stage: two choices, no keyboard. The day is the tap's. */
function ProgressSheet(props: { visible: boolean; stage: SiteStage; onClose: () => void; onSave: (partidaId: string, pct: number) => void }) {
  const partidas = props.stage.partidas;
  const [partidaId, setPartidaId] = useState<string | null>(null);
  const [pct, setPct] = useState(100);
  const chosen = useMemo(() => partidaId ?? partidas[0]?.partidaId ?? null, [partidaId, partidas]);
  return (
    <Sheet visible={props.visible} onClose={props.onClose} testID="etapa-avance">
      <SheetTitle onClose={props.onClose} closeTestID="etapa-avance-cerrar">{`${STAGE_TEXTS.progressTitle} · ${props.stage.name}`}</SheetTitle>
      {partidas.length === 0 ? <Text className="px-2 pb-4 text-[15px] text-on-surface-variant">{STAGE_TEXTS.noPartidas}</Text> : (
        <View className="gap-4 px-2 pb-2">
          <View className="gap-2">
            <Text className="text-[13px] font-bold text-on-surface-variant">{STAGE_TEXTS.partida}</Text>
            <View className="flex-row flex-wrap gap-2">
              {partidas.map((share, index) => <Chip key={share.partidaId} testID={`etapa-partida-${index}`} label={`${share.name} · ${Math.round(share.pct)} %`} on={chosen === share.partidaId} onPress={() => setPartidaId(share.partidaId)} />)}
            </View>
          </View>
          <View className="gap-2">
            <Text className="text-[13px] font-bold text-on-surface-variant">{STAGE_TEXTS.amount}</Text>
            <View className="flex-row flex-wrap gap-2">
              {STAGE_AMOUNTS.map((amount) => <Chip key={amount.pct} testID={`etapa-cantidad-${amount.pct}`} label={amount.label} on={pct === amount.pct} onPress={() => setPct(amount.pct)} />)}
            </View>
          </View>
          <Pressable testID="etapa-guardar-avance" onPress={() => chosen && props.onSave(chosen, pct)} className="min-h-[56px] items-center justify-center rounded-2xl bg-primary">
            <Text className="text-[17px] font-bold text-on-primary">{STAGE_TEXTS.save}</Text>
          </Pressable>
        </View>
      )}
    </Sheet>
  );
}
