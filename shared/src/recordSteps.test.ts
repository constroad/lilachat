import { describe, expect, it } from 'vitest';
import { RECORD_STEP_TEXTS, recordCta, recordDoneText, recordReach, recordWhere, recordWorkRows } from './recordSteps.js';
import type { WorkMap } from './workMap.js';
import type { ManualProgressDraft } from './workManualProgress.js';

const line = [{ lat: -12, lng: -77 }, { lat: -12, lng: -76.99 }];
const map: WorkMap = {
  streets: [{ id: 's1', name: 'Av. Los Olivos', line, lengthM: 1000, widthM: 6 }],
  scopes: [{ id: 'c1', streetId: 's1', fromM: 0, toM: 1000, workIds: ['base', 'asfalto'], stageId: null }],
  progress: [{ streetId: 's1', workId: 'base', fromM: 0, toM: 300, date: '2026-12-29', rework: false }],
  works: [{ id: 'base', name: 'Base', color: '#c08a1e' }, { id: 'asfalto', name: 'Asfaltado', color: '#111111' }],
  stages: [],
};
const draft = (workId: string | null, fromM: number, toM: number): ManualProgressDraft => ({ workId, fromM, toM, photoIds: [], note: '' });

describe('«Registrar avance» in four steps (José 30/12, prototype «Mapa: Avance y Campo»)', () => {
  it('step 1 lists the works of the street with how much of it each has done', () => {
    expect(recordWorkRows(map, 's1')).toEqual([
      { id: 'base', name: 'Base', color: '#c08a1e', doneText: 'Av. Los Olivos: 30 % hecho' },
      { id: 'asfalto', name: 'Asfaltado', color: '#111111', doneText: 'Av. Los Olivos: 0 % hecho' },
    ]);
  });

  it('step 2 says the GPS picked the street, or where it runs', () => {
    expect(recordWhere({ name: 'Av. Los Olivos', accuracyM: 6.2 }, 1000)).toBe('Por tu GPS: estás en esta calle · ±6 m');
    expect(recordWhere(null, 1000)).toBe('0+000 → 1+000');
  });

  it('step 3 says where it reached, where it was, what it adds and how the street changes', () => {
    expect(recordReach(draft('base', 300, 346), 1000, 6, 'Av. Los Olivos')).toEqual({
      reach: '0+346',
      from: 'Quedó en 0+300',
      gain: '+46 m · ≈ 276 m²',
      change: 'Av. Los Olivos pasa de 30 % a 35 %',
      done: false,
    });
    const still = recordReach(draft('base', 300, 300), 1000, undefined, 'Av. Los Olivos');
    expect(still.gain).toBe(RECORD_STEP_TEXTS.noGain);
    expect(still.change).toBe(RECORD_STEP_TEXTS.howToMove);
    expect(recordReach(draft('base', 1000, 1000), 1000, 6, 'Av. Los Olivos').done).toBe(true);
  });

  it('the one button says what will be saved, and why not yet', () => {
    expect(recordCta(null, draft(null, 0, 0))).toEqual({ label: RECORD_STEP_TEXTS.pickWork, ready: false });
    expect(recordCta('Base', draft('base', 300, 300))).toEqual({ label: RECORD_STEP_TEXTS.moveFirst, ready: false });
    expect(recordCta('Base', draft('base', 300, 346))).toEqual({ label: 'Registrar +46 m de Base', ready: true });
  });

  it('the end says what was saved', () => {
    expect(recordDoneText('Av. Los Olivos', draft('base', 300, 346), 6)).toBe('Av. Los Olivos · 0+300 → 0+346 · +46 m · ≈ 276 m²');
    expect(recordDoneText('Av. Los Olivos', draft('base', 300, 346), undefined)).toBe('Av. Los Olivos · 0+300 → 0+346 · +46 m');
  });
});
