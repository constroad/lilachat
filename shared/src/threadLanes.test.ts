import { describe, expect, it } from 'vitest';
import { validateBotBlocks } from './botBlocks.js';
import { validateBotPost } from './bots.js';
import { repliesOfLane, threadLaneOf } from './threadLanes.js';

/**
 * Two threads on one card (José 23/12: the client's order card has a plant thread and a site thread). A reply of an app
 * says its lane; a row of the card names the lane it opens; the thread opened by that row shows only that lane.
 */
describe('the lanes of a thread', () => {
  it('a lane is a short lowercase word; anything else is no lane', () => {
    expect(threadLaneOf('planta')).toBe('planta');
    expect(threadLaneOf('obra-1')).toBe('obra-1');
    for (const bad of ['', 'Planta', 'a b', 'x'.repeat(25), 3, null, undefined, '-obra']) expect(threadLaneOf(bad)).toBeUndefined();
  });

  it("an app's reply keeps its lane; a lane needs a thread and a bad one is refused", () => {
    const sent = validateBotPost({ channel_id: 'c1', text: 'Unidad 1', thread_of: 42, thread_lane: 'planta', idempotency_key: 'k' });
    expect(sent.ok && sent.post.threadLane).toBe('planta');
    expect(validateBotPost({ channel_id: 'c1', text: 'x', thread_lane: 'planta', idempotency_key: 'k' })).toMatchObject({ ok: false, error: 'invalid_request' });
    expect(validateBotPost({ channel_id: 'c1', text: 'x', thread_of: 42, thread_lane: 'Planta Uno', idempotency_key: 'k' })).toMatchObject({ ok: false, error: 'invalid_request' });
    const plain = validateBotPost({ channel_id: 'c1', text: 'x', thread_of: 42, idempotency_key: 'k' });
    expect(plain.ok && 'threadLane' in plain.post).toBe(false);
  });

  it("a card's row names the lane it opens; the lane wins over a link and a command wins over both", () => {
    const checked = validateBotBlocks([{ type: 'rows', rows: [
      { label: 'Hilo de planta', value: '12 archivos', lane: 'planta', url: 'https://lila.constroad.com/x.pdf' },
      { label: 'Hilo de obra', value: '4 fotos', lane: 'obra' },
      { label: 'Ver', value: 'x', lane: 'obra', command: '/pedido 1' },
      { label: 'Raro', value: 'x', lane: 'No Vale' },
    ] }], 8);
    expect(checked.ok && checked.blocks[0]).toEqual({ type: 'rows', rows: [
      { label: 'Hilo de planta', value: '12 archivos', tone: 'neutral', lane: 'planta' },
      { label: 'Hilo de obra', value: '4 fotos', tone: 'neutral', lane: 'obra' },
      { label: 'Ver', value: 'x', tone: 'neutral', command: '/pedido 1' },
      { label: 'Raro', value: 'x', tone: 'neutral' },
    ] });
  });

  it('the thread opened by a lane shows only its replies, in order; with no lane, all of them', () => {
    const replies = [{ seq: 9, hiloCarril: 'obra' }, { seq: 5, hiloCarril: 'planta' }, { seq: 7 }, { seq: 6, hiloCarril: 'planta' }];
    expect(repliesOfLane(replies, 'planta').map((one) => one.seq)).toEqual([5, 6]);
    expect(repliesOfLane(replies, 'obra').map((one) => one.seq)).toEqual([9]);
    expect(repliesOfLane(replies, undefined)).toBe(replies);
  });
});
