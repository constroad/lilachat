import { LIGHTER_VIDEO, MAKING_SHARE, createPaceJudge, lighterVideoTarget, worthSending, type LighterVideoTarget, type VideoShape } from '@lilachat/shared';

/** What the phone gives: reading a video, converting it from disk to disk, and deleting a file. */
export type VideoEngine = {
  probe(uri: string): Promise<{ width: number; height: number; seconds: number }>;
  /** `onShare`: how far it got, twice a second even if it did not move. Rejects when it fails or is called off. */
  shrink(job: LighterVideoTarget & { id: string; source: string; target: string; audioBitrate: number }, onShare: (share: number) => void): Promise<{ bytes: number }>;
  cancel(id: string): void;
  remove(uri: string): Promise<void>;
};
export type HeavyVideo = { id: string; uri: string; fileName: string; sizeBytes: number; target: string };
export type LightVideo = { uri: string; fileName: string; mimeType: 'video/mp4'; sizeBytes: number; width: number; height: number; durationMs: number };

const mp4NameOf = (name: string): string => `${name.replace(/\.[^./\\]+$/, '') || 'video'}.mp4`;

async function convert(engine: VideoEngine, video: HeavyVideo, shape: VideoShape, wanted: LighterVideoTarget, onShare: (share: number) => void): Promise<number> {
  const tooSlow = createPaceJudge(shape.seconds);
  const { bytes } = await engine.shrink({ ...wanted, id: video.id, source: video.uri, target: video.target, audioBitrate: LIGHTER_VIDEO.audioBitrate }, (share) => {
    if (tooSlow(share)) return engine.cancel(video.id);
    onShare(share * MAKING_SHARE);
  });
  return bytes;
}

/**
 * The light copy of a video of the gallery (José 17/12), or null when the
 * original is the one to send: it would barely save, the phone cannot make it
 * or cannot keep up. Same rules as the web (`shared/src/lighterVideo.ts`).
 */
export async function lighterVideoWith(engine: VideoEngine, video: HeavyVideo, onShare: (share: number) => void): Promise<LightVideo | null> {
  try {
    const shape = { ...(await engine.probe(video.uri)), bytes: video.sizeBytes };
    const wanted = lighterVideoTarget(shape);
    if (!wanted) return null;
    const bytes = await convert(engine, video, shape, wanted, onShare);
    if (!worthSending(video.sizeBytes, bytes)) {
      await engine.remove(video.target);
      return null;
    }
    console.log(`[video] ${Math.round(video.sizeBytes / 1024)} KB → ${Math.round(bytes / 1024)} KB, ${wanted.width}×${wanted.height}`);
    return { uri: video.target, fileName: mp4NameOf(video.fileName), mimeType: 'video/mp4', sizeBytes: bytes, width: wanted.width, height: wanted.height, durationMs: Math.round(shape.seconds * 1_000) };
  } catch (error) {
    console.log('[video] goes as it is:', error instanceof Error ? error.message : error);
    return null;
  }
}
