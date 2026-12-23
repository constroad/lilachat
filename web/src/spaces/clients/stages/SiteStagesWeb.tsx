import { useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronLeft, Crosshair, MoreHorizontal, Plus } from 'lucide-react';
import { STAGE_AMOUNTS, STAGE_TEXTS, draftStage, fixLineOf, fixProblemOf, nextStageName, progressProblemOf, stageEndsRequest, stageLineOf, stageProgressRequest, stageStepOf, stageWriteDone, type SiteStage, type StageEnd, type StageFix, type WorkStageWrite } from '@lilachat/shared';
import { MenuRoot } from '../../../ui/MenuRoot';
import { MENU_PANEL, MENU_ROW } from '../../../ui/menuStyle';
import { useStageEndsExit } from './stageEndsSlot';
import { useBrowserFix, useSiteStagesWeb, type SiteStagesWeb as Stages, type StageWhere } from './useSiteStagesWeb';

type Picked = { id: string | null; name: string };
const isPicked = (stage: SiteStage, picked: Picked) => (picked.id && stage.id ? stage.id === picked.id : stage.name.trim().toLowerCase() === picked.name.trim().toLowerCase());
const newKey = (): string => crypto.randomUUID();

/** Inside the map's «Etapas»: the one way back to its cards (José 23/12: no second «volver»). */
function ExitRow() {
  const exit = useStageEndsExit();
  if (!exit) return null;
  return <button type="button" data-testid="etapas-gps-volver" onClick={exit} className="flex min-h-[44px] items-center gap-1 self-start pr-3 text-[15px] font-semibold text-primary"><ChevronLeft size={20} />{STAGE_TEXTS.backToMap}</button>;
}

/**
 * «Etapas» of a service on the web (José 23/12, the same as the APK): the list, and one stage at a time with
 * one big action — fix its start where you are, then its end, then mark its progress; moving an end is in «⋯».
 */
export function SiteStagesWeb({ where }: { where: StageWhere }) {
  const stages = useSiteStagesWeb(where);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [draft, setDraft] = useState<SiteStage | null>(null);
  const all = stages.list?.stages ?? [];
  const open = picked ? all.find((stage) => isPicked(stage, picked)) ?? (draft && isPicked(draft, picked) ? draft : null) : null;
  const startNew = () => {
    const fresh = draftStage(nextStageName(all));
    setDraft(fresh);
    setPicked({ id: null, name: fresh.name });
  };
  if (open) return <StageView stages={stages} stage={open} onBack={() => { setPicked(null); setDraft(null); }} />;
  return (
    <div data-testid="etapas-obra" className="mx-auto flex w-full max-w-[720px] flex-col gap-3">
      <ExitRow />
      <StagesState stages={stages} />
      {all.length ? (
        <ul className="overflow-hidden rounded-2xl bg-surface ring-1 ring-outline/10 [&>*+*]:border-t [&>*+*]:border-outline/15">
          {all.map((stage, index) => (
            <li key={stage.id ?? stage.name}>
              <button type="button" data-testid={`etapa-fila-${index}`} onClick={() => setPicked({ id: stage.id, name: stage.name })} className="flex min-h-[64px] w-full flex-col justify-center px-4 py-3 text-left hover:bg-on-surface/5">
                <span className="text-base font-bold">{stage.name}</span>
                <span className="text-[13px] text-on-surface-variant">{stageLineOf(stage)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {stages.list || stages.failed ? (
        <button type="button" data-testid="etapa-nueva" onClick={startNew} className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-outline/30 text-[15px] font-semibold hover:bg-on-surface/5">
          <Plus size={18} /> {STAGE_TEXTS.newStage}
        </button>
      ) : null}
    </div>
  );
}

function StagesState({ stages }: { stages: Stages }) {
  if (stages.failed) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-surface-variant px-3 py-2 text-[13px] text-on-surface-variant">
        <span className="flex-1">{STAGE_TEXTS.loadFailed}</span>
        <button type="button" data-testid="etapas-reintentar" onClick={stages.reload} className="min-h-[44px] px-2 text-sm font-semibold text-primary">{STAGE_TEXTS.retry}</button>
      </div>
    );
  }
  if (!stages.list) return <div data-testid="etapas-cargando" className="h-32 animate-pulse rounded-2xl bg-surface" />;
  return stages.list.stages.length ? null : <p data-testid="etapas-vacio" className="px-1 text-[15px] text-on-surface-variant">{STAGE_TEXTS.empty}</p>;
}

const STEP_LABEL = { start: STAGE_TEXTS.fixStart, end: STAGE_TEXTS.fixEnd, progress: STAGE_TEXTS.markProgress } as const;
const STEP_HINT = { start: STAGE_TEXTS.startHint, end: STAGE_TEXTS.endHint, waiting: STAGE_TEXTS.waitingHint, progress: '' } as const;
const DENIED = 'Obrix necesita tu ubicación para fijar la etapa. Permítela en el navegador.';

function StageView(props: { stages: Stages; stage: SiteStage; onBack: () => void }) {
  const { stage, stages } = props;
  const step = stageStepOf(stage);
  const live = useBrowserFix();
  const [notice, setNotice] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const problem = live.denied ? DENIED : fixProblemOf(live.fix);
  const send = async (write: WorkStageWrite) => {
    const failure = await stages.write(write);
    setNotice(failure ?? stageWriteDone(write));
  };
  const fixEnd = (which: StageEnd) => {
    if (problem || !live.fix) return setNotice(problem);
    void send(stageEndsRequest(stage, which, live.fix, newKey()));
  };
  const blocker = step === 'progress' ? progressProblemOf(stage) : problem;
  const blocked = Boolean(blocker);
  const onMain = () => (blocker ? setNotice(blocker) : step === 'progress' ? setMarking(true) : step === 'waiting' ? undefined : fixEnd(step));
  return (
    <div data-testid="etapa-pantalla" className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
      <div className="flex items-center">
        <button type="button" data-testid="etapa-volver" onClick={props.onBack} className="flex min-h-[44px] items-center gap-1 pr-3 text-[15px] font-semibold text-primary"><ChevronLeft size={20} />{STAGE_TEXTS.back}</button>
        <span className="flex-1" />
        {step === 'progress' ? <StageMore onMove={fixEnd} /> : null}
      </div>
      <div>
        <h2 data-testid="etapa-nombre" className="text-[22px] font-extrabold">{stage.name}</h2>
        <p data-testid="etapa-linea" className="text-sm text-on-surface-variant">{stageLineOf(stage)}</p>
      </div>
      <FixCard fix={live.fix} stage={stage} />
      {STEP_HINT[step] ? <p className="text-[15px]">{STEP_HINT[step]}</p> : null}
      {step !== 'waiting' && !marking ? (
        <button type="button" data-testid="etapa-accion" disabled={stages.busy} onClick={onMain} className={`min-h-[64px] rounded-2xl px-4 text-[17px] font-bold disabled:opacity-60 ${blocked ? 'bg-surface-variant text-on-surface-variant' : 'bg-primary text-on-primary'}`}>{STEP_LABEL[step]}</button>
      ) : null}
      {blocked ? <p data-testid="etapa-problema" className="text-sm text-on-surface-variant">{blocker}</p> : null}
      {marking ? <ProgressPanel stage={stage} busy={stages.busy} onCancel={() => setMarking(false)} onSave={(partidaId, pct) => { setMarking(false); void send(stageProgressRequest(stage, partidaId, pct, new Date(), newKey())); }} /> : null}
      {notice ? <p data-testid="etapa-aviso" role="status" className="text-sm font-semibold">{notice}</p> : null}
    </div>
  );
}

function StageMore({ onMove }: { onMove: (which: StageEnd) => void }) {
  return (
    <MenuRoot>
      <DropdownMenu.Trigger data-testid="etapa-mas" aria-label={STAGE_TEXTS.more} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-on-surface/5"><MoreHorizontal size={22} /></DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className={MENU_PANEL}>
          <DropdownMenu.Item data-testid="etapa-mover-inicio" className={MENU_ROW} onSelect={() => onMove('start')}>{STAGE_TEXTS.moveStart}</DropdownMenu.Item>
          <DropdownMenu.Item data-testid="etapa-mover-fin" className={MENU_ROW} onSelect={() => onMove('end')}>{STAGE_TEXTS.moveEnd}</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </MenuRoot>
  );
}

function FixCard({ fix, stage }: { fix: StageFix | null; stage: SiteStage }) {
  const endLine = (label: string, point: StageFix | null) => `${label}: ${point ? `fijado${point.accuracyM !== null ? ` ±${Math.round(point.accuracyM)} m` : ''}` : 'falta'}`;
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-surface-variant px-4 py-3">
      <span className="flex items-center gap-2 text-base font-semibold"><Crosshair size={18} className={fix ? 'text-primary' : 'text-on-surface-variant'} /><span data-testid="etapa-gps">{fixLineOf(fix)}</span></span>
      <span className="text-[13px] text-on-surface-variant">{endLine('Inicio', stage.start)} · {endLine('Fin', stage.end)}</span>
    </div>
  );
}

const chip = (on: boolean) => `min-h-[44px] rounded-full border px-4 text-[15px] font-semibold ${on ? 'border-primary bg-primary text-on-primary' : 'border-outline/30 hover:bg-on-surface/5'}`;

/** One partida and how much of the stage: two choices, nothing typed. The day is the tap's. */
function ProgressPanel(props: { stage: SiteStage; busy: boolean; onCancel: () => void; onSave: (partidaId: string, pct: number) => void }) {
  const partidas = props.stage.partidas;
  const [partidaId, setPartidaId] = useState<string | null>(partidas[0]?.partidaId ?? null);
  const [pct, setPct] = useState(100);
  if (!partidas.length) return <p className="text-[15px] text-on-surface-variant">{STAGE_TEXTS.noPartidas}</p>;
  return (
    <div data-testid="etapa-avance" className="flex flex-col gap-4 rounded-2xl bg-surface p-4 ring-1 ring-outline/10">
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-bold text-on-surface-variant">{STAGE_TEXTS.partida}</span>
        <div className="flex flex-wrap gap-2">{partidas.map((share, index) => <button type="button" key={share.partidaId} data-testid={`etapa-partida-${index}`} aria-pressed={partidaId === share.partidaId} onClick={() => setPartidaId(share.partidaId)} className={chip(partidaId === share.partidaId)}>{`${share.name} · ${Math.round(share.pct)} %`}</button>)}</div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-bold text-on-surface-variant">{STAGE_TEXTS.amount}</span>
        <div className="flex flex-wrap gap-2">{STAGE_AMOUNTS.map((amount) => <button type="button" key={amount.pct} data-testid={`etapa-cantidad-${amount.pct}`} aria-pressed={pct === amount.pct} onClick={() => setPct(amount.pct)} className={chip(pct === amount.pct)}>{amount.label}</button>)}</div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={props.onCancel} className="min-h-[52px] flex-1 rounded-2xl border border-outline/30 font-semibold">Cancelar</button>
        <button type="button" data-testid="etapa-guardar-avance" disabled={props.busy || !partidaId} onClick={() => partidaId && props.onSave(partidaId, pct)} className="min-h-[52px] flex-[2] rounded-2xl bg-primary font-bold text-on-primary disabled:opacity-60">{STAGE_TEXTS.save}</button>
      </div>
    </div>
  );
}
