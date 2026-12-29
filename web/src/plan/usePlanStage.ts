import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlanModel, PlanPaper } from '@lilachat/shared';
import { PlanStage, type MeasureState } from './stage/planStage';

/**
 * The plan's stage inside a React viewer (José 29/12): made once per model on the canvas, and what it reports back
 * (the tapped element, the measure, the zoom chip, the mouse's coordinates) as state.
 */
const ZOOM_CHIP_MS = 900;
/** The paper's ink, as CSS: white lines of the file are drawn with it on the light background. */
export const PLAN_PAPER_INK = 'rgb(var(--plan-light-ink))';
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export type PlanStageState = { selected: number | null; measure: MeasureState; zoom: number | null; coordinates: string };

export function usePlanStage(canvas: RefObject<HTMLDivElement | null>, model: PlanModel | null, settings: { paper: PlanPaper; shown: readonly boolean[] }) {
  const stage = useRef<PlanStage | null>(null);
  const [state, setState] = useState<PlanStageState>({ selected: null, measure: { points: 0, measure: null }, zoom: null, coordinates: '' });
  const zoomTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const host = canvas.current;
    if (!host || !model) return;
    const made = new PlanStage(host, model, {
      select: (selected) => setState((current) => ({ ...current, selected })),
      measure: (measure) => setState((current) => ({ ...current, measure })),
      zoom: (zoom) => {
        setState((current) => (current.zoom === zoom ? current : { ...current, zoom }));
        clearTimeout(zoomTimer.current);
        zoomTimer.current = setTimeout(() => setState((current) => ({ ...current, zoom: null })), ZOOM_CHIP_MS);
      },
      coordinates: (coordinates) => setState((current) => ({ ...current, coordinates })),
    }, { reducedMotion: reducedMotion(), paperInk: PLAN_PAPER_INK });
    stage.current = made;
    made.setPaper(settingsRef.current.paper);
    made.setLayers(settingsRef.current.shown);
    made.open();
    const observer = new ResizeObserver(() => made.resize());
    observer.observe(host);
    return () => {
      observer.disconnect();
      clearTimeout(zoomTimer.current);
      made.destroy();
      stage.current = null;
    };
  }, [canvas, model]);

  useEffect(() => {
    stage.current?.setPaper(settings.paper);
  }, [settings.paper]);
  useEffect(() => {
    stage.current?.setLayers(settings.shown);
  }, [settings.shown]);
  return { stage, state };
}
