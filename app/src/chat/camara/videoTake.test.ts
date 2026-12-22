import { describe, expect, it } from 'vitest';
import { SHORTEST_VIDEO_MS, stopWaitMs, videoFailureOf } from './videoTake';

describe('one recording', () => {
  it('a stop right after the start waits for the shortest video; a later one stops at once', () => {
    expect(stopWaitMs(1000, 1000)).toBe(SHORTEST_VIDEO_MS);
    expect(stopWaitMs(1000, 1300)).toBe(SHORTEST_VIDEO_MS - 300);
    expect(stopWaitMs(1000, 5000)).toBe(0);
    expect(SHORTEST_VIDEO_MS).toBeGreaterThanOrEqual(1500);
  });

  it('says in words what failed instead of «Unknown error» (22/12)', () => {
    expect(videoFailureOf(new Error('Video recording failed: Unknown error'))).toEqual({ message: 'El video salió vacío. Graba al menos dos segundos.', report: true });
    expect(videoFailureOf(new Error('Missing permissions: android.permission.RECORD_AUDIO')).report).toBe(false);
    expect(videoFailureOf(new Error('Video recording failed: encoder error')).message).toBe('No se pudo grabar el video. Inténtalo de nuevo.');
    expect(videoFailureOf(undefined).message).toBe('No se pudo grabar el video. Inténtalo de nuevo.');
  });
});
