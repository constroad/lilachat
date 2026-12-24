import { useEffect, type ReactNode } from 'react';
import { Keyboard, Pressable, StyleSheet, View, useWindowDimensions, type DimensionValue } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { Easing, FadeOut, runOnJS, SlideOutDown, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Modal } from './Modal';
import { KnownWidth } from './availableWidth';
import { useMargenes } from './useMargenes';
import { backdropOpacity, clampDrag, shouldDismiss } from './overlay/sheetGesture';
import { SHEET_FRAME } from './overlay/sheetFrame';
import { beginInteraction, endInteractionAfterPaint } from '../diagnostico/frameMonitor';

/**
 * A bottom sheet of the app's own window (plan 1, F1), as Telegram's: a
 * backdrop that fades, a card that slides up, and a finger that drags it down
 * to close. The 32 sheets built as «backdrop Pressable + rounded-t-3xl card»
 * move here one by one; each keeps only its content.
 *
 * `dragArea`: the whole card (default), or only the handle when the content
 * scrolls, so a list inside does not fight the gesture.
 */
const FRAME_WINDOW = 'abrir-hoja';
const BACKDROP_MAX = 0.4;
const BACKDROP_MS = 150;
const SLIDE_MS = 240;
const SNAP_BACK = { damping: 18, stiffness: 200 };
const DRAG_START_PX = 12;
const BOTTOM_ROOM = 16;
/** José 16/12, prototype `.sheet`: the card floats, with this much around it and its four corners round. */
const FLOAT_GAP = 10;
/** On a tablet or a turned phone it stays in the middle, as wide as this. */
const MAX_WIDTH = 560;
/** How wide a sheet is in a window of this width, for a grid that sizes its own cells. */
export const sheetWidthIn = (windowWidth: number): number => Math.min(windowWidth - FLOAT_GAP * 2, MAX_WIDTH);
const CARD_RADIUS = 30;
/** Round corners would bite a last row stuck to the bottom. */
const MIN_BOTTOM_ROOM = 10;

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  testID?: string;
  /** Padding and the like for the card; the shape and surface are fixed. */
  className?: string;
  dragArea?: 'card' | 'handle';
  /** The tallest it gets (a gallery inside); without it, as tall as its content. */
  maxHeight?: DimensionValue;
  /** One height whatever it holds: a search list that must not jump while typing. */
  height?: DimensionValue;
  /** Room under the content, inside the card; 16 by default. */
  bottomRoom?: number;
  /** The back button, when it does not simply close: a typed text is not thrown away. */
  onBack?: () => void;
  /** In the window's layer, not the screen's: the chat's layer reaches under Android's buttons (José 13/11). */
  fullWindow?: boolean;
  /**
   * `dismiss` (default): it closes the keyboard, which would cover it: the card lives in the app's window.
   * `avoid`: a sheet with a text field rises with it. `keep`: a search that opens it and keeps its height.
   */
  keyboard?: 'dismiss' | 'avoid' | 'keep';
  /** `background` for a sheet of cards: the grey the cards sit on. */
  tone?: 'surface' | 'background';
  /** Its own entry (a record's sheet, prototype Planta: .42 s on cubic-bezier(.2, .8, .2, 1)); the default otherwise. */
  slide?: { ms: number; curve: readonly [number, number, number, number] };
  children: ReactNode;
};

/** Closed, a sheet is nothing: no gesture and no animated styles (a chat holds several, and each render paid for them). */
export function Sheet(props: SheetProps) {
  return (
    <Modal visible={props.visible} transparent animationType="none" onRequestClose={props.onBack ?? props.onClose} measured={false} fullWindow={props.fullWindow}>
      {props.visible ? <SheetBody {...props} /> : null}
    </Modal>
  );
}

/** Mounted on every opening: it starts from rest, with no drag left over. */
function SheetBody(props: SheetProps) {
  const { onClose, dragArea = 'card', maxHeight, height: fixedHeight, bottomRoom = BOTTOM_ROOM, keyboard = 'dismiss', tone = 'surface', slide } = props;
  const margins = useMargenes();
  const drag = useSharedValue(0);
  const height = useSharedValue(0);
  const shown = useSharedValue(0);
  // José 13/11: the entry is our own value, not a layout animation. A sheet that re-renders while it
  // slides in (the clip loading the gallery) was left halfway down, its last row under Android's buttons.
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const entry = useSharedValue(1);

  useEffect(() => {
    shown.value = withTiming(1, { duration: BACKDROP_MS });
    const easing = slide ? Easing.bezier(...slide.curve) : Easing.out(Easing.cubic);
    entry.value = withTiming(0, { duration: slide?.ms ?? SLIDE_MS, easing }, (finished) => {
      if (finished) runOnJS(endInteractionAfterPaint)(FRAME_WINDOW);
    });
    beginInteraction(FRAME_WINDOW);
    if (keyboard === 'dismiss') Keyboard.dismiss();
    // The entry runs once, when the sheet mounts: `slide` is fixed for its life.
  }, [shown, entry, keyboard]);

  const pan = Gesture.Pan()
    .activeOffsetY([-DRAG_START_PX, DRAG_START_PX])
    .onUpdate((event) => {
      drag.value = clampDrag(event.translationY);
    })
    .onEnd((event) => {
      if (shouldDismiss({ translateY: drag.value, velocityY: event.velocityY, height: height.value })) runOnJS(onClose)();
      else drag.value = withSpring(0, SNAP_BACK);
    });

  const backdropStyle = useAnimatedStyle(() => ({ opacity: shown.value * backdropOpacity(drag.value, height.value, BACKDROP_MAX) }));
  const cardStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drag.value + entry.value * windowHeight }] }));

  const handle = <View className="h-1.5 w-10 self-center rounded-full bg-outline/30" />;
  const card = (
    <Animated.View
      exiting={SlideOutDown.duration(SLIDE_MS)}
      style={[cardStyle, styles.card, { marginBottom: margins.pie + FLOAT_GAP, paddingBottom: Math.max(bottomRoom, MIN_BOTTOM_ROOM), ...(maxHeight ? { maxHeight } : {}), ...(fixedHeight ? { height: fixedHeight } : {}) }]}
      className={`${tone === 'surface' ? 'bg-surface' : 'bg-sheet'} ${props.className ?? ''}`}
      onLayout={(event) => {
        height.value = event.nativeEvent.layout.height;
      }}
      testID={props.testID}
    >
      {dragArea === 'handle' ? (
        <GestureDetector gesture={pan}>
          <View className="items-center py-3">{handle}</View>
        </GestureDetector>
      ) : (
        <View className="items-center pt-3">{handle}</View>
      )}
      <KnownWidth width={sheetWidthIn(windowWidth)}>{props.children}</KnownWidth>
    </Animated.View>
  );

  const draggable = dragArea === 'card' ? <GestureDetector gesture={pan}>{card}</GestureDetector> : card;
  return (
    <>
      <Animated.View style={[styles.backdrop, backdropStyle]} exiting={FadeOut.duration(BACKDROP_MS)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar" />
      </Animated.View>
      {keyboard === 'avoid' ? (
        <KeyboardAvoidingView behavior="padding" style={[styles.bottom, styles.gap]} pointerEvents="box-none">
          {draggable}
        </KeyboardAvoidingView>
      ) : (
        // José 13/11: on the bottom edge, so content that arrives late grows the sheet UP. José 14/11: in a
        // frame as tall as the window, or a card's `max-h-[70%]` left an empty band under it (`SHEET_FRAME`).
        <View style={[SHEET_FRAME, styles.gap]} pointerEvents="box-none">
          {draggable}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000000' },
  /** On the frame, not the card: a `w-full` card would leave through the sides. */
  gap: { paddingHorizontal: FLOAT_GAP },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  /** Taller than the window, it shrinks (its list scrolls) instead of leaving through the top. */
  card: { flexShrink: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', borderRadius: CARD_RADIUS, overflow: 'hidden' },
});
