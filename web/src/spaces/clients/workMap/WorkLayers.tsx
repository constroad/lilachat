import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, Crosshair, Paintbrush, Plus, X } from 'lucide-react';
import { BRUSH_QUEUE_IDLE, STAGE_TEXTS, brushLinesOf, createdOrRefusal, percentLabel, sendWorkStage, stageCardsOf, startBrushQueue, workRowsOf, workStageRequest, type Brush, type BrushQueue, type MapEditSend, type WorkMapLine, type StageCard, type WorkMap, type WorkMapPoint, type WorkRow } from '@lilachat/shared';
import { NewLabel } from './ScopeForm';
import { LayerActions } from './LayerActions';
import { KICKER } from './WorkMapPanel';
import { useStageEnds } from '../stages/stageEndsSlot';

export type LayersKind = 'stages' | 'works';
const NO_LINES: WorkMapLine[] = [];
type Props = { map: WorkMap; kind: LayersKind; send: MapEditSend; brush: Brush | null; onBrush: (brush: Brush | null) => void; /** «Agregar trabajo» opens «Nueva capa» (ma03). */ onNewLayer: () => void; onClose: () => void };

/** «Agregar trabajo»: «Nueva capa» (design ma03) instead of a name field. */
export const NewLayerButton = (props: { testId: string; label: string; onClick: () => void }) => (
  <button type="button" data-testid={props.testId} onClick={props.onClick} className="flex h-9 items-center gap-1.5 rounded-full border border-dashed border-primary/40 px-3 text-[13px] font-semibold text-primary"><Plus size={14} />{props.label}</button>
);

const BRUSH_BUTTON = 'flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold';
const brushClass = (on: boolean) => `${BRUSH_BUTTON} ${on ? 'border-primary bg-primary text-on-primary' : 'border-primary/30 text-primary'}`;
const same = (brush: Brush | null, kind: Brush['kind'], id: string) => brush?.kind === kind && brush.id === id;

function StageCardView(props: { card: StageCard; on: boolean; onBrush: () => void; actions: ReactNode }) {
  const { card } = props;
  return (
    <li data-testid={`etapa-${card.id}`} className={`rounded-xl border-[1.5px] bg-surface p-4 ${props.on ? 'border-primary' : 'border-outline/15'}`}>
      <div className="flex flex-wrap items-start gap-x-1 gap-y-0">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-on-surface">{card.name}</p>
          <p className="mt-0.5 font-mono text-[12px] text-on-surface-variant">{card.line}</p>
        </div>
        {props.actions}
        <p className="shrink-0 text-right text-[22px] font-extrabold tabular-nums text-primary">{percentLabel(card.percent)}</p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-outline/15"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, card.percent)}%` }} /></div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-outline/10 pt-3">
        <p className="text-[12px] text-on-surface-variant">{card.days}</p>
        <button type="button" data-testid={`etapa-brocha-${card.id}`} aria-pressed={props.on} onClick={props.onBrush} className={brushClass(props.on)}><Paintbrush size={14} />{props.on ? 'Tocando calles' : 'Tocar calles'}</button>
      </div>
      {card.streets.length ? <div className="mt-2 flex flex-wrap gap-1.5">{card.streets.map((street) => <span key={street.id} className="rounded-md border border-outline/20 px-2 py-0.5 text-[12px] text-on-surface">{street.name}</span>)}</div> : null}
    </li>
  );
}

function Stages(props: Omit<Props, 'kind' | 'onClose'>) {
  const { cards, loose } = stageCardsOf(props.map);
  return (
    <>
      <ul className="mt-4 space-y-3">{cards.map((card) => <StageCardView key={card.id} card={card} on={same(props.brush, 'stage', card.id)} onBrush={() => props.onBrush(same(props.brush, 'stage', card.id) ? null : { kind: 'stage', id: card.id })} actions={<LayerActions kind="stages" id={card.id} name={card.name} layers={props.map.stages} send={props.send} />} />)}</ul>
      <div className="mt-3"><NewLabel testId="etapa" placeholder="Nueva etapa" onCreate={(name) => createdOrRefusal(props.send(workStageRequest(name), sendWorkStage))} /></div>
      {loose.length ? (
        <div data-testid="etapas-sin-etapa" className="mt-4 rounded-xl border border-dashed border-outline/30 p-3">
          <p className={KICKER}>Sin etapa · {loose.length} {loose.length === 1 ? 'calle' : 'calles'}</p>
          <p className="mt-1 text-[13px] text-on-surface-variant">{loose.map((street) => street.name).join(' · ')}</p>
        </div>
      ) : null}
    </>
  );
}

function WorkRowView(props: { row: WorkRow; on: boolean; onBrush: () => void; actions: ReactNode }) {
  const { row } = props;
  return (
    <li data-testid={`trabajo-fila-${row.id}`} className={`flex flex-wrap items-center gap-x-3 gap-y-0 rounded-xl border-[1.5px] bg-surface px-3 py-2.5 ${props.on ? 'border-primary' : 'border-outline/15'}`}>
      <span className="w-5 shrink-0 text-center font-mono text-[12px] font-bold text-on-surface-variant">{row.order}</span>
      <span aria-hidden className="h-3 w-8 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
      {/* The name takes the free width; the actions wrap under it before the name is cut (José 28/11: it was cut after a few letters). */}
      <div className="min-w-0 flex-1 basis-40"><p data-testid={`trabajo-nombre-${row.id}`} className="line-clamp-2 break-words text-[14px] font-semibold text-on-surface">{row.name}</p><p className="font-mono text-[12px] text-on-surface-variant">{row.line}</p></div>
      <div className="ml-auto flex shrink-0 items-center gap-2">{props.actions}
      <button type="button" data-testid={`trabajo-brocha-${row.id}`} aria-pressed={props.on} onClick={props.onBrush} className={brushClass(props.on)}><Paintbrush size={14} />{props.on ? 'Pintando' : 'Pintar'}</button></div>
    </li>
  );
}

function Works(props: Omit<Props, 'kind' | 'onClose'>) {
  return (
    <>
      <ul className="mt-4 space-y-2">{workRowsOf(props.map).map((row) => <WorkRowView key={row.id} row={row} on={same(props.brush, 'work', row.id)} onBrush={() => props.onBrush(same(props.brush, 'work', row.id) ? null : { kind: 'work', id: row.id })} actions={row.editable ? <LayerActions kind="works" id={row.id} name={row.name} layers={props.map.works} send={props.send} /> : null} />)}</ul>
      <div className="mt-3"><NewLayerButton testId="trabajo-nueva" label="Agregar trabajo" onClick={props.onNewLayer} /></div>
      <p className="mt-4 text-[12px] text-on-surface-variant">Una calle sin un trabajo no cuenta como pendiente.</p>
    </>
  );
}

/** «Etapas» (o-04) and «Trabajos» (o-05): what each covers, and the brush to paint them on streets. */
export function WorkLayers(props: Props) {
  const stages = props.kind === 'stages';
  const stageEnds = useStageEnds();
  // José 23/12: the GPS start and end of a stage live here, in the map's «Etapas», not in a tab of their own.
  const [onSite, setOnSite] = useState(false);
  const body = stages && onSite && stageEnds
    ? <><button type="button" data-testid="etapas-gps-volver" onClick={() => setOnSite(false)} className="mt-3 flex h-10 items-center gap-1 text-[14px] font-semibold text-primary"><ChevronLeft size={18} />{STAGE_TEXTS.backToMap}</button><div className="mt-2">{stageEnds}</div></>
    : <>{stages && stageEnds ? <button type="button" data-testid="etapas-gps-abrir" onClick={() => setOnSite(true)} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[15px] font-bold text-on-primary"><Crosshair size={18} />{STAGE_TEXTS.openFromMap}</button> : null}{stages ? <Stages {...props} /> : <Works {...props} />}</>;
  return (
    <div data-testid={stages ? 'mapa-etapas' : 'mapa-trabajos'} className="min-h-0 flex-1 overflow-y-auto bg-background p-4 md:p-5">
      <div className="flex items-start justify-between gap-2 border-b border-outline/15 pb-4">
        <div>
          <p className={`${KICKER} text-primary`}>{stages ? 'Partir la obra' : 'Qué se hace en cada calle'}</p>
          <p className="mt-1 text-xl font-extrabold text-on-surface">{stages ? 'Etapas' : 'Trabajos'}</p>
        </div>
        <button type="button" aria-label="Cerrar" onClick={props.onClose} className="flex h-9 w-9 items-center justify-center rounded-xl border border-outline/20 text-on-surface"><X size={16} /></button>
      </div>
      {body}
    </div>
  );
}

/**
 * The brush over the map (José 28/11): a tap paints the street at once and its save waits in line;
 * «Deshacer» walks back the last tap. «Listo» closes at once and the queue finishes behind it.
 */
export function useBrush(map: WorkMap, send: MapEditSend | undefined) {
  const [brush, setBrushState] = useState<Brush | null>(null);
  const [snapshot, setSnapshot] = useState(BRUSH_QUEUE_IDLE);
  const queue = useRef<BrushQueue | null>(null);
  const door = useRef(send);
  door.current = send;
  useEffect(() => {
    queue.current?.mapChanged(map);
    return undefined;
  }, [map]);
  const setBrush = (next: Brush | null) => {
    const opened: BrushQueue | null = next ? startBrushQueue({ brush: next, map, send: () => door.current, newEntryId: () => crypto.randomUUID(), onChange: (changed) => { if (queue.current === opened) setSnapshot(changed); } }) : null;
    queue.current = opened;
    setSnapshot(BRUSH_QUEUE_IDLE);
    setBrushState(next);
  };
  const lines = useMemo(() => (brush && queue.current ? brushLinesOf(queue.current.mapOf(map), brush) : NO_LINES), [brush, map, snapshot]);
  const tap = (place: WorkMapPoint) => queue.current?.tap(place);
  const undo = () => queue.current?.undo();
  return { brush, setBrush, tap, undo, lines, ...snapshot };
}
