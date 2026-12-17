import { describe, expect, it } from 'vitest';
import { createServiceKeeper, SETTLE_MS } from './serviceKeeper';

function phone() {
  const calls: string[] = [];
  const timers: { at: number; run: () => void }[] = [];
  let now = 1_000;
  const keeper = createServiceKeeper({ start: () => void calls.push('start'), stop: () => void calls.push('stop'), after: (ms, run) => void timers.push({ at: now + ms, run }), now: () => now });
  const pass = (ms: number): void => {
    now += ms;
    timers.splice(0).forEach((timer) => (timer.at <= now ? timer.run() : timers.push(timer)));
  };
  return { keeper, calls, pass };
}

describe('the foreground service', () => {
  it('opened with something to send and «Conexión permanente» off: the uploads keep it (it closed the app, 17/12)', () => {
    const { keeper, calls, pass } = phone();
    keeper.hold('uploads');
    keeper.release('connection');
    pass(SETTLE_MS * 2);
    expect(calls).toEqual(['start']);
  });

  it('everything sent at once: it stops, but not before Android brought it up', () => {
    const { keeper, calls, pass } = phone();
    keeper.hold('uploads');
    pass(10);
    keeper.release('uploads');
    expect(calls).toEqual(['start']);
    pass(SETTLE_MS);
    expect(calls).toEqual(['start', 'stop']);
  });

  it('needed again while it waited to stop: it stays', () => {
    const { keeper, calls, pass } = phone();
    keeper.hold('uploads');
    keeper.release('uploads');
    pass(SETTLE_MS - 1);
    keeper.hold('uploads');
    pass(1);
    expect(calls).toEqual(['start', 'start']);
    pass(SETTLE_MS * 2);
    expect(calls).not.toContain('stop');
  });

  it('one Android brought back on its own, with nothing to send: it stops at once', () => {
    const { keeper, calls } = phone();
    keeper.release('connection');
    expect(calls).toEqual(['stop']);
  });
});
