import { describe, expect, it } from 'vitest';
import { FIELD_MARK_TYPES, fieldMarkProblem, fieldMarkRequest, fieldMarkWritesOf, markDeleteRequest, markMoveRequest, withQueuedMarks, FIELD_MARK_TEXTS } from './fieldMarks.js';
import type { WorkMapMark } from './workMapMarks.js';

// A real uuid from the phone and a real Mongo id of a mark (rn-app-loop §2: real data, not toys).
const ENTRY = '6f1c2d3e-4b5a-4c6d-8e7f-90a1b2c3d4e5';
const SAVED: WorkMapMark = { id: 'b9d0a1e2-3f4c-4d5e-9f60-718293a4b5c6', type: 'buzon', shape: { kind: 'symbol', at: { lat: -12.0712, lng: -77.0581 } } };

describe('the marks a walk drops on the plan', () => {
  it('offers the things found on a road first, «Otro» last', () => {
    expect(FIELD_MARK_TYPES.slice(0, 4).map((type) => type.id)).toEqual(['giba', 'buzon', 'poste', 'bocacalle']);
    expect(FIELD_MARK_TYPES.at(-1)?.id).toBe('otro');
    expect(FIELD_MARK_TYPES.find((type) => type.id === 'buzon')?.label).toBe('Buzón');
  });

  it('sends where she stands, rounded GPS spread, the note trimmed and the phone key', () => {
    const request = fieldMarkRequest('giba', { lat: -12.07123456, lng: -77.05812345, accuracyM: 6.4 }, '  frente al colegio ', ENTRY);
    expect(request).toEqual({ kind: 'work_mark', type: 'giba', point: { lat: -12.07123456, lng: -77.05812345, precision_m: 6 }, note: 'frente al colegio', entry_id: ENTRY, forms: expect.any(Number) });
  });

  it('leaves out an empty note and a GPS that did not say its spread', () => {
    const request = fieldMarkRequest('poste', { lat: -12.07, lng: -77.05, accuracyM: null }, '   ', ENTRY);
    expect(request).not.toHaveProperty('note');
    expect(request.point).toEqual({ lat: -12.07, lng: -77.05 });
  });

  it('waits for the GPS, refuses a spread Portal would not place, and «Otro» needs a note', () => {
    expect(fieldMarkProblem('giba', null, '')).toBe(FIELD_MARK_TEXTS.noFix);
    expect(fieldMarkProblem('giba', { lat: -12, lng: -77, accuracyM: 80 }, '')).toBe(FIELD_MARK_TEXTS.weakFix(80));
    expect(fieldMarkProblem('otro', { lat: -12, lng: -77, accuracyM: 5 }, ' ')).toBe(FIELD_MARK_TEXTS.otherNeedsNote);
    expect(fieldMarkProblem('otro', { lat: -12, lng: -77, accuracyM: 5 }, 'grifo')).toBeNull();
    expect(fieldMarkProblem('giba', { lat: -12, lng: -77, accuracyM: null }, '')).toBeNull();
  });

  it('caps the note at Portal’s 120 characters', () => {
    expect(fieldMarkRequest('otro', { lat: -12, lng: -77, accuracyM: 3 }, 'x'.repeat(200), ENTRY).note).toHaveLength(120);
  });

  it('moves and deletes by the mark id', () => {
    expect(markMoveRequest(SAVED.id, { lat: -12.08, lng: -77.06, accuracyM: 4 })).toMatchObject({ kind: 'work_mark_move', mark_id: SAVED.id, point: { lat: -12.08, lng: -77.06, precision_m: 4 } });
    expect(markDeleteRequest(SAVED.id)).toMatchObject({ kind: 'work_mark_delete', mark_id: SAVED.id });
  });

  it('draws what waits on the phone at once, and once Portal has it the copy is not doubled', () => {
    const waiting = fieldMarkWritesOf([{ request: fieldMarkRequest('giba', { lat: -12.07, lng: -77.05, accuracyM: 5 }, '', ENTRY) }, { request: { kind: 'work_stage_ends' } }, null]);
    expect(waiting).toHaveLength(1);
    const drawn = withQueuedMarks([SAVED], waiting);
    expect(drawn.map((mark) => mark.id)).toEqual([SAVED.id, ENTRY]);
    expect(drawn[1]).toMatchObject({ type: 'giba', shape: { kind: 'symbol', at: { lat: -12.07, lng: -77.05 } } });
    // The entry id IS the mark id at Portal: when the map carries it, the waiting copy goes.
    expect(withQueuedMarks([SAVED, { ...SAVED, id: ENTRY, type: 'giba' }], waiting)).toHaveLength(2);
  });

  it('a queued move or delete shows on the mark before Portal answers', () => {
    const moved = withQueuedMarks([SAVED], [markMoveRequest(SAVED.id, { lat: -12.09, lng: -77.07, accuracyM: null })]);
    expect(moved[0]!.shape).toEqual({ kind: 'symbol', at: { lat: -12.09, lng: -77.07 } });
    expect(withQueuedMarks([SAVED], [markDeleteRequest(SAVED.id)])).toEqual([]);
  });
});
