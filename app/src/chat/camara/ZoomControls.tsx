import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { activeZoomChip, clampZoom, sliderToZoom, zoomChipsFor, zoomFromPinch, zoomLabel, zoomToSlider, type ZoomRange } from '@lilachat/shared';
import { ROW } from './cameraLayout';
import { DARK_TEXT, FONT_GROWTH, GLASS } from './glass';
import { FALLBACK_RANGE, nativeZoomOf, zoomRangeOf } from './zoom';

/** The slider hides this long after the last touch, as Samsung's. */
const SLIDER_HIDE_MS = 2000;
/** A long press on a chip opens the slider. */
const LONG_PRESS_MS = 350;
/** The slider's track: long enough to aim at 30x. */
const TRACK_MAX = 240;
const KNOB = 28;
const READOUT = 44;
/** The readout, the gaps and the sides of the slider's pill, beside its track. */
const SLIDER_SIDES = READOUT + 64;

/** Shown while it is being used, gone SLIDER_HIDE_MS after the last touch. */
function useSliderVisibility() {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const show = () => {
    setVisible(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setVisible(false), SLIDER_HIDE_MS);
  };
  return { visible, show };
}

/** The zoom of a camera as a ratio within its lens's range, the pinch that moves it, and the slider (José 25/11). */
export function useCameraZoom() {
  const [zoom, setZoomState] = useState(1);
  const [range, setRange] = useState<ZoomRange>(FALLBACK_RANGE);
  const slider = useSliderVisibility();
  const start = useRef(1);
  const setZoom = (ratio: number) => setZoomState(clampZoom(ratio, range));
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart(() => {
      start.current = zoom;
      slider.show();
    })
    .onUpdate((event) => {
      setZoomState(zoomFromPinch(start.current, event.scale, range));
      slider.show();
    });
  // The patched expo-camera says the lens's range when it opens (again after flipping to the selfie lens).
  const onReady = (event?: { minZoom?: unknown; maxZoom?: unknown }) => {
    const said = zoomRangeOf(event);
    if (!said) return;
    setRange(said);
    setZoomState((before) => clampZoom(before, said));
  };
  return { zoom, setZoom, range, pinch, onReady, slider, native: nativeZoomOf(zoom) };
}
export type CameraZoom = ReturnType<typeof useCameraZoom>;

/** One row over the shutter: the pills this lens reaches, or the slider while it is in use (prototype `.zm`). */
export function ZoomRow(props: { zoom: CameraZoom; chipWidth: number; width: number }) {
  const { zoom } = props;
  const chips = zoomChipsFor(zoom.range);
  if (!chips.length) return null;
  if (zoom.slider.visible) return <ZoomSlider zoom={zoom} trackWidth={Math.min(TRACK_MAX, props.width - SLIDER_SIDES)} />;
  const active = activeZoomChip(chips, zoom.zoom);
  return (
    <View testID="zoom-camara" className={`flex-row items-center self-center rounded-full px-[3px] ${GLASS}`} style={{ height: ROW.zoom }}>
      {chips.map((chip) => {
        // Between two chips, the 1x chip says the real ratio (as the phone's camera).
        const between = !active && chip.ratio === 1;
        const on = chip === active || between;
        const label = between ? zoomLabel(zoom.zoom) : on ? chip.label : chip.label.replace('x', '');
        return (
          <Pressable key={chip.label} testID={`zoom-${chip.label}`} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Zoom ${chip.label}. Mantén presionado para ajustar.`} onPress={() => zoom.setZoom(chip.ratio)} onLongPress={zoom.slider.show} delayLongPress={LONG_PRESS_MS} className={`h-10 items-center justify-center rounded-full ${on ? 'bg-white' : ''}`} style={{ minWidth: props.chipWidth }}>
            <Text maxFontSizeMultiplier={FONT_GROWTH} className="text-[14px] font-bold" style={{ color: on ? DARK_TEXT : 'white', fontVariant: ['tabular-nums'] }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The closest zoom at the right: dragging anywhere on the track moves the zoom live. */
function ZoomSlider(props: { zoom: CameraZoom; trackWidth: number }) {
  const { zoom, trackWidth } = props;
  const moveTo = (x: number) => {
    zoom.setZoom(sliderToZoom(x / trackWidth, zoom.range));
    zoom.slider.show();
  };
  const drag = Gesture.Pan().runOnJS(true).minDistance(0).onBegin((event) => moveTo(event.x)).onUpdate((event) => moveTo(event.x));
  return (
    <View testID="zoom-slider" className={`flex-row items-center gap-2 self-center rounded-full px-3 ${GLASS}`} style={{ height: ROW.zoom }}>
      <Text testID="zoom-lectura" maxFontSizeMultiplier={1} className="text-center text-[14px] font-bold" style={{ color: 'white', width: READOUT, fontVariant: ['tabular-nums'] }}>{zoomLabel(zoom.zoom)}</Text>
      <GestureDetector gesture={drag}>
        <View accessibilityRole="adjustable" accessibilityLabel={`Zoom ${zoomLabel(zoom.zoom)}`} className="h-full justify-center" style={{ width: trackWidth }}>
          <View pointerEvents="none" className="h-[3px] rounded-full bg-white/50" />
          <View pointerEvents="none" className="absolute rounded-full bg-white" style={{ left: zoomToSlider(zoom.zoom, zoom.range) * (trackWidth - KNOB), width: KNOB, height: KNOB }} />
        </View>
      </GestureDetector>
    </View>
  );
}
