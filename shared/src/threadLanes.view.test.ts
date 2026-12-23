import { describe, expect, it } from 'vitest';
import { EMPTY_LANE, threadLaneFor, threadViewOf } from './threadLanes.js';

const replies = [{ seq: 4, hiloCarril: 'obra' }, { seq: 2, hiloCarril: 'planta' }, { seq: 3 }, { seq: 5, hiloCarril: 'planta' }];

describe('threadLaneFor', () => {
  it('titles the lane with the row label', () => {
    expect(threadLaneFor('planta', 'Hilo de planta')).toEqual({ lane: 'planta', title: 'Hilo de planta' });
  });

  it('without a label, the lane word capitalized', () => {
    expect(threadLaneFor('obra', '  ')).toEqual({ lane: 'obra', title: 'Obra' });
  });

  it('a word that is not a lane opens nothing', () => {
    expect(threadLaneFor('Planta Central', 'Planta')).toBeUndefined();
    expect(threadLaneFor(undefined, 'Planta')).toBeUndefined();
  });
});

describe('threadViewOf', () => {
  it('without a lane: the whole thread, «Hilo» and its composer', () => {
    expect(threadViewOf(replies, undefined)).toEqual({ replies, title: 'Hilo', composer: true, empty: null });
  });

  it('a lane shows only its replies in order, its title and no composer', () => {
    const view = threadViewOf(replies, { lane: 'planta', title: 'Hilo de planta' });
    expect(view.replies.map((reply) => reply.seq)).toEqual([2, 5]);
    expect(view).toMatchObject({ title: 'Hilo de planta', composer: false, empty: null });
  });

  it('an empty lane says so', () => {
    expect(threadViewOf(replies, { lane: 'despacho', title: 'Despacho' })).toMatchObject({ replies: [], empty: EMPTY_LANE, composer: false });
  });
});
