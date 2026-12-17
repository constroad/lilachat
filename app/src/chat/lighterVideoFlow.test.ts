import { describe, expect, it, vi } from 'vitest';
import { lighterVideoWith, type VideoEngine } from './lighterVideoFlow';

const MB = 1024 * 1024;
const heavy = { id: 'k1', uri: 'file:///cola/k1.mov', fileName: 'VID_1.mov', sizeBytes: 64 * MB, target: 'file:///cola/k1-light.mp4' };

function engineOf(changes: Partial<VideoEngine> = {}) {
  const calls: string[] = [];
  const engine: VideoEngine = {
    probe: async () => ({ width: 1080, height: 1920, seconds: 30 }),
    shrink: async (job, onShare) => {
      calls.push(`shrink ${job.width}x${job.height} ${job.source}`);
      onShare(0.5);
      return { bytes: 8 * MB };
    },
    cancel: (id) => void calls.push(`cancel ${id}`),
    remove: async (uri) => void calls.push(`remove ${uri}`),
    ...changes,
  };
  return { engine, calls };
}

describe('a gallery video made light on the phone (José 17/12)', () => {
  it('goes as an mp4 of 1280 with its new weight, shape and length', async () => {
    const { engine, calls } = engineOf();
    const shares: number[] = [];
    expect(await lighterVideoWith(engine, heavy, (share) => shares.push(share))).toEqual({ uri: heavy.target, fileName: 'VID_1.mp4', mimeType: 'video/mp4', sizeBytes: 8 * MB, width: 720, height: 1280, durationMs: 30_000 });
    expect(calls).toEqual(['shrink 720x1280 file:///cola/k1.mov']);
    expect(shares).toEqual([0.2]);
  });

  it('the original goes when it would barely save, and the copy leaves nothing behind', async () => {
    const light = engineOf({ probe: async () => ({ width: 1080, height: 1920, seconds: 600 }) });
    expect(await lighterVideoWith(light.engine, heavy, () => undefined)).toBeNull();
    expect(light.calls).toEqual([]);
    const heavyCopy = engineOf({ shrink: async () => ({ bytes: 60 * MB }) });
    expect(await lighterVideoWith(heavyCopy.engine, heavy, () => undefined)).toBeNull();
    expect(heavyCopy.calls).toEqual([`remove ${heavy.target}`]);
  });

  it('the original goes when the phone cannot read it or make it', async () => {
    for (const broken of [{ probe: async () => Promise.reject(new Error('no track')) }, { shrink: async () => Promise.reject(new Error('codec')) }]) {
      expect(await lighterVideoWith(engineOf(broken).engine, heavy, () => undefined)).toBeNull();
    }
  });

  it('a phone that cannot keep up stops and sends the original', async () => {
    const clock = vi.spyOn(Date, 'now');
    let now = 0;
    clock.mockImplementation(() => now);
    const { engine, calls } = engineOf({
      shrink: (_job, onShare) =>
        new Promise((_, reject) => {
          for (let step = 0; step < 6; step += 1) {
            now += 1_000;
            onShare(0.002 * (step + 1));
          }
          reject(new Error('canceled'));
        }),
    });
    expect(await lighterVideoWith(engine, heavy, () => undefined)).toBeNull();
    expect(calls).toContain('cancel k1');
    clock.mockRestore();
  });
});
