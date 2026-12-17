import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { activeZoomChip, sliderToZoom, zoomChipsFor, zoomFromPinch, zoomLabel, zoomToSlider, type ZoomRange } from '@lilachat/shared';
import { GLASS } from './glass';

/**
 * Zoom of the web camera (José 25/11: like Samsung's camera): the chips this lens reaches, a slider
 * that opens on a long press or a pinch, and the pinch itself. The math is `@lilachat/shared`
 * (`cameraZoom.ts`, shared with the APK); the lens range is the browser's.
 */
type Lens = { range: ZoomRange | null; zoom: number; setZoom: (ratio: number) => void };
type Slider = ReturnType<typeof useZoomSlider>;

const SLIDER_HIDE_MS = 2000;
const LONG_PRESS_MS = 350;
/** The range input's steps: fine enough for 0.1x near 1x on a 100x lens. */
const SLIDER_STEPS = 1000;

/** Shown while it is being used, gone SLIDER_HIDE_MS after the last touch. */
export function useZoomSlider() {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const show = () => {
    setVisible(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setVisible(false), SLIDER_HIDE_MS);
  };
  return { visible, show };
}

const spanOf = (event: TouchEvent) => {
  const [a, b] = [event.touches[0], event.touches[1]];
  return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
};

/** Two fingers on the picture zoom it, and show the slider while they do. */
export function usePinchZoom(lens: Lens, slider: Slider) {
  const start = useRef<{ span: number; zoom: number } | null>(null);
  return {
    onTouchStart: (event: TouchEvent) => {
      if (event.touches.length === 2) start.current = { span: spanOf(event), zoom: lens.zoom };
    },
    onTouchMove: (event: TouchEvent) => {
      const began = start.current;
      const span = spanOf(event);
      if (!began || !lens.range || !span || !began.span) return;
      lens.setZoom(zoomFromPinch(began.zoom, span / began.span, lens.range));
      slider.show();
    },
    onTouchEnd: () => {
      start.current = null;
    },
  };
}

/** Centered over the shutter (José 17/12): the chips in one glass pill, or the slider while it is in use. */
export function ZoomPills(props: { lens: Lens; slider: Slider }) {
  const { range } = props.lens;
  const chips = zoomChipsFor(range);
  if (!range || !chips.length) return null;
  return (
    <div data-testid="zoom-camara" className={`flex max-w-full items-center rounded-full p-[3px] ${GLASS}`}>
      {props.slider.visible ? <ZoomSlider lens={props.lens} range={range} slider={props.slider} /> : <ChipRow lens={props.lens} chips={chips} slider={props.slider} />}
    </div>
  );
}

function ChipRow(props: { lens: Lens; chips: ReturnType<typeof zoomChipsFor>; slider: Slider }) {
  const active = activeZoomChip(props.chips, props.lens.zoom);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const release = () => void (press.current && clearTimeout(press.current));
  useEffect(() => release, []);
  return (
    <div className="rail-scroll flex gap-0.5 overflow-x-auto">
      {props.chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          data-testid={`zoom-${chip.label}`}
          aria-pressed={chip === active}
          title="Mantén presionado para ajustar"
          onClick={() => props.lens.setZoom(chip.ratio)}
          onPointerDown={() => (release(), (press.current = setTimeout(props.slider.show, LONG_PRESS_MS)))}
          onPointerUp={release}
          onPointerLeave={release}
          onContextMenu={(event) => event.preventDefault()}
          className={`grid h-11 min-w-11 shrink-0 select-none place-items-center rounded-full px-1 text-[14px] font-bold tabular-nums ${chip === active ? 'bg-white text-black' : 'text-white'}`}
        >
          {!active && chip.ratio === 1 ? zoomLabel(props.lens.zoom) : chip.label}
        </button>
      ))}
    </div>
  );
}

/** The closest zoom on the right; logarithmic, like the phone's. */
function ZoomSlider(props: { lens: Lens; range: ZoomRange; slider: Slider }) {
  const position = Math.round(zoomToSlider(props.lens.zoom, props.range) * SLIDER_STEPS);
  return (
    <div className="flex h-11 items-center gap-2 pl-1 pr-3 text-[12px] font-semibold tabular-nums">
      <span data-testid="zoom-lectura" className="min-w-11 rounded-full bg-white px-2 py-2 text-center text-[14px] font-bold text-black">{zoomLabel(props.lens.zoom)}</span>
      <input
        type="range"
        data-testid="zoom-slider"
        aria-label="Zoom"
        min={0}
        max={SLIDER_STEPS}
        value={position}
        onChange={(event) => (props.lens.setZoom(sliderToZoom(Number(event.target.value) / SLIDER_STEPS, props.range)), props.slider.show())}
        onPointerDown={props.slider.show}
        className="h-11 w-36 min-w-0 cursor-pointer accent-white"
      />
      <span>{zoomLabel(props.range.max)}</span>
    </div>
  );
}
