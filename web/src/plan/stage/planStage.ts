import {
  boxHeight, boxWidth, buildHitGrid, buildSnapGrid, cssTransformBetween, DOUBLE_TAP_ZOOM, fitView, OPENING_ZOOM, panBy, pickHit, pinchView, planCoordinatesLabel,
  planMeasureOf, planPointAt, smallestShownClass, snapPoint, unitsPerPixel, viewBetween, withAspect, zoomAt, zoomLimitsOf, zoomPercent,
  type PlanGrid, type PlanMeasure, type PlanModel, type PlanPaper, type PlanPoint, type PlanView, type ScreenSize,
} from '@lilachat/shared';
import { attachPlanGestures } from './planGestures';
import { measureMarkup, selectionMarkup, type MeasurePoint } from './planOverlays';
import { pathCharsOf, planSvgMarkup, RISE_MAX_PATH_CHARS } from './planSvg';

/**
 * The plan on screen (José 29/12, prototype `visor-cad`), without React: an SVG whose viewBox is the camera. While a
 * finger moves, only a CSS transform moves the drawn plan (the browser shifts a bitmap); the viewBox is set when the
 * gesture ends, or when the plan moved far enough that its edges would show blank. Taps select through the hit grid;
 * in «Medir» they place points snapped to vertices. The React viewer (web) and the APK's WebView page drive it.
 */
export type MeasureState = { points: 0 | 1 | 2; measure: PlanMeasure | null };
export type PlanStageEvents = {
  select: (index: number | null) => void;
  measure: (state: MeasureState) => void;
  zoom: (percent: number) => void;
  coordinates: (label: string) => void;
};
export type PlanStageOptions = { reducedMotion: boolean; paperInk: string };

const TAP_TOLERANCE_PX = 12;
const SNAP_RADIUS_PX = 22;
const ANIMATION_MS = 420;
const OPENING_MS = 900;
const WHEEL_COMMIT_MS = 140;
/** Past this share of the screen the moved bitmap would show its blank edges: the plan is drawn again. */
const REDRAW_SHIFT = 0.35;
const REDRAW_SCALE_OUT = 0.75;
const RISE_CLEAR_MS = 1800;
const RISE_PX = 24;
const SVG_NS = 'http://www.w3.org/2000/svg';

export class PlanStage {
  private readonly svg: SVGSVGElement;
  private readonly hitGrid: PlanGrid;
  private readonly snapGrid: PlanGrid;
  private readonly detach: () => void;
  private readonly textGroups: SVGGElement[];
  private size: ScreenSize = { width: 1, height: 1 };
  private fitted: PlanView = { x: 0, y: 0, w: 1, h: 1 };
  private drawn: PlanView = { x: 0, y: 0, w: 1, h: 1 };
  private view: PlanView = { x: 0, y: 0, w: 1, h: 1 };
  private gestureStart: PlanView | null = null;
  private shown: boolean[];
  private selected: number | null = null;
  private measuring = false;
  private points: MeasurePoint[] = [];
  private frame = 0;
  private wheelTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly host: HTMLElement, private readonly model: PlanModel, private readonly events: PlanStageEvents, private readonly options: PlanStageOptions) {
    this.svg = document.createElementNS(SVG_NS, 'svg');
    this.svg.setAttribute('class', 'plan-svg');
    this.svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
    this.svg.setAttribute('data-testid', 'plano-svg');
    this.svg.innerHTML = planSvgMarkup(model, { paperInk: options.paperInk });
    host.appendChild(this.svg);
    this.textGroups = [...this.svg.querySelectorAll<SVGGElement>('.pt')];
    this.shown = model.layers.map((layer) => layer.on);
    this.hitGrid = buildHitGrid(model.hits, model.bounds);
    this.snapGrid = buildSnapGrid(model.snaps, model.bounds);
    this.detach = attachPlanGestures(host, {
      start: () => this.startGesture(),
      pan: (dx, dy) => this.gestureStart && this.preview(panBy(this.gestureStart, this.size, dx, dy)),
      pinch: (start, mid, distance) => this.gestureStart && this.preview(pinchView({ view: this.gestureStart, ...start }, this.size, mid, distance, zoomLimitsOf(this.fitted))),
      wheel: (at, factor) => this.wheelZoom(at, factor),
      tap: (at) => this.tap(at),
      doubleTap: (at) => !this.measuring && this.animateTo(zoomAt(this.view, this.size, at[0], at[1], DOUBLE_TAP_ZOOM, zoomLimitsOf(this.fitted))),
      hover: (at) => this.events.coordinates(planCoordinatesLabel(planPointAt(this.view, this.size, at[0], at[1]), model)),
      end: () => this.endGesture(),
    });
  }

  /** Fits the plan and plays the opening: the camera eases out to the fitted plan, layers rise in (small plans). */
  open(): void {
    this.measure();
    const rise = !this.options.reducedMotion && pathCharsOf(this.model) <= RISE_MAX_PATH_CHARS;
    this.host.classList.add(rise ? 'plan-rise' : 'plan-fade');
    this.view = this.fitted;
    this.commit();
    if (this.options.reducedMotion) return;
    // The layers rise 24 screen pixels: in the SVG a CSS length is in plan units.
    this.host.style.setProperty('--rise', `${RISE_PX * unitsPerPixel(this.fitted, this.size)}px`);
    const center: PlanPoint = [this.size.width / 2, this.size.height / 2];
    this.preview(zoomAt(this.fitted, this.size, center[0], center[1], OPENING_ZOOM, zoomLimitsOf(this.fitted)));
    requestAnimationFrame(() => this.animateTo(this.fitted, OPENING_MS));
    setTimeout(() => this.host.classList.remove('plan-rise', 'plan-fade'), RISE_CLEAR_MS);
  }

  /** The screen changed size (a rotation, the layers panel): same center and zoom, the new aspect. */
  resize(): void {
    const before = this.size;
    this.measure();
    if (before.width === this.size.width && before.height === this.size.height) return;
    const centerX = this.view.x + this.view.w / 2;
    const centerY = this.view.y + this.view.h / 2;
    const ratio = this.view.w / Math.max(1, before.width);
    const resized = withAspect({ ...this.view, w: ratio * this.size.width }, this.size);
    this.view = { ...resized, x: centerX - resized.w / 2, y: centerY - resized.h / 2 };
    this.commit();
  }

  fit(): void {
    this.animateTo(this.fitted);
  }

  zoomBy(factor: number): void {
    this.animateTo(zoomAt(this.view, this.size, this.size.width / 2, this.size.height / 2, factor, zoomLimitsOf(this.fitted)), ANIMATION_MS / 1.6);
  }

  setLayers(shown: readonly boolean[]): void {
    this.shown = [...shown];
    this.svg.querySelectorAll<SVGGElement>('.plan-layer').forEach((group) => group.classList.toggle('off', !this.shown[Number(group.dataset.layer)]));
    if (this.selected !== null && !this.shown[this.model.hits[this.selected]?.l ?? -1]) this.select(null);
  }

  setPaper(paper: PlanPaper): void {
    this.host.classList.toggle('plan-paper-dark', paper === 'dark');
    this.host.classList.toggle('plan-paper-light', paper === 'light');
  }

  setMeasuring(on: boolean): void {
    this.measuring = on;
    this.host.classList.toggle('plan-measuring', on);
    if (on) this.select(null);
    this.clearMeasure();
  }

  clearMeasure(): void {
    this.points = [];
    this.drawOverlays();
    this.events.measure({ points: 0, measure: null });
  }

  select(index: number | null): void {
    this.selected = index;
    this.drawOverlays();
    this.events.select(index);
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.wheelTimer);
    this.detach();
    this.svg.remove();
  }

  private measure(): void {
    const box = this.host.getBoundingClientRect();
    this.size = { width: Math.max(1, box.width), height: Math.max(1, box.height) };
    this.fitted = fitView(this.model.fit, this.size);
  }

  private startGesture(): void {
    cancelAnimationFrame(this.frame);
    this.gestureStart = this.view;
  }

  private endGesture(): void {
    this.gestureStart = null;
    this.commit();
  }

  /** Shows `view` by moving the drawn bitmap; draws again when the bitmap would show its blank edges. */
  private preview(view: PlanView): void {
    this.view = view;
    const { scale, x, y } = cssTransformBetween(this.drawn, view, this.size);
    const farOff = Math.abs(x) > this.size.width * REDRAW_SHIFT || Math.abs(y) > this.size.height * REDRAW_SHIFT || scale < REDRAW_SCALE_OUT;
    if (farOff && this.gestureStart) return this.commit();
    this.svg.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }

  /** Draws the plan at the current view: the viewBox moves, the transform goes. */
  private commit(): void {
    this.drawn = this.view;
    this.svg.setAttribute('viewBox', `${this.view.x} ${this.view.y} ${this.view.w} ${this.view.h}`);
    this.svg.style.transform = '';
    const smallest = smallestShownClass(1 / unitsPerPixel(this.view, this.size));
    for (const group of this.textGroups) group.style.display = Number(group.dataset.size) < smallest ? 'none' : '';
    this.drawOverlays();
    this.events.zoom(zoomPercent(this.fitted, this.view));
  }

  private animateTo(target: PlanView, ms = ANIMATION_MS): void {
    cancelAnimationFrame(this.frame);
    if (this.options.reducedMotion) {
      this.view = target;
      return this.commit();
    }
    const from = this.view;
    const startedAt = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startedAt) / ms);
      if (t >= 1) {
        this.view = target;
        return this.commit();
      }
      this.preview(viewBetween(from, target, t));
      this.events.zoom(zoomPercent(this.fitted, this.view));
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private wheelZoom(at: PlanPoint, factor: number): void {
    cancelAnimationFrame(this.frame);
    this.preview(zoomAt(this.view, this.size, at[0], at[1], factor, zoomLimitsOf(this.fitted)));
    this.events.zoom(zoomPercent(this.fitted, this.view));
    clearTimeout(this.wheelTimer);
    this.wheelTimer = setTimeout(() => this.commit(), WHEEL_COMMIT_MS);
  }

  private tap(at: PlanPoint): void {
    const point = planPointAt(this.view, this.size, at[0], at[1]);
    const perPixel = unitsPerPixel(this.view, this.size);
    if (this.measuring) return this.placePoint(snapPoint(this.model.snaps, this.snapGrid, point, SNAP_RADIUS_PX * perPixel));
    const fitArea = boxWidth(this.model.fit) * boxHeight(this.model.fit);
    this.select(pickHit(this.model.hits, this.hitGrid, point, TAP_TOLERANCE_PX * perPixel, (layer) => this.shown[layer] === true, fitArea));
  }

  private placePoint(dot: MeasurePoint): void {
    this.points = this.points.length === 2 ? [dot] : [...this.points, dot];
    navigator.vibrate?.(8);
    this.drawOverlays();
    const measure = this.points.length === 2 ? planMeasureOf(this.points[0]!.point, this.points[1]!.point, this.model) : null;
    this.events.measure({ points: this.points.length as 1 | 2, measure });
  }

  private drawOverlays(): void {
    const perPixel = unitsPerPixel(this.drawn, this.size);
    const selection = this.svg.querySelector('.plan-sel');
    const measure = this.svg.querySelector('.plan-measure');
    const hit = this.selected === null ? null : this.model.hits[this.selected];
    if (selection) selection.innerHTML = selectionMarkup(hit?.b ?? null, perPixel);
    const label = this.points.length === 2 ? planMeasureOf(this.points[0]!.point, this.points[1]!.point, this.model).distance : '';
    if (measure) measure.innerHTML = measureMarkup(this.points, label, perPixel);
  }
}
