import { LIGHTER_VIDEO, MAKING_SHARE, createPaceJudge, createSerialRunner, lighterVideoTarget, mayShrinkVideo, worthSending } from '@lilachat/shared';

/** The light copy, ready to go up. Null where it is returned: the video goes as it is. */
export type LighterVideo = { blob: Blob; name: string; mime: string; width: number; height: number; durationMs: number };
export type LighterOptions = { hd?: boolean; stamped?: boolean; onShare?: (share: number) => void; signal?: AbortSignal };

const MP4 = 'video/mp4';
/** The phone has one encoder: two at once would each take twice as long. */
const oneAtATime = createSerialRunner();
const CHECK_EVERY_MS = 1_000;

const mp4NameOf = (name: string): string => `${name.replace(/\.[^./\\]+$/, '') || 'video'}.mp4`;

/**
 * A heavy video made light in the browser before it goes up (José 17/12), with
 * the phone's own encoder (WebCodecs) and the shared rules. A browser without
 * it, one that cannot keep up, or anything that fails: null, and the original
 * goes. The converter (mediabunny, MPL-2.0) loads only when there is one to make.
 */
export function makeLighterVideo(file: Blob, name: string, options: LighterOptions = {}): Promise<LighterVideo | null> {
  if (!mayShrinkVideo({ mimeType: file.type, sizeBytes: file.size, hd: options.hd, stamped: options.stamped })) return Promise.resolve(null);
  if (typeof VideoEncoder === 'undefined') return Promise.resolve(null);
  return oneAtATime(async () => {
    if (options.signal?.aborted) return null;
    try {
      return await convert(file, name, options);
    } catch (error) {
      console.info('[video] goes as it is:', error instanceof Error ? error.message : error);
      return null;
    }
  });
}

async function convert(file: Blob, name: string, options: LighterOptions): Promise<LighterVideo | null> {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const seconds = await input.computeDuration();
    const target = lighterVideoTarget({ width: await track.getDisplayWidth(), height: await track.getDisplayHeight(), seconds, bytes: file.size }, { maxBytes: LIGHTER_VIDEO.maxBytesInMemory });
    if (!target || options.signal?.aborted) return null;
    const made = new BufferTarget();
    const conversion = await Conversion.init({
      input,
      // The index first, so it starts while it downloads.
      output: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: made }),
      video: { width: target.width, height: target.height, fit: 'contain', codec: 'avc', bitrate: target.videoBitrate, forceTranscode: true },
      // Its sound is copied as it is whenever an mp4 can carry it: not every browser can encode AAC.
      showWarnings: false,
    });
    // Without its picture or its sound it would not be the same video.
    const lost = conversion.discardedTracks.some(({ track: { type } }) => type === 'video' || type === 'audio');
    if (!conversion.isValid || lost) return null;
    await runWatched(conversion, seconds, options);
    if (!made.buffer || !worthSending(file.size, made.buffer.byteLength)) return null;
    console.info(`[video] ${Math.round(file.size / 1024)} KB → ${Math.round(made.buffer.byteLength / 1024)} KB, ${target.width}×${target.height}`);
    return { blob: new Blob([made.buffer], { type: MP4 }), name: mp4NameOf(name), mime: MP4, width: target.width, height: target.height, durationMs: Math.round(seconds * 1_000) };
  } finally {
    input.dispose();
  }
}

type Running = { onProgress?: (share: number, processedTime: number) => unknown; execute(): Promise<void>; cancel(): Promise<void> };

/** Runs it to the end, unless it is called off or the phone cannot keep up: then it throws. */
async function runWatched(conversion: Running, seconds: number, { onShare, signal }: LighterOptions): Promise<void> {
  const tooSlow = createPaceJudge(seconds);
  let reached = 0;
  const stop = () => void conversion.cancel();
  // By the clock and not by its progress: one that hangs reports none.
  const watch = setInterval(() => tooSlow(reached) && stop(), CHECK_EVERY_MS);
  signal?.addEventListener('abort', stop, { once: true });
  conversion.onProgress = (share) => {
    reached = share;
    onShare?.(share * MAKING_SHARE);
  };
  try {
    await conversion.execute();
  } finally {
    clearInterval(watch);
    signal?.removeEventListener('abort', stop);
  }
}
