import { execFile } from 'node:child_process';
import { rm, stat } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);

/**
 * A light copy of every heavy video, made when it arrives (José 12/12: heavy
 * videos took ages to start playing a few seconds).
 * A phone's gallery clip goes at 17–50 Mbps; WhatsApp sends ~720p at 1–2 Mbps
 * with the index at the start, so it plays while it downloads. This does the
 * same on the server, for what the APK and the web upload.
 */

/** Below this a video is already light (the app's own camera records 720p at 2.5 Mbps). */
export const MIN_BYTES_TO_COMPACT = 4 * 1024 * 1024;
/** 720p for a 16:9 clip: the long side. */
const MAX_LONG_SIDE = 1280;
const VIDEO_BITRATE = '2000k';
const VIDEO_MAXRATE = '2500k';
const VIDEO_BUFSIZE = '5000k';
const SOFTWARE_CRF = '26';
const AUDIO_BITRATE = '96k';
/** The upload waits for this at most; past it the original stays. The mini's hardware encoder does ~10× real time. */
const COMPACT_TIMEOUT_MS = 90_000;
/** The copy must save at least this share, or it is not worth a second file. */
const MIN_SAVING = 0.2;
/** The mini's hardware encoder first; the software one where there is none. */
const ENCODERS = ['h264_videotoolbox', 'libx264'] as const;
type Encoder = (typeof ENCODERS)[number];

export type VideoCompactor = (source: string, target: string) => Promise<boolean>;

export function shouldCompact(kind: string, sizeBytes: number): boolean {
  return kind === 'video' && sizeBytes >= MIN_BYTES_TO_COMPACT;
}

export function keepCompacted(originalBytes: number, compactBytes: number): boolean {
  return compactBytes > 0 && compactBytes <= originalBytes * (1 - MIN_SAVING);
}

/** H.264 + AAC in mp4, long side ≤ 1280, capped bitrate, index first (`faststart`). */
export function compactArgs(source: string, target: string, encoder: Encoder): string[] {
  const evenLongSide = (side: string) => `min(${MAX_LONG_SIDE},trunc(${side}/2)*2)`;
  const scale = `scale='if(gte(iw,ih),${evenLongSide('iw')},-2)':'if(gte(iw,ih),-2,${evenLongSide('ih')})'`;
  const rate = encoder === 'libx264' ? ['-preset', 'veryfast', '-crf', SOFTWARE_CRF] : ['-b:v', VIDEO_BITRATE];
  return [
    '-y', '-loglevel', 'error', '-i', source,
    '-map', '0:v:0', '-map', '0:a:0?',
    '-vf', scale, '-c:v', encoder, ...rate, '-maxrate', VIDEO_MAXRATE, '-bufsize', VIDEO_BUFSIZE, '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', AUDIO_BITRATE,
    '-movflags', '+faststart', target,
  ];
}

/** The same video with its index at the front, nothing encoded again: for one that arrives light (`localMediaUploader.ts`). */
export const ffmpegIndexFirst: VideoCompactor = async (source, target) => {
  try {
    await run(process.env.FFMPEG_BIN || 'ffmpeg', ['-y', '-loglevel', 'error', '-i', source, '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-movflags', '+faststart', target], { timeout: COMPACT_TIMEOUT_MS });
    return true;
  } catch (error) {
    console.warn('[video] its index could not be moved:', error instanceof Error ? error.message.slice(0, 160) : error);
    return false;
  }
};

/** The copy with the machine's ffmpeg (`FFMPEG_BIN` or PATH) within `timeoutMs`; false when no encoder could make it. */
export const ffmpegCompactorWithin = (timeoutMs: number): VideoCompactor => async (source, target) => {
  for (const encoder of ENCODERS) {
    try {
      await run(process.env.FFMPEG_BIN || 'ffmpeg', compactArgs(source, target, encoder), { timeout: timeoutMs });
      if ((await stat(target)).size > 0) return true;
    } catch (error) {
      console.warn(`[video] ${encoder} could not compact:`, error instanceof Error ? error.message.slice(0, 160) : error);
      await rm(target, { force: true });
    }
  }
  return false;
};

/** What an upload waits for. */
export const ffmpegCompactor: VideoCompactor = ffmpegCompactorWithin(COMPACT_TIMEOUT_MS);
