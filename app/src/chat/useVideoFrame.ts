import { useEffect, useState } from 'react';
import { videoShrink } from '../../modules/video-shrink/src';
import { createFrameCache, isLocalVideo } from './videoFrameCache';

/** Wide enough for a bubble; a thumbnail asks for less. */
const BUBBLE_SIDE = 640;
const frames = createFrameCache(videoShrink ? (uri) => videoShrink!.frame(uri, BUBBLE_SIDE) : null);

/**
 * What an image may draw for `uri`: itself when it is not a local video, one of its frames when it is (undefined while
 * it is read, null when there is none, and then the caller draws a dark frame). E2E 17/12: see `videoFrameCache.ts`.
 */
export function useVideoFrame(uri: string | undefined, mime: string | undefined): string | null | undefined {
  const video = isLocalVideo(uri, mime);
  const [frame, setFrame] = useState<string | null | undefined>(() => (video && uri ? frames.known(uri) : uri));
  useEffect(() => {
    if (!video || !uri) return setFrame(uri);
    let live = true;
    setFrame(frames.known(uri));
    void frames.frameOf(uri).then((found) => live && setFrame(found));
    return () => {
      live = false;
    };
  }, [uri, video]);
  return frame;
}
