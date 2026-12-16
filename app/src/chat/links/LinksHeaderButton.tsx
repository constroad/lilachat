import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { BOOKMARKS_ICON_PATHS, NO_LINKS_HINT, linksHintKey, linksHintOpened, linksHintShown, parseLinksHint, serializeLinksHint, showsLinksHint, type LinksHint } from '@lilachat/shared';
import { createPrefStore, type PrefStore } from '../../ui/prefStore';
import { useColores } from '../../ui/tema';
import { HEADER_ICON_CLASS, HEADER_ICON_RIPPLE } from '../headerIcon';

const ICON_SIZE = 22;
const RING_SIZE = 40;
const RING_MS = 1500;
const RING_TIMES = 2;

/** One per person signed in on this phone. */
const hints = new Map<string, PrefStore<LinksHint>>();
function hintOf(userId: string): PrefStore<LinksHint> {
  const known = hints.get(userId);
  if (known) return known;
  const store = createPrefStore<LinksHint>(linksHintKey(userId), parseLinksHint, NO_LINKS_HINT, serializeLinksHint);
  hints.set(userId, store);
  return store;
}

/** The header's bookmarks (José 16/12, prototype out_o9/v8): the page «Enlaces» of this chat. */
export function LinksHeaderButton({ userId, links, onOpen }: { userId: string; /** Saved links in this chat. */ links: number; onOpen: () => void }) {
  const colors = useColores();
  const { ring, tapped } = useHint(userId, links);
  return (
    <Pressable
      testID="btn-enlaces"
      accessibilityRole="button"
      accessibilityLabel="Enlaces guardados"
      onPress={() => {
        tapped();
        onOpen();
      }}
      android_ripple={HEADER_ICON_RIPPLE(colors.outline)}
      className={HEADER_ICON_CLASS}
    >
      {ring ? <Ring color={colors.primary} /> : null}
      <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none" stroke={colors['on-surface']} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {BOOKMARKS_ICON_PATHS.map((path) => <Path key={path} d={path} />)}
      </Svg>
    </Pressable>
  );
}

/** Decided once per opened chat, when its links are known: each time it shows counts. */
function useHint(userId: string, links: number): { ring: boolean; tapped: () => void } {
  const store = hintOf(userId);
  const reducedMotion = useReducedMotion();
  const [ring, setRing] = useState(false);
  const decided = useRef(false);
  useEffect(() => {
    if (decided.current || links < 1) return;
    decided.current = true;
    void store.ready().then((hint) => {
      if (!showsLinksHint(hint, { links, reducedMotion })) return;
      store.set(linksHintShown(hint));
      setRing(true);
    });
  }, [store, links, reducedMotion]);
  const tapped = useCallback(() => {
    if (!store.get().opened) store.set(linksHintOpened(store.get()));
    setRing(false);
  }, [store]);
  return { ring, tapped };
}

/** Two waves that leave the icon and stop (the prototype's `.hot`). */
function Ring({ color }: { color: string }) {
  const wave = useSharedValue(0);
  useEffect(() => {
    wave.value = withRepeat(withTiming(1, { duration: RING_MS, easing: Easing.out(Easing.ease) }), RING_TIMES);
  }, [wave]);
  const style = useAnimatedStyle(() => ({ opacity: 1 - wave.value, transform: [{ scale: 0.9 + wave.value * 0.45 }] }));
  return <Animated.View testID="aro-enlaces" pointerEvents="none" style={[styles.ring, { borderColor: color }, style]} />;
}

const styles = StyleSheet.create({ ring: { position: 'absolute', width: RING_SIZE, height: RING_SIZE, borderRadius: RING_SIZE / 2, borderWidth: 2 } });
