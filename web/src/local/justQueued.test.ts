import { describe, expect, it, vi } from 'vitest';
import type { OutboxItem } from '@lilachat/shared';
import { JustQueued, withJustQueued } from './justQueued';

const item = (clientKey: string, chatId = 'c1'): OutboxItem => ({ clientKey, chatId, kind: 'text', body: 'Hola', queuedAt: '2026-12-22T12:00:00.000Z', attempts: 0 });

describe('JustQueued (José 22/12: the text leaves on the tap, not after the browser base)', () => {
  it('a text is drawn as pending from the tap, before the base has it', () => {
    const fresh = new JustQueued();
    fresh.add(item('k1'));
    expect(withJustQueued([], fresh.snapshot(), 'c1').map((one) => one.clientKey)).toEqual(['k1']);
  });
  it('once the base has it, the base row is the one drawn: never twice', () => {
    const fresh = new JustQueued();
    fresh.add(item('k1'));
    expect(withJustQueued([item('k1')], fresh.snapshot(), 'c1')).toHaveLength(1);
    fresh.settle(['k1']);
    expect(fresh.snapshot()).toEqual([]);
  });
  it('a text confirmed before the base showed it in the queue is dropped too', () => {
    const fresh = new JustQueued();
    fresh.add(item('k1'));
    fresh.settle([], ['k1']);
    expect(fresh.snapshot()).toEqual([]);
  });
  it('only the open chat, only texts, and a failed write takes it away', () => {
    const fresh = new JustQueued();
    const listener = vi.fn();
    fresh.subscribe(listener);
    fresh.add(item('k1', 'c2'));
    fresh.add({ ...item('k2'), kind: 'react' });
    expect(withJustQueued([], fresh.snapshot(), 'c1')).toEqual([]);
    fresh.drop('k1');
    expect(fresh.snapshot()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
