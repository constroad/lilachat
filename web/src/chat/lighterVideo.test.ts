import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeLighterVideo } from './lighterVideo';

const MB = 1024 * 1024;
const seen = vi.hoisted(() => ({ state: {} as Record<string, unknown>, cancel: vi.fn(), init: vi.fn() }));

/** A converter that writes `outBytes` at once, or waits to be cancelled. */
vi.mock('mediabunny', () => {
  class Target { buffer: ArrayBuffer | null = null; }
  return {
    ALL_FORMATS: [],
    BlobSource: class {},
    BufferTarget: Target,
    Mp4OutputFormat: class { constructor(public options: unknown) {} },
    Output: class { constructor(public options: { target: Target; format: unknown }) {} },
    Input: class {
      dispose() {}
      computeDuration = async () => seen.state.seconds;
      getPrimaryVideoTrack = async () => seen.state.noPicture ? null : { getDisplayWidth: async () => 1080, getDisplayHeight: async () => 1920 };
    },
    Conversion: {
      init: async (options: { output: { options: { target: Target } } }) => {
        seen.init(options);
        let fail: (error: Error) => void = () => undefined;
        return {
          isValid: true,
          discardedTracks: seen.state.lost ?? [],
          onProgress: undefined as undefined | ((share: number) => void),
          cancel: async () => { seen.cancel(); fail(new Error('canceled')); },
          execute(this: { onProgress?: (share: number) => void }) {
            this.onProgress?.(0.5);
            if (seen.state.hangs) return new Promise<void>((_, reject) => { fail = reject; });
            options.output.options.target.buffer = new ArrayBuffer(seen.state.outBytes as number);
            return Promise.resolve();
          },
        };
      },
    },
  };
});

const video = (bytes = 64 * MB) => {
  const file = new File(['x'], 'VID_2026.MOV', { type: 'video/quicktime' });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
};

describe('a gallery video made light before it goes up (José 17/12)', () => {
  beforeEach(() => {
    seen.state = { seconds: 30, outBytes: 8 * MB };
    seen.cancel.mockClear();
    seen.init.mockClear();
    vi.stubGlobal('VideoEncoder', class {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('comes out as an mp4 of 1280 with its new size, shape and length', async () => {
    const shares: number[] = [];
    const light = await makeLighterVideo(video(), 'VID_2026.MOV', { onShare: (share) => shares.push(share) });
    expect(light).toMatchObject({ name: 'VID_2026.mp4', mime: 'video/mp4', width: 720, height: 1280, durationMs: 30_000 });
    expect(light!.blob.size).toBe(8 * MB);
    expect(shares).toEqual([0.2]);
  });

  it('the original goes when it is light, «HD», stamped, or the browser has no encoder', async () => {
    expect(await makeLighterVideo(video(2 * MB), 'a.mp4')).toBeNull();
    expect(await makeLighterVideo(video(), 'a.mp4', { hd: true })).toBeNull();
    expect(await makeLighterVideo(video(), 'a.mp4', { stamped: true })).toBeNull();
    vi.stubGlobal('VideoEncoder', undefined);
    expect(await makeLighterVideo(video(), 'a.mp4')).toBeNull();
    expect(seen.init).not.toHaveBeenCalled();
  });

  it('the original goes when the copy barely saves, loses its sound or has no picture', async () => {
    seen.state = { seconds: 30, outBytes: 60 * MB };
    expect(await makeLighterVideo(video(), 'a.mp4')).toBeNull();
    seen.state = { seconds: 30, outBytes: 8 * MB, lost: [{ track: { type: 'audio' } }] };
    expect(await makeLighterVideo(video(), 'a.mp4')).toBeNull();
    seen.state = { seconds: 30, outBytes: 8 * MB, noPicture: true };
    expect(await makeLighterVideo(video(), 'a.mp4')).toBeNull();
  });

  it('one that hangs is let go, and the next one still gets its turn', async () => {
    vi.useFakeTimers();
    seen.state = { seconds: 4, outBytes: 8 * MB, hangs: true };
    const stuck = makeLighterVideo(video(), 'a.mp4');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await stuck).toBeNull();
    expect(seen.cancel).toHaveBeenCalled();
    seen.state = { seconds: 30, outBytes: 8 * MB };
    expect(await makeLighterVideo(video(), 'b.mp4')).not.toBeNull();
  });

  it('called off, it stops', async () => {
    seen.state = { seconds: 30, outBytes: 8 * MB, hangs: true };
    const stop = new AbortController();
    const made = makeLighterVideo(video(), 'a.mp4', { signal: stop.signal });
    await vi.waitFor(() => expect(seen.init).toHaveBeenCalled());
    stop.abort();
    expect(await made).toBeNull();
    expect(seen.cancel).toHaveBeenCalledOnce();
  });
});
