import { describe, expect, it } from 'vitest';
import { CAD_PLAN_TEXT } from '../officeDocs.js';
import { planHeaderMeta, planOutcomeOf } from './planLoad.js';

/** José 29/12: what the plan viewer shows once the server answered, and the line under the file's name. */
const model = { v: 1, scale: 1, fit: [0, 0, 10, 10], layers: [{ name: '0', color: '#ffffff', count: 1, on: true }], strokes: [{ l: 0, c: '#ffffff', d: ['M0 0l1 1'] }], fills: [], texts: [], hits: [], snaps: [] };

describe('planOutcomeOf', () => {
  it('a model with something to draw is shown; one with nothing is the empty state', () => {
    // Act
    const ready = planOutcomeOf({ readiness: 'ready', status: 200, body: model });
    const empty = planOutcomeOf({ readiness: 'ready', status: 200, body: { ...model, strokes: [] } });
    const emptyFromServer = planOutcomeOf({ readiness: 'failed', status: 422, body: { message: CAD_PLAN_TEXT.empty } });
    // Assert
    expect(ready.state).toBe('ready');
    expect(empty).toEqual({ state: 'empty', message: CAD_PLAN_TEXT.empty });
    expect(emptyFromServer.state).toBe('empty');
  });

  it('still preparing after the wait, a dropped connection and a busy server can be retried', () => {
    // Act / Assert
    expect(planOutcomeOf({ readiness: 'generating', status: 202, body: null })).toEqual({ state: 'failed', message: CAD_PLAN_TEXT.stillPreparing, canRetry: true });
    expect(planOutcomeOf({ readiness: 'failed', status: 0, body: null })).toEqual(expect.objectContaining({ canRetry: true }));
    expect(planOutcomeOf({ readiness: 'failed', status: 429, body: { message: CAD_PLAN_TEXT.tooMany } })).toEqual({ state: 'failed', message: CAD_PLAN_TEXT.tooMany, canRetry: true });
  });

  it('a plan that could not be read says why, without a retry; a broken model too', () => {
    // Act / Assert
    expect(planOutcomeOf({ readiness: 'failed', status: 422, body: { message: CAD_PLAN_TEXT.unopenable } })).toEqual({ state: 'failed', message: CAD_PLAN_TEXT.unopenable, canRetry: false });
    expect(planOutcomeOf({ readiness: 'missing', status: 404, body: null })).toEqual({ state: 'failed', message: CAD_PLAN_TEXT.unopenable, canRetry: false });
    expect(planOutcomeOf({ readiness: 'ready', status: 200, body: { v: 9 } })).toEqual({ state: 'failed', message: CAD_PLAN_TEXT.unopenable, canRetry: false });
  });
});

describe('planHeaderMeta', () => {
  it('says it is a plan, its size and when it came', () => {
    // Arrange
    const now = new Date('2026-12-29T12:40:00');
    // Act
    const meta = planHeaderMeta(2_516_582, '2026-12-29T12:40:00', now);
    // Assert
    expect(meta.startsWith('Plano CAD · 2.4 MB · hoy ')).toBe(true);
    expect(planHeaderMeta(undefined, undefined)).toBe('Plano CAD');
  });
});
