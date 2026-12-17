import { describe, expect, it, vi } from 'vitest';
import type { DeskState } from '@lilachat/shared';
import { deskUploadsCount, subscribeDeskUploads, watchDeskUploads } from './deskUploads';

function deskOf() {
  let uploads: { failed?: string }[] = [];
  let tell = () => undefined as void;
  const desk = { subscribe: (listener: () => void) => ((tell = listener), () => undefined), snapshot: () => ({ uploads }) as unknown as DeskState };
  watchDeskUploads(desk);
  return (next: { failed?: string }[]) => ((uploads = next), tell());
}

describe('the plant uploads that keep the app alive in the back', () => {
  it('counts what is going up in every desk, not what failed, and tells only when it changes', () => {
    const [first, second, heard] = [deskOf(), deskOf(), vi.fn()];
    const stop = subscribeDeskUploads(heard);
    first([{}, {}]);
    first([{}, {}]);
    second([{}]);
    expect([deskUploadsCount(), heard.mock.calls.length]).toEqual([3, 2]);
    first([{ failed: 'Sin conexión' }]);
    second([]);
    expect(deskUploadsCount()).toBe(0);
    stop();
  });
});
