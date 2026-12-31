import { describe, expect, it } from 'vitest';
import { dragStreetEnd } from './workStreetPick.js';
import { streetDraftOf, streetEditProblem, streetRequestOf, TRAMO_TEXTS } from './streetEdit.js';

// A real Mongo id of a Portal street and a real phone key (rn-app-loop §2: real data, not toys).
const STREET = { id: '6aef8d455e4b25190f7c3177', name: 'Tramo 3', line: [{ lat: -11.5512, lng: -77.1934 }, { lat: -11.5531, lng: -77.1946 }, { lat: -11.556, lng: -77.1954 }], lengthM: 1420, widthM: 5.7 };
const ENTRY = '6f1c2d3e-4b5a-4c6d-8e7f-90a1b2c3d4e5';

describe('«Editar» a tramo (José 30/12)', () => {
  it('opens the tramo as it is, by hand so both ends drag', () => {
    const draft = streetDraftOf(STREET);
    expect(draft).toMatchObject({ name: 'Tramo 3', points: STREET.line, widthM: 5.7, mode: 'hand', editing: { streetId: STREET.id } });
    expect(draft.points).not.toBe(STREET.line);
  });

  it('nothing changed says so instead of sending', () => {
    expect(streetEditProblem(streetDraftOf(STREET))).toBe(TRAMO_TEXTS.nothingChanged);
    expect(streetEditProblem({ ...streetDraftOf(STREET), name: '  Tramo 3 ' })).toBe(TRAMO_TEXTS.nothingChanged);
  });

  it('a new name goes alone, with the street id and no entry key', () => {
    const request = streetRequestOf({ ...streetDraftOf(STREET), name: ' Tramo 3 · Av. Grau ' }, ENTRY);
    expect(request).toEqual({ kind: 'work_street', street_id: STREET.id, name: 'Tramo 3 · Av. Grau', forms: expect.any(Number) });
  });

  it('a moved end sends the line; a new width sends the width', () => {
    const moved = dragStreetEnd(streetDraftOf(STREET), 'end', { lat: -11.5575, lng: -77.1958 }).draft;
    const request = streetRequestOf({ ...moved, widthM: 6 }, ENTRY);
    expect(request).toMatchObject({ street_id: STREET.id, width_m: 6 });
    expect(request).not.toHaveProperty('name');
    expect('line' in request && request.line.at(-1)).toEqual({ lat: -11.5575, lng: -77.1958 });
  });

  it('a street being drawn still goes as a new one, with its entry key', () => {
    const request = streetRequestOf({ name: 'Tramo 5', points: STREET.line, widthM: null, mode: 'hand', pick: null }, ENTRY);
    expect(request).toMatchObject({ kind: 'work_street', name: 'Tramo 5', entry_id: ENTRY });
    expect(request).not.toHaveProperty('street_id');
  });

  it('the usual checks still hold on an edit', () => {
    expect(streetEditProblem({ ...streetDraftOf(STREET), name: '' })).toMatch(/nombre/i);
  });
});

describe('streetDraftOf keeps the tramo\'s stage (APK E2E 30/12: «Editar Tramo 2» said «Sin etapa»)', () => {
  it('takes the stage of the tramo\'s stretches, and none without one', () => {
    // Arrange
    const scopes = [{ id: 'c1', streetId: STREET.id, fromM: 0, toM: 100, workIds: [], stageId: 'e1' }];
    // Act / Assert
    expect(streetDraftOf(STREET, { scopes }).stageId).toBe('e1');
    expect(streetDraftOf(STREET, { scopes: [] }).stageId).toBeUndefined();
    expect(streetEditProblem(streetDraftOf(STREET, { scopes }))).toBe(TRAMO_TEXTS.nothingChanged);
  });
});
