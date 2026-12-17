/**
 * A video made lighter on the phone before it goes up (José, 17/12/2026), with its
 * own encoder: the same size and weight as the copy the server makes on arrival
 * (`server/src/videoCompact.ts`), which stays for whatever arrives heavy.
 * What the phone cannot do, or would take longer than it saves, goes as it is.
 * PURE: the browser and the app each encode with their own engine.
 */
const MB = 1024 * 1024;
const BITS = 8;

export const LIGHTER_VIDEO = {
  /** Under this it already goes up in a moment (the app's own camera records 720p at 2.5 Mbps). */
  minBytes: 4 * MB,
  /** 720p for a 16:9 clip. */
  maxLongSide: 1280,
  videoBitrate: 2_000_000,
  audioBitrate: 96_000,
  /** Saving less than this does not pay for the time it takes. */
  minSaving: 0.3,
  /** The browser keeps the copy in memory until it is sent. */
  maxBytesInMemory: 200 * MB,
  /** How many times the video's own length it may take, and how long before judging it. */
  patience: 1.5,
  judgeAfterMs: 4_000,
} as const;

export type VideoShape = { width: number; height: number; seconds: number; bytes: number };
export type LighterVideoTarget = { width: number; height: number; videoBitrate: number };

/** A video of some weight; «HD» sends the original, and a stamped shot is made light once, when the server burns its stamp. */
export function mayShrinkVideo(file: { mimeType: string; sizeBytes: number; hd?: boolean; stamped?: boolean }): boolean {
  return file.mimeType.startsWith('video/') && file.sizeBytes >= LIGHTER_VIDEO.minBytes && !file.hd && !file.stamped;
}

export const worthSending = (originalBytes: number, lightBytes: number): boolean => lightBytes > 0 && lightBytes <= originalBytes * (1 - LIGHTER_VIDEO.minSaving);

const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2);
const known = (value: number): boolean => Number.isFinite(value) && value > 0;

/** The size and weight to make it, or null when it is better as it is. */
export function lighterVideoTarget(video: VideoShape, limits: { maxBytes?: number } = {}): LighterVideoTarget | null {
  if (![video.width, video.height, video.seconds].every(known)) return null;
  const expected = ((LIGHTER_VIDEO.videoBitrate + LIGHTER_VIDEO.audioBitrate) * video.seconds) / BITS;
  if (!worthSending(video.bytes, expected) || expected > (limits.maxBytes ?? Infinity)) return null;
  const scale = Math.min(1, LIGHTER_VIDEO.maxLongSide / Math.max(video.width, video.height));
  return { width: even(video.width * scale), height: even(video.height * scale), videoBitrate: LIGHTER_VIDEO.videoBitrate };
}

/** A longer silence than this is the app put away, not a slow phone. */
const LONGEST_STEP_MS = 2_000;

/** Told how far it got, whether the phone is too slow for it to be worth it. Its pace counts from the first frame: opening the encoder takes a moment of its own. */
export function createPaceJudge(seconds: number, now: () => number = Date.now): (share: number) => boolean {
  const limitMs = seconds * LIGHTER_VIDEO.patience * 1_000;
  let last = now();
  let workedMs = 0;
  let first: { share: number; workedMs: number } | null = null;
  return (share) => {
    const at = now();
    workedMs += Math.min(LONGEST_STEP_MS, at - last);
    last = at;
    if (!first && share > 0) first = { share, workedMs };
    if (workedMs <= LIGHTER_VIDEO.judgeAfterMs) return false;
    const pace = first && share > first.share ? (share - first.share) / (workedMs - first.workedMs) : 0;
    return workedMs + (pace ? (1 - Math.min(1, share)) / pace : 0) > limitMs;
  };
}

/** How much of the ring is making it lighter; the rest, sending it. */
export const MAKING_SHARE = 0.4;

/** The ring while it goes up, from where making it lighter left it. */
export const joinedShare = (from: number | undefined, share: number): number => (from ?? 0) + share * (1 - (from ?? 0));

/** Until every byte is up it can be called off; from there the server is already making the message. */
export const canCallOff = (share: number | undefined): boolean => (share ?? 0) < 1;

export type VideoFacts = { codec: string; width: number; height: number; kbps: number };
/** What the encoder may overshoot its target by. */
const LIGHT_KBPS = 2_800;

/** A video that already comes as light as the server's copy: making it again would only lose quality. */
export const isLightVideo = (facts: VideoFacts | null): boolean => Boolean(facts && facts.codec === 'h264' && Math.max(facts.width, facts.height) <= LIGHTER_VIDEO.maxLongSide && facts.kbps > 0 && facts.kbps <= LIGHT_KBPS);
