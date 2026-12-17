import { pushLevel, voiceLevelOf } from '@lilachat/shared';

/**
 * How loud the voice is right now, for the light, the wave and the halo: read ten times a second by whoever records
 * and drawn on each frame outside React, so recording redraws neither the bar nor the conversation.
 */
let on = false;
let level = 0;
let bars: readonly number[] = [];
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export const liveVoice = () => ({ on, level, bars });
export const watchLiveVoice = (listener: () => void): (() => void) => (listeners.add(listener), () => void listeners.delete(listener));
export const voiceIsOn = (): boolean => on;

export function feedVoice(db: number): void {
  if (!on) return;
  level = voiceLevelOf(db);
  bars = pushLevel(bars, level);
  tell();
}
/** The chat's light only: a sticker's recorder uses the same microphone and has none. */
export function turnVoiceLight(next: boolean): void {
  [on, level, bars] = [next, 0, []];
  tell();
}
