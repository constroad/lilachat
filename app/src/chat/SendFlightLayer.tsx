import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { MOTION_CURVES, MOTION_MS, flightAt, flightEnd, flightStart, formatClock, textFlies } from '@lilachat/shared';
import { radiosDeBurbuja } from './burbuja';
import { contentAtEnd } from './emojiPanel';
import { glideBy, sendFlight, type Flight } from './sendFlight';
import { sendGlide } from './sendGlide';
import { TextoConHora } from './TextoConHora';

/** The list's side and bottom padding (`ListaDeMensajes`, `contentContainerStyle`). */
const LIST_GUTTER = 12;
const LIST_BOTTOM_GAP = 8;
/** `py-3` of the composer's field, and the padding of a bubble's text (`TextoConHora`: px-3, pt-2). */
const FIELD_PAD_TOP = 12;
const BUBBLE_PAD = { x: 12, top: 8 } as const;
/** The same width a bubble may take in its row (`BubbleColumn`). */
const BUBBLE_MAX_WIDTH = '80%';
/** The row shows first, the flying bubble leaves right after: never a frame without either. */
const SWAP_MS = 50;

const standard = Easing.bezier(...MOTION_CURVES.standard);

/** The open chat's layer, and the bar's height now: the composer measures its field against it. */
const frame: { view: View | null; height: number } = { view: null, height: 0 };

/** On the tap, before the field empties: the text becomes a bubble right where it is. */
export function launchText(field: TextInput | null, input: { text: string; quoting: boolean; reducedMotion: boolean }): void {
  const layer = frame.view;
  if (!field || !layer || !textFlies({ ...input, withPhotos: false })) return;
  // The bar lifts both alike, so their difference holds with the keyboard up (`measureLayout` only takes an ancestor).
  layer.measureInWindow((layerX, layerY) => {
    field.measureInWindow((x, y, width, height) => {
      // At the end, the list glides with the bubble; reading above, it is taken down as before (`alEnviar`).
      sendFlight.begin({ text: input.text.trim(), field: { x: x - layerX, y: y - layerY, width, height }, barHeight: frame.height, glides: contentAtEnd.value }, Date.now());
    });
  });
}

/**
 * Where the sent text flies (CHAT-MOTION e): a layer over the writing bar, in
 * the bar's own frame, so the keyboard and the emoji panel lift it whole.
 */
export function SendFlightLayer(props: { me: string }) {
  const flight = useSyncExternalStore(sendFlight.subscribe, sendFlight.current);
  const barHeight = useSharedValue(0);
  const [width, setWidth] = useState(0);
  const ref = useRef<View>(null);
  useEffect(() => {
    const view = ref.current;
    frame.view = view;
    return () => {
      if (frame.view === view) frame.view = null;
      // The chat closed mid-flight: the next one must not draw it.
      const flying = sendFlight.current();
      if (flying) sendFlight.end(flying.id);
    };
  }, []);
  return (
    <View
      ref={ref}
      collapsable={false}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.layer}
      onLayout={({ nativeEvent: { layout } }) => {
        frame.height = layout.height;
        barHeight.value = layout.height;
        setWidth(layout.width);
      }}
    >
      {flight && width > 0 ? <FlyingBubble key={flight.id} flight={flight} me={props.me} width={width} barHeight={barHeight} /> : null}
    </View>
  );
}

function FlyingBubble({ flight, me, width, barHeight }: { flight: Flight; me: string; width: number; barHeight: SharedValue<number> }) {
  const ref = useRef<View>(null);
  const [at] = useState(() => new Date(flight.at).toISOString());
  const size = useSharedValue({ width: 0, height: 0 });
  const shift = useSharedValue(0);
  const climb = useSharedValue(0);
  // It leaves on its first frame (José 22/12): the climb and the list's glide run on the UI thread from
  // here, the commit that draws the bubble (and its row), not after the JS thread is done with the send.
  useLayoutEffect(() => {
    ref.current?.measure((_x, _y, bubbleWidth, bubbleHeight) => {
      size.value = { width: bubbleWidth, height: bubbleHeight };
      shift.value = withTiming(1, { duration: MOTION_MS.sendShift, easing: standard });
      climb.value = withTiming(1, { duration: MOTION_MS.sendFlight, easing: standard });
      if (flight.glides) glideList(glideBy(bubbleHeight, sendFlight.tailIsMine));
    });
  }, [size, shift, climb, flight.glides]);
  useSwapWithRow(flight.id);
  const start = flightStart({ field: flight.field, fieldPadTop: FIELD_PAD_TOP, bubblePadX: BUBBLE_PAD.x, bubblePadTop: BUBBLE_PAD.top });
  const style = useAnimatedStyle(() => {
    const end = flightEnd({ frameWidth: width, bubbleWidth: size.value.width, bubbleHeight: size.value.height, gap: LIST_BOTTOM_GAP });
    const place = flightAt(start, end, { shift: shift.value, climb: climb.value }, barHeight.value - flight.barHeight);
    return { opacity: size.value.width > 0 ? 1 : 0, transform: [{ translateX: place.left }, { translateY: place.top }] };
  });
  const corners = radiosDeBurbuja({ mia: true, conAnterior: false, conSiguiente: false });
  return (
    <Animated.View ref={ref} testID="vuelo-del-envio" className="overflow-hidden bg-burbuja-propia" style={[styles.bubble, { borderTopLeftRadius: corners.arribaIzq, borderTopRightRadius: corners.arribaDer, borderBottomLeftRadius: corners.abajoIzq, borderBottomRightRadius: corners.abajoDer }, style]}>
      <TextoConHora texto={flight.text} yo={me} id="vuelo" meta={{ hora: formatClock(at), mia: true, entrega: 'pending', id: 'vuelo' }} />
    </Animated.View>
  );
}

/** Where the glide in course is going: a second text sent while it runs goes on from there. */
const glide = { target: 0, endsAt: 0 };

/** The conversation goes up by the new row with the bubble's own time and curve; it rests at 0. */
function glideList(by: number): void {
  const now = Date.now();
  glide.target = now < glide.endsAt ? glide.target + by : by;
  glide.endsAt = now + MOTION_MS.sendFlight;
  const glideTarget = glide.target;
  sendGlide.value = withTiming(glideTarget, { duration: MOTION_MS.sendFlight, easing: standard }, (finished) => {
    if (finished) sendGlide.value = 0;
  });
}

/** Ends the flight when its row is in place: again each time the store says something changed. */
function useSwapWithRow(id: number): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const plan = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        sendFlight.land(id);
        timer = setTimeout(() => sendFlight.end(id), SWAP_MS);
      }, sendFlight.endsIn(Date.now()));
    };
    plan();
    const leave = sendFlight.subscribe(() => {
      if (!sendFlight.landed()) plan();
    });
    return () => {
      leave();
      clearTimeout(timer);
    };
  }, [id]);
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, bottom: 0, left: LIST_GUTTER, right: LIST_GUTTER },
  bubble: { position: 'absolute', top: 0, left: 0, maxWidth: BUBBLE_MAX_WIDTH },
});
