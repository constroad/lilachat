import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIECE_PATIENCE, rescueUploads, watchUpload, WHOLE_PATIENCE } from './uploadRescue.js';

describe('an upload the network left hanging (José 17/12)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('is cut when no byte moves, and not while they do', () => {
    const cut = vi.fn();
    const upload = watchUpload(PIECE_PATIENCE, cut);
    vi.advanceTimersByTime(29_000);
    upload.moved(false);
    vi.advanceTimersByTime(29_000);
    expect(cut).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(cut).toHaveBeenCalledTimes(1);
  });

  it('with everything sent, the server takes its time', () => {
    const cut = vi.fn();
    const upload = watchUpload(WHOLE_PATIENCE, cut);
    upload.moved(true);
    vi.advanceTimersByTime(10 * 60_000);
    expect(cut).not.toHaveBeenCalled();
    upload.done();
  });

  it('the signal back cuts the dead one at once and leaves the one that moves', () => {
    const [dead, alive] = [vi.fn(), vi.fn()];
    watchUpload(PIECE_PATIENCE, dead).moved(true);
    vi.advanceTimersByTime(20_000);
    const moving = watchUpload(PIECE_PATIENCE, alive);
    rescueUploads();
    vi.advanceTimersByTime(0);
    expect(dead).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    moving.moved(false);
    vi.advanceTimersByTime(10_000);
    expect(alive).not.toHaveBeenCalled();
    moving.done();
    rescueUploads();
    vi.advanceTimersByTime(60_000);
    expect([dead.mock.calls.length, alive.mock.calls.length]).toEqual([1, 0]);
  });
});
