import * as FileSystem from 'expo-file-system/legacy';
import { createSerialRunner, mayShrinkVideo } from '@lilachat/shared';
import { videoShrink } from '../../modules/video-shrink/src';
import { lighterVideoWith, type HeavyVideo, type LightVideo, type VideoEngine } from './lighterVideoFlow';

/** The phone has one encoder: two at once would each take twice as long. */
const oneAtATime = createSerialRunner();

const engineOf = (native: NonNullable<typeof videoShrink>): VideoEngine => ({
  probe: (uri) => native.probe(uri),
  async shrink({ videoBitrate, audioBitrate, width, height, id, source, target }, onShare) {
    const listener = native.addListener('onShrinkProgress', (event) => event.id === id && onShare(event.share));
    try {
      return await native.shrink({ id, source, target, width, height, videoBitrate, audioBitrate });
    } finally {
      listener.remove();
    }
  },
  cancel: (id) => void native.cancel(id),
  remove: (uri) => FileSystem.deleteAsync(uri, { idempotent: true }),
});

/** Whether this build can make it light and it is worth trying: «HD» and a stamped shot go as they are. */
export const canShrinkVideo = (file: { mimeType: string; sizeBytes: number; hd: boolean; stamped: boolean }): boolean => Boolean(videoShrink) && mayShrinkVideo(file);

/** The light copy in `target`, or null: the original goes. One video at a time. */
export function makeLighterVideo(video: HeavyVideo, onShare: (share: number) => void): Promise<LightVideo | null> {
  const native = videoShrink;
  return native ? oneAtATime(() => lighterVideoWith(engineOf(native), video, onShare)) : Promise.resolve(null);
}
