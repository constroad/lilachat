import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { cancelAnimation, Easing, interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { takenLabel, type BurstShot } from '@lilachat/shared';
import type { Size } from './cameraLayout';
import { DARK_TEXT } from './glass';

const SLOT = 76;
const PICTURE = 64;
const RING = { radius: 35, width: 4 } as const;
const AROUND = 2 * Math.PI * RING.radius;
const ARC = AROUND * 0.3;
const TURN_MS = 1100;
/** Prototype `.fly`: from the middle of the screen, big and square, to the thumbnail, small and round. */
const FLY_MS = 460;
const FLY_SCALE = 4.6;
const FLY_EASE = Easing.bezier(0.4, 0, 0.2, 1);
const GONE_FROM = 0.85;

/** The last shot in a perfect circle, with a ring while something goes up and how many there are; it opens them all. */
export function TakenThumb({ shots, screen, onPress }: { shots: readonly BurstShot[]; screen: Size; onPress: () => void }) {
  const last = shots[shots.length - 1]!;
  const failed = shots.some((shot) => shot.state === 'failed');
  return (
    <Pressable testID="miniatura-camara" accessibilityRole="button" accessibilityLabel={takenLabel(shots)} onPress={onPress} style={{ width: SLOT, height: SLOT }}>
      <Image source={{ uri: last.uri }} style={styles.picture} contentFit="cover" />
      <SendingRing going={shots.some((shot) => shot.state === 'sending')} />
      <View className={`absolute items-center justify-center rounded-full px-2 ${failed ? 'bg-error' : 'bg-white'}`} style={styles.badge}>
        <Text maxFontSizeMultiplier={1} className="text-[16px] font-bold" style={{ color: failed ? 'white' : DARK_TEXT, fontVariant: ['tabular-nums'] }}>{shots.length}</Text>
      </View>
      <FlyingShot shots={shots} screen={screen} />
    </Pressable>
  );
}

function SendingRing({ going }: { going: boolean }) {
  const turn = useSharedValue(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!going || reduced) return undefined;
    turn.value = withRepeat(withTiming(1, { duration: TURN_MS, easing: Easing.linear }), -1);
    return () => {
      cancelAnimation(turn);
      turn.value = 0;
    };
  }, [going, reduced, turn]);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  const ring = { cx: SLOT / 2, cy: SLOT / 2, r: RING.radius, strokeWidth: RING.width, stroke: 'white', fill: 'none' } as const;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, turning]}>
      <Svg width={SLOT} height={SLOT}>
        <Circle {...ring} strokeOpacity={going ? 0.3 : 1} />
        {going ? <Circle {...ring} strokeLinecap="round" strokeDasharray={`${ARC} ${AROUND}`} /> : null}
      </Svg>
    </Animated.View>
  );
}

/** A new shot leaves the middle of the screen for its circle; with reduced motion it is simply there. */
function FlyingShot({ shots, screen }: { shots: readonly BurstShot[]; screen: Size }) {
  const reduced = useReducedMotion();
  const seen = useRef(0);
  const slot = useRef<View>(null);
  const [flying, setFlying] = useState<string | null>(null);
  const progress = useSharedValue(1);
  const fromX = useSharedValue(0);
  const fromY = useSharedValue(0);
  const last = shots[shots.length - 1];
  const taken = shots.length;
  useEffect(() => {
    const isNew = taken > seen.current;
    seen.current = taken;
    if (!isNew || reduced || !last) return;
    slot.current?.measure((_x, _y, width, height, pageX, pageY) => {
      fromX.value = screen.width / 2 - (pageX + width / 2);
      fromY.value = screen.height / 2 - (pageY + height / 2);
      progress.value = 0;
      setFlying(last.uri);
      progress.value = withTiming(1, { duration: FLY_MS, easing: FLY_EASE }, (finished) => {
        if (finished) runOnJS(setFlying)(null);
      });
    });
    // Only a shot more is a new flight: how the others went up is not.
  }, [taken]);
  const style = useAnimatedStyle(() => {
    const left = 1 - progress.value;
    return {
      opacity: interpolate(progress.value, [0, GONE_FROM, 1], [1, 1, 0]),
      borderRadius: interpolate(progress.value, [0, 1], [PICTURE * 0.12, PICTURE / 2]),
      transform: [{ translateX: fromX.value * left }, { translateY: fromY.value * left }, { scale: 1 + (FLY_SCALE - 1) * left }],
    };
  });
  return (
    <View ref={slot} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {flying ? <Animated.View style={[styles.flying, style]}><Image source={{ uri: flying }} style={StyleSheet.absoluteFill} contentFit="cover" /></Animated.View> : null}
    </View>
  );
}

const INSET = (SLOT - PICTURE) / 2;
const styles = StyleSheet.create({
  picture: { position: 'absolute', left: INSET, top: INSET, width: PICTURE, height: PICTURE, borderRadius: PICTURE / 2 },
  flying: { position: 'absolute', left: INSET, top: INSET, width: PICTURE, height: PICTURE, overflow: 'hidden' },
  badge: { right: -5, top: -5, minWidth: 30, height: 30 },
});
