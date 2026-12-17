import { describe, expect, it } from 'vitest';
import { LIGHTER_VIDEO, canCallOff, createPaceJudge, isLightVideo, joinedShare, lighterVideoTarget, mayShrinkVideo, worthSending } from './lighterVideo.js';

const MB = 1024 * 1024;
/** A phone's gallery clip: 1080p at 17 Mbps. */
const clip = { width: 1080, height: 1920, seconds: 30, bytes: 64 * MB };

describe('which videos are made lighter before going up (José 17/12)', () => {
  it('a gallery video of some weight', () => {
    expect(mayShrinkVideo({ mimeType: 'video/mp4', sizeBytes: 64 * MB })).toBe(true);
    expect(mayShrinkVideo({ mimeType: 'video/quicktime', sizeBytes: 64 * MB })).toBe(true);
  });

  it('never a light one, a photo, «HD» or a shot with its stamp', () => {
    expect(mayShrinkVideo({ mimeType: 'video/mp4', sizeBytes: 3 * MB })).toBe(false);
    expect(mayShrinkVideo({ mimeType: 'image/jpeg', sizeBytes: 64 * MB })).toBe(false);
    expect(mayShrinkVideo({ mimeType: 'video/mp4', sizeBytes: 64 * MB, hd: true })).toBe(false);
    expect(mayShrinkVideo({ mimeType: 'video/mp4', sizeBytes: 64 * MB, stamped: true })).toBe(false);
  });
});

describe('what it is made into', () => {
  it('the long side of 1280 the server uses, upright or lying, always even', () => {
    expect(lighterVideoTarget(clip)).toEqual({ width: 720, height: 1280, videoBitrate: LIGHTER_VIDEO.videoBitrate });
    expect(lighterVideoTarget({ ...clip, width: 3840, height: 2160 })).toMatchObject({ width: 1280, height: 720 });
    const odd = lighterVideoTarget({ ...clip, width: 1079, height: 1917 })!;
    expect([odd.width % 2, odd.height % 2]).toEqual([0, 0]);
  });

  it('a small one keeps its size, and never grows', () => {
    expect(lighterVideoTarget({ ...clip, width: 640, height: 480, bytes: 30 * MB })).toMatchObject({ width: 640, height: 480 });
  });

  it('nothing when it would save less than 30 %, or when its shape or length is not known', () => {
    expect(lighterVideoTarget({ ...clip, bytes: 10 * MB })).toBeNull();
    expect(lighterVideoTarget({ ...clip, seconds: 0 })).toBeNull();
    expect(lighterVideoTarget({ ...clip, seconds: Number.NaN })).toBeNull();
    expect(lighterVideoTarget({ ...clip, width: 0 })).toBeNull();
  });

  it('nothing when the copy would not fit in the memory of the phone', () => {
    const hour = { ...clip, seconds: 3600, bytes: 900 * MB };
    expect(lighterVideoTarget(hour, { maxBytes: LIGHTER_VIDEO.maxBytesInMemory })).toBeNull();
    expect(lighterVideoTarget({ ...hour, bytes: 4000 * MB })).not.toBeNull();
  });

  it('the copy made is judged by its real weight', () => {
    expect(worthSending(10 * MB, 7 * MB)).toBe(true);
    expect(worthSending(10 * MB, 8 * MB)).toBe(false);
    expect(worthSending(10 * MB, 0)).toBe(false);
  });
});

describe('a phone that cannot keep up sends the original', () => {
  const judgeAt = (seconds: number) => {
    let now = 0;
    const judge = createPaceJudge(seconds, () => now);
    return { after: (ms: number, share: number) => ((now += ms), judge(share)) };
  };

  it('waits before judging, then compares with 1.5 times the length', () => {
    const { after } = judgeAt(30);
    expect(after(1_000, 0.001)).toBe(false);
    expect(after(1_000, 0.01)).toBe(false);
    expect(after(1_000, 0.02)).toBe(false);
    // 5 s for 5 %: it would take 100 s for 30 s of video.
    expect(after(2_000, 0.05)).toBe(true);
  });

  /** 17/12, emulator: ~2 s opening the encoder counted as if the whole video went at that pace. */
  it('what it takes to open the encoder does not count as its pace', () => {
    const { after } = judgeAt(20);
    expect(after(2_000, 0)).toBe(false);
    expect(after(1_500, 0.01)).toBe(false);
    // From there 5 % each half second: 10 s more for 20 s of video.
    expect(Array.from({ length: 19 }, (_, step) => after(500, 0.01 + (step + 1) * 0.05)).some(Boolean)).toBe(false);
  });

  it('one that keeps up goes on to the end', () => {
    const { after } = judgeAt(30);
    expect(Array.from({ length: 10 }, (_, step) => after(2_000, (step + 1) / 10)).some(Boolean)).toBe(false);
  });

  it('one that stops moving is let go', () => {
    const { after } = judgeAt(4);
    expect(Array.from({ length: 10 }, () => after(1_000, 0.5)).some(Boolean)).toBe(true);
  });

  it('the time the app was put away does not count', () => {
    const { after } = judgeAt(30);
    after(2_000, 0.1);
    expect(after(120_000, 0.11)).toBe(false);
    expect(after(2_000, 0.3)).toBe(false);
  });
});

describe('one ring for making it lighter and for sending it', () => {
  it('goes on from where the first part stopped, never back', () => {
    expect(joinedShare(0.4, 0)).toBeCloseTo(0.4);
    expect(joinedShare(0.4, 0.5)).toBeCloseTo(0.7);
    expect(joinedShare(0.4, 1)).toBe(1);
    expect(joinedShare(undefined, 0.5)).toBe(0.5);
  });
});

describe('calling it off', () => {
  it('only while something is left to send', () => {
    expect([undefined, 0, 0.4, 0.99].every(canCallOff)).toBe(true);
    expect(canCallOff(1)).toBe(false);
  });
});

describe('what the server does not need to make again', () => {
  const light = { codec: 'h264', width: 720, height: 1280, kbps: 2_150 };
  it('one that already comes at the size and weight of its own copy', () => {
    expect(isLightVideo(light)).toBe(true);
  });
  it('anything bigger, heavier, of another codec or not read', () => {
    expect(isLightVideo({ ...light, height: 1920 })).toBe(false);
    expect(isLightVideo({ ...light, kbps: 6_000 })).toBe(false);
    expect(isLightVideo({ ...light, codec: 'hevc' })).toBe(false);
    expect(isLightVideo(null)).toBe(false);
  });
});
