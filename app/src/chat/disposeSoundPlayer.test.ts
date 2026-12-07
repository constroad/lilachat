import { describe, expect, it, vi } from 'vitest';
import { disposeSoundPlayer } from './disposeSoundPlayer';

const fakePlayer = (calls: string[], failing?: string) => {
  const step = (name: string) => () => {
    calls.push(name);
    if (name === failing) throw new Error(name);
  };
  return { pause: step('pause'), remove: step('remove'), release: step('release') };
};

describe('disposeSoundPlayer', () => {
  it('pauses, takes it out of expo-audio and releases it, in that order', () => {
    const calls: string[] = [];
    disposeSoundPlayer(fakePlayer(calls), vi.fn());
    expect(calls).toEqual(['pause', 'remove', 'release']);
  });

  it('runs every step even if one fails, and reports it', () => {
    const calls: string[] = [];
    const report = vi.fn();
    disposeSoundPlayer(fakePlayer(calls, 'pause'), report);
    expect(calls).toEqual(['pause', 'remove', 'release']);
    expect(report).toHaveBeenCalledWith(expect.any(Error));
  });
});
