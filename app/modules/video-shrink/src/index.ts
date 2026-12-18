import { requireOptionalNativeModule, type NativeModule } from 'expo';

/** As it is shown: already turned the way the phone held it. */
export type VideoProbe = { width: number; height: number; seconds: number };
export type ShrinkRequest = { id: string; source: string; target: string; width: number; height: number; videoBitrate: number; audioBitrate: number };
type Events = { onShrinkProgress: (event: { id: string; share: number }) => void };

declare class VideoShrinkNative extends NativeModule<Events> {
  /** The shape and length of a local video (`file://` or `content://`). Rejects when it cannot be read. */
  probe(uri: string): Promise<VideoProbe>;
  /**
   * Writes the light mp4 to `target`, from disk to disk, and answers its size. Reports twice a second, also when it did
   * not advance. Rejects (and leaves no file) when the phone cannot make it or `cancel` was called.
   */
  shrink(request: ShrinkRequest): Promise<{ bytes: number }>;
  cancel(id: string): Promise<void>;
  /** One frame of a local video as a small JPEG in the cache (`file://`); `maxSide` in pixels. */
  frame(uri: string, maxSide: number): Promise<string>;
}

/**
 * A video made light with the phone's own encoder (José 17/12). Optional: in a
 * build without the module it is `null` and the original goes, as before.
 */
export const videoShrink = requireOptionalNativeModule<VideoShrinkNative>('VideoShrink');
