import { useEffect, useRef } from 'react';
import { Image } from 'expo-image';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { Easing, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type EntryExitAnimationFunction } from 'react-native-reanimated';
import { Play, X } from 'lucide-react-native';
import { MOTION_CURVES, THUMB_FROM_SCALE, arrivedKeys, motionDuration, thumbEnterDelay } from '@lilachat/shared';
import { useColores } from '../ui/tema';
import type { FotoElegida } from './envioDeFotos';
import { useHeldWork } from '../updates/heldWork';import { useVideoFrame } from './useVideoFrame';


export type StagedPhotos = {
  items: FotoElegida[];
  remove: (uri: string) => void;
  /** Opens the one preview of the chat (`EnviarFotos`): captions, crop and HD. */
  preview: () => void;
  send: (text: string) => void;
};

const THUMB = 64;
const STRIP_PAD_TOP = 10;
/** Wide towards the corner only: evenly it reached the thumbnail's centre, and a tap to see the photo removed it. */
const REMOVE_SLOP = { top: 8, right: 8, bottom: 2, left: 2 };
/** The strip's open height: the composer grows by this, never in one frame (CHAT-MOTION c). */
const STRIP_OPEN_DP = THUMB + STRIP_PAD_TOP;

const decelerate = Easing.bezier(...MOTION_CURVES.decelerate);
const accelerate = Easing.bezier(...MOTION_CURVES.accelerate);
const standard = Easing.bezier(...MOTION_CURVES.standard);

/** A picked thumbnail grows into the strip (0.6 → 1, fading in), after its place in the pick. */
function thumbEntering(delay: number, duration: number): EntryExitAnimationFunction {
  return () => {
    'worklet';
    const timing = { duration, easing: decelerate };
    return {
      initialValues: { opacity: 0, transform: [{ scale: THUMB_FROM_SCALE }] },
      animations: { opacity: withDelay(delay, withTiming(1, timing)), transform: [{ scale: withDelay(delay, withTiming(1, timing)) }] },
    };
  };
}

/** A removed thumbnail shrinks and fades before the others close the gap. */
function thumbExiting(duration: number): EntryExitAnimationFunction {
  return () => {
    'worklet';
    const timing = { duration, easing: accelerate };
    return {
      initialValues: { opacity: 1, transform: [{ scale: 1 }] },
      animations: { opacity: withTiming(0, timing), transform: [{ scale: withTiming(THUMB_FROM_SCALE, timing) }] },
    };
  };
}

/**
 * José 13/11: the picked photos and videos wait inside the field as thumbnails,
 * like Claude's input. 15/12 (CHAT-MOTION c): they grow in one after another,
 * shrink away when removed, and the strip opens and closes its height smoothly,
 * so the text under it glides instead of jumping. Rendered even when empty (at
 * height 0) so the last removal also closes smoothly.
 */
export function StagedStrip(props: { staged: StagedPhotos }) {
  const colors = useColores();
  const reduced = useReducedMotion();
  useHeldWork(props.staged.items.length > 0);
  const keys = props.staged.items.map((shot) => shot.uri);
  // Which thumbnails arrived in this pick, and their order in it: only they animate in.
  const shown = useRef<string[]>([]);
  const arrived = arrivedKeys(shown.current, keys);
  useEffect(() => {
    shown.current = keys;
  });
  const open = keys.length > 0;
  const height = useSharedValue(0);
  useEffect(() => {
    height.value = withTiming(open ? STRIP_OPEN_DP : 0, { duration: motionDuration('resize', reduced), easing: standard });
  }, [open, reduced, height]);
  const stripStyle = useAnimatedStyle(() => ({ height: height.value }));
  const inMs = motionDuration('thumbIn', reduced);
  const outMs = motionDuration('thumbOut', reduced);
  const layout = reduced ? undefined : LinearTransition.duration(motionDuration('resize', reduced)).easing(standard);
  return (
    <Animated.View style={[stripStyle, { overflow: 'hidden' }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="adjuntos-en-espera" contentContainerStyle={{ gap: 8, paddingHorizontal: 10, paddingTop: STRIP_PAD_TOP }} keyboardShouldPersistTaps="handled">
        {props.staged.items.map((shot) => (
          <Animated.View
            key={shot.uri}
            entering={reduced ? undefined : thumbEntering(thumbEnterDelay(arrived.indexOf(shot.uri)), inMs)}
            exiting={reduced ? undefined : thumbExiting(outMs)}
            layout={layout}
          >
            <Pressable testID="adjunto-en-espera" accessibilityLabel="Ver antes de enviar" onPress={props.staged.preview} style={{ width: THUMB, height: THUMB }} className="overflow-hidden rounded-xl bg-surface-variant">
              <StagedPicture uri={shot.uri} mime={shot.mimeType ?? undefined} reduced={reduced} />
              {shot.mimeType?.startsWith('video/') ? (
                <View className="absolute inset-0 items-center justify-center">
                  <Play size={20} color={colors['on-primary']} fill={colors['on-primary']} />
                </View>
              ) : null}
              <Pressable testID="quitar-adjunto" accessibilityLabel="Quitar" hitSlop={REMOVE_SLOP} onPress={() => props.staged.remove(shot.uri)} className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-on-surface/70">
                <X size={14} color={colors.surface} />
              </Pressable>
            </Pressable>
          </Animated.View>
        ))}
      </ScrollView>
    </Animated.View>
  );
}

/** A picked photo, or one frame of a picked video: the video itself in an image is read whole into memory (E2E 17/12). */
function StagedPicture(props: { uri: string; mime?: string; reduced: boolean }) {
  const frame = useVideoFrame(props.uri, props.mime);
  return frame ? <Image source={{ uri: frame }} style={{ width: THUMB, height: THUMB }} contentFit="cover" transition={motionDuration('imageFade', props.reduced)} /> : null;
}
