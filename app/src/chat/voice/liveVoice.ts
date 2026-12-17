import { useSyncExternalStore } from 'react';
import { makeMutable } from 'react-native-reanimated';
import { LIVE_BARS, pushLevel, voiceLevelOf } from '@lilachat/shared';

/**
 * How loud the voice is right now, for the light, the wave and the halo: read ten times a second by whoever records and
 * drawn on the UI thread, so recording redraws neither the bar nor the conversation. One chat at a time: module state.
 */
export const voiceOn = makeMutable(false);
export const voiceLevel = makeMutable(0);
export const voiceBars = makeMutable<number[]>([]);

let on = false;
/** The light takes a moment to go out: it stays drawn until then. */
const FADE_MS = 1500;
let drawn = false;
let leaving: ReturnType<typeof setTimeout> | undefined;
let kept: number[] = [];
/** Who reads each level on the JS side: the end of a phrase while talking with Lila. */
const levelListeners = new Set<(level: number) => void>();
export const watchVoiceLevel = (listener: (level: number) => void): (() => void) => (levelListeners.add(listener), () => void levelListeners.delete(listener));
const listeners = new Set<() => void>();
const setDrawn = (next: boolean) => {
  if (drawn === next) return;
  drawn = next;
  listeners.forEach((listener) => listener());
};

export function feedVoice(db: number): void {
  if (!on) return;
  const level = voiceLevelOf(db);
  kept = pushLevel(kept, level);
  voiceLevel.value = level;
  levelListeners.forEach((listener) => listener(level));
  // Full from the start: each bar keeps its place, and the empty ones are not drawn.
  voiceBars.value = [...Array.from({ length: LIVE_BARS - kept.length }, () => -1), ...kept];
}

/** The chat's light only: a sticker's recorder uses the same microphone and has none. */
export function turnVoiceLight(next: boolean): void {
  on = next;
  kept = [];
  voiceOn.value = next;
  voiceLevel.value = 0;
  voiceBars.value = [];
  clearTimeout(leaving);
  if (next) setDrawn(true);
  else leaving = setTimeout(() => setDrawn(false), FADE_MS);
}

const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));
export const useVoiceLightDrawn = (): boolean => useSyncExternalStore(subscribe, () => drawn);
