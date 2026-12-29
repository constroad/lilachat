import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import { allLayersShown, initialLayers, planDetailOf, planInk, toggledLayer, type PlanModel, type PlanPaper } from '@lilachat/shared';
import { PlanCanvasChips, PlanDetailCard, PlanMeasureCard, PlanToolbar } from './PlanChrome';
import { PlanLayersPanel } from './PlanPanels';
import { PLAN_PAPER_INK, usePlanStage } from './usePlanStage';

/**
 * The drawn plan with its tools (José 29/12, prototype `visor-cad`): mounted once the model is there, so the
 * layers start as the file has them. «Atrás» and Escape close what is open, innermost first (`back`).
 */
export type PlanCanvasHandle = { back: () => boolean };

const WIDE = '(min-width: 900px)';
const FIRST_HINT_AFTER_MS = 1300;
const FIRST_HINT_MS = 3200;
const ZOOM_STEP_IN = 0.7;
const ZOOM_STEP_OUT = 1.4;
const isWide = () => typeof window !== 'undefined' && window.matchMedia?.(WIDE).matches === true;

function hintOf(measuring: boolean, points: number, firstHint: boolean): string {
  if (measuring) return points === 0 ? 'Toca el primer punto' : points === 1 ? 'Toca el segundo punto' : '';
  return firstHint ? 'Toca un elemento para ver su detalle' : '';
}

/** The first hint, once, unless the person already tapped or measures. */
function useFirstHint(busy: boolean): boolean {
  const [shown, setShown] = useState(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  useEffect(() => {
    const start = setTimeout(() => !busyRef.current && setShown(true), FIRST_HINT_AFTER_MS);
    const stop = setTimeout(() => setShown(false), FIRST_HINT_AFTER_MS + FIRST_HINT_MS);
    return () => [start, stop].forEach(clearTimeout);
  }, []);
  return shown && !busy;
}

export function PlanCanvas(props: { model: PlanModel; bottom: number; onPaperToast: (text: string) => void; handle: Ref<PlanCanvasHandle> }) {
  const { model, onPaperToast } = props;
  const canvas = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(() => initialLayers(model));
  const [paper, setPaper] = useState<PlanPaper>('dark');
  const [measuring, setMeasuring] = useState(false);
  const [layersOpen, setLayersOpen] = useState(isWide);
  const { stage, state } = usePlanStage(canvas, model, { paper, shown });
  const firstHint = useFirstHint(measuring || state.selected !== null);
  const hit = state.selected === null ? null : model.hits[state.selected];
  const detail = hit ? planDetailOf(hit, model) : null;
  const swatches = useMemo(() => model.layers.map((layer) => planInk(layer.color, paper, PLAN_PAPER_INK)), [model, paper]);

  const toggleMeasure = useCallback(() => {
    const next = !measuring;
    setMeasuring(next);
    stage.current?.setMeasuring(next);
  }, [measuring, stage]);
  const togglePaper = () => {
    const next: PlanPaper = paper === 'dark' ? 'light' : 'dark';
    setPaper(next);
    onPaperToast(next === 'dark' ? 'Fondo oscuro, como en AutoCAD' : 'Fondo claro, como en papel');
  };
  const back = useCallback((): boolean => {
    if (state.selected !== null) stage.current?.select(null);
    else if (measuring) toggleMeasure();
    else if (layersOpen && !isWide()) setLayersOpen(false);
    else return false;
    return true;
  }, [state.selected, measuring, layersOpen, stage, toggleMeasure]);
  useImperativeHandle(props.handle, () => ({ back }), [back]);
  usePlanKeys(stage, back);

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      <div ref={canvas} data-testid="plano-lienzo" aria-label={`Plano: ${model.layers.length} capas`} className={`plan-canvas plan-paper-${paper} min-w-0 flex-1 ${measuring ? 'plan-measuring' : ''}`}>
        <PlanCanvasChips hint={hintOf(measuring, state.measure.points, firstHint)} zoom={state.zoom} coordinates={state.coordinates} />
        <PlanMeasureCard measure={state.measure.measure} bottom={props.bottom} onClear={() => stage.current?.clearMeasure()} />
        <PlanDetailCard detail={detail} swatch={hit ? swatches[hit.l] ?? '' : ''} bottom={props.bottom} onClose={() => stage.current?.select(null)} />
        <PlanToolbar layersOpen={layersOpen} measuring={measuring} bottom={props.bottom} onFit={() => stage.current?.fit()} onLayers={() => setLayersOpen((open) => !open)} onMeasure={toggleMeasure} onPaper={togglePaper} />
      </div>
      <PlanLayersPanel layers={model.layers} shown={shown} swatches={swatches} open={layersOpen} bottom={props.bottom} onToggle={(index) => setShown((current) => toggledLayer(current, index))} onShowAll={() => setShown((current) => allLayersShown(current))} onClose={() => setLayersOpen(false)} />
    </div>
  );
}

/** Escape goes back one step; 0 fits; + and − zoom (a computer). */
function usePlanKeys(stage: RefObject<{ fit: () => void; zoomBy: (factor: number) => void } | null>, back: () => boolean): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'Escape' && back()) return event.stopPropagation();
      if (event.key === '0') stage.current?.fit();
      if (event.key === '+' || event.key === '-') stage.current?.zoomBy(event.key === '+' ? ZOOM_STEP_IN : ZOOM_STEP_OUT);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [stage, back]);
}
