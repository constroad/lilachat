import { describe, expect, it, vi } from 'vitest';
import { createFrameCache, isLocalVideo } from './videoFrameCache';

/** E2E 17/12: a local video given to an image made the loader read all of it into memory (90 MB each, then a crash). */
describe('a local video is shown by one of its frames', () => {
  it('asks the phone once per video, also when two ask at the same time', async () => {
    const read = vi.fn(async (uri: string) => `${uri}.jpg`);
    const cache = createFrameCache(read);
    const [first, second] = await Promise.all([cache.frameOf('file://a.mp4'), cache.frameOf('file://a.mp4')]);
    expect(first).toBe('file://a.mp4.jpg');
    expect(second).toBe('file://a.mp4.jpg');
    expect(cache.known('file://a.mp4')).toBe('file://a.mp4.jpg');
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('a video without a frame, or a phone without the module, gives no picture rather than the video itself', async () => {
    const failing = createFrameCache(async () => { throw new Error('ERR_NO_FRAME'); });
    expect(await failing.frameOf('file://b.mp4')).toBeNull();
    expect(await createFrameCache(null).frameOf('file://b.mp4')).toBeNull();
  });
  it('knows which addresses are local videos', () => {
    expect(isLocalVideo('file:///data/cola/x.mp4', 'video/mp4')).toBe(true);
    expect(isLocalVideo('content://media/external/video/media/9', 'video/quicktime')).toBe(true);
    expect(isLocalVideo('file:///data/x.jpg', 'image/jpeg')).toBe(false);
    expect(isLocalVideo('https://obrix.constroad.com/media/x.jpg', 'video/mp4')).toBe(false);
    expect(isLocalVideo(undefined, 'video/mp4')).toBe(false);
  });
});
