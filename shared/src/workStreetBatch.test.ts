import { describe, expect, it } from 'vitest';
import { EMPTY_STREET, type StreetDraft } from './workStreetDraft.js';
import type { WorkMapStreet } from './workMap.js';
import type { WorkProgressResult } from './workProgressSend.js';
import {
  addHandStreet, BATCH_EMPTY, BATCH_NO_STREET, batchCountLabel, batchDoneLabel, batchLines, batchNumbers, batchProblem, batchRequests, batchSaveLabel, batchTotals,
  AREA_STREET_TONE, BATCH_START_HINT, batchAreaLines, batchTapToleranceM, EMPTY_BATCH, editBatchStreet, removeBatchStreet, sameStreetLine, saveStreetBatch, tapStreetBatch, unfoldLine, type StreetBatch,
} from './workStreetBatch.js';

/** ma02 (José approved the prototype 28/11): tap the roads of the area, one list, one «Listo». */
const M_PER_DEG_LAT = 111_195;
const M_PER_DEG_LNG = M_PER_DEG_LAT * Math.cos((12 * Math.PI) / 180);
const east = (meters: number, northM = 0) => ({ lat: -12 + northM / M_PER_DEG_LAT, lng: -77 + meters / M_PER_DEG_LNG });
const north = (meters: number) => east(200, meters);
const line = (from: { lat: number; lng: number }, to: { lat: number; lng: number }) => ({ type: 'LineString', coordinates: [[from.lng, from.lat], [to.lng, to.lat]] });
const pinos = { properties: { class: 'minor', name: 'Jr. Los Pinos' }, geometry: line(east(0), east(500)) };
const monje = { properties: { class: 'minor', name: 'Jr. Monje' }, geometry: line(north(-150), north(150)) };
const onPinos = (meters: number) => ({ underFinger: [pinos], nearby: [pinos, monje], tap: east(meters) });
const onMonje = (meters: number) => ({ underFinger: [monje], nearby: [pinos, monje], tap: north(meters) });
const nowhere = { underFinger: [], nearby: [], tap: east(0, 900) };

const added = (batch: StreetBatch, at: Parameters<typeof tapStreetBatch>[1], key: string, saved: WorkMapStreet[] = []): StreetBatch => {
  const tapped = tapStreetBatch(batch, at, saved, key);
  if (tapped.kind !== 'changed') throw new Error(`expected a change, got ${tapped.kind}`);
  return tapped.batch;
};

describe('tapping roads of the base map', () => {
  it('a tap adds the road whole with its map name, numbered in the order tapped', () => {
    const batch = added(added(EMPTY_BATCH, onPinos(100), 'k1'), onMonje(40), 'k2');
    expect(batch.streets.map((street) => street.name)).toEqual(['Jr. Los Pinos', 'Jr. Monje']);
    expect(batchNumbers(batch).map((mark) => mark.label)).toEqual(['1', '2']);
    expect(batchTotals(batch)).toEqual({ count: 2, lengthM: 800, label: '2 calles · 800 m' });
  });

  it('a tap on a numbered road takes it out, and the rest renumber', () => {
    const two = added(added(EMPTY_BATCH, onPinos(100), 'k1'), onMonje(40), 'k2');
    const tapped = tapStreetBatch(two, onPinos(400), [], 'k3');
    expect(tapped).toMatchObject({ kind: 'changed' });
    if (tapped.kind !== 'changed') return;
    expect(tapped.batch.streets.map((street) => street.key)).toEqual(['k2']);
    expect(batchNumbers(tapped.batch)[0]?.label).toBe('1');
  });

  it('taking out a road with a new name or a width asks first', () => {
    const named = editBatchStreet(added(EMPTY_BATCH, onPinos(100), 'k1'), 'k1', { widthM: 6 });
    const tapped = tapStreetBatch(named, onPinos(300), [], 'k2');
    expect(tapped).toEqual({ kind: 'confirm', key: 'k1', question: '«Jr. Los Pinos» tiene cambios. ¿Quitarla de la lista?' });
    expect(removeBatchStreet(named, 'k1')).toEqual(EMPTY_BATCH);
  });

  it('a road already saved in the work is not added twice, even if saved as a stretch of it', () => {
    const saved: WorkMapStreet[] = [{ id: 's1', name: 'Los Pinos cuadra 2', line: [east(150), east(300)], lengthM: 150 }];
    expect(tapStreetBatch(EMPTY_BATCH, onPinos(200), saved, 'k1')).toEqual({ kind: 'problem', message: '«Los Pinos cuadra 2» ya está en el área.' });
  });

  it('a saved road that only crosses the tapped one does not block it', () => {
    const saved: WorkMapStreet[] = [{ id: 's1', name: 'Jr. Monje', line: [north(-150), north(150)], lengthM: 300 }];
    expect(tapStreetBatch(EMPTY_BATCH, onPinos(100), saved, 'k1').kind).toBe('changed');
  });

  it('zoomed out, a tap on a listed road where another road crosses takes the listed one out', () => {
    const listed = added(EMPTY_BATCH, onPinos(100), 'k1');
    const tapped = tapStreetBatch(listed, onMonje(8), [], 'k2', batchTapToleranceM(16, -12));
    expect(tapped).toEqual({ kind: 'changed', batch: EMPTY_BATCH });
  });

  it('the finger tolerance is 16 px in metres at the zoom, none without a zoom', () => {
    expect(batchTapToleranceM(16, -12)).toBeCloseTo(18.7, 0);
    expect(batchTapToleranceM(18, -12)).toBeCloseTo(4.7, 0);
    expect(batchTapToleranceM(undefined, -12)).toBe(0);
  });

  it('a tap with no road under it says so and changes nothing', () => {
    expect(tapStreetBatch(EMPTY_BATCH, nowhere, [], 'k1')).toEqual({ kind: 'problem', message: BATCH_NO_STREET });
  });
});

describe('the overlap rule', () => {
  it('the same axis, or a piece of it, is the same street; a crossing is not; a short line is not', () => {
    expect(sameStreetLine([east(0), east(500)], [east(500), east(0)])).toBe(true);
    expect(sameStreetLine([east(0), east(500)], [east(100, 5), east(200, 5)])).toBe(true);
    expect(sameStreetLine([east(0), east(500)], [north(-150), north(150)])).toBe(false);
    expect(sameStreetLine([east(0), east(500)], [east(0, 60), east(500, 60)])).toBe(false);
    expect(sameStreetLine([east(0)], [east(0), east(500)])).toBe(false);
  });
});

describe('the list', () => {
  const hand: StreetDraft = { ...EMPTY_STREET, mode: 'hand', name: 'Pasaje 2', widthM: 4, points: [east(0, 300), east(80, 300)] };

  it('«Trazar a mano» comes back as one more item, with its name and width', () => {
    const batch = addHandStreet(added(EMPTY_BATCH, onPinos(100), 'k1'), hand, 'k2');
    expect(batch.streets[1]).toMatchObject({ key: 'k2', name: 'Pasaje 2', widthM: 4, source: 'hand' });
    expect(batchTotals(batch).label).toBe('2 calles · 580 m');
  });

  it('a hand street is taken out by a tap on it when no road is there', () => {
    const batch = addHandStreet(EMPTY_BATCH, { ...hand, widthM: null, name: '' }, 'k1');
    const tapped = tapStreetBatch(batch, { underFinger: [], nearby: [], tap: east(40, 302) }, [], 'k2');
    expect(tapped).toEqual({ kind: 'confirm', key: 'k1', question: '«Sin nombre» tiene cambios. ¿Quitarla de la lista?' });
  });

  it('renaming and a width clear the item\'s error; an empty width is no width', () => {
    let batch = added(EMPTY_BATCH, onPinos(100), 'k1');
    batch = { streets: batch.streets.map((street) => ({ ...street, error: 'Portal dijo no' })) };
    batch = editBatchStreet(batch, 'k1', { name: 'Cuadra 1', widthM: null });
    expect(batch.streets[0]).toMatchObject({ name: 'Cuadra 1', widthM: null });
    expect(batch.streets[0]?.error).toBeUndefined();
    expect(editBatchStreet(batch, 'nope', { name: 'x' })).toBe(batch);
  });

  it('labels: one street, many streets, and the button', () => {
    expect(batchCountLabel(1)).toBe('1 calle');
    expect(batchCountLabel(3)).toBe('3 calles');
    expect(batchDoneLabel(3)).toBe('Listo · 3 calles');
    expect(batchSaveLabel(1, 5)).toBe('Guardando 2 de 5…');
    expect(batchTotals(EMPTY_BATCH).label).toBe('0 calles · 0 m');
  });

  it('the lines on the map are the streets of the list', () => {
    const batch = added(EMPTY_BATCH, onPinos(100), 'k1');
    expect(batchLines(batch)).toHaveLength(1);
    expect(batchLines(batch)[0]?.streetId).toBe('lote-k1');
  });

  it('each line carries its name and measured length for the label inside it (ma02)', () => {
    const batch = editBatchStreet(added(EMPTY_BATCH, onPinos(100), 'k1'), 'k1', { name: 'Jr. Progreso' });
    expect(batchLines(batch)[0]?.label).toEqual({ name: 'Jr. Progreso', lengthM: 500 });
  });

  it('the number sits at the START of each street, as the design draws it', () => {
    const batch = added(added(EMPTY_BATCH, onPinos(100), 'k1'), onMonje(40), 'k2');
    const [first, second] = batchNumbers(batch);
    expect(first).toMatchObject({ streetId: 'lote-k1', label: '1', lat: east(0).lat, lng: east(0).lng });
    expect(second).toMatchObject({ streetId: 'lote-k2', label: '2' });
    expect(second?.lat).toBeCloseTo(north(-150).lat, 9);
  });

  it('a street with no points has no number', () => {
    const batch = { streets: [{ key: 'k1', name: 'X', mapName: 'X', points: [], widthM: null, source: 'hand' as const }] };
    expect(batchNumbers(batch)).toEqual([]);
  });
});

describe('«Listo» checks and builds the requests', () => {
  it('an empty list, a nameless street and a bad width each stop it with the item number', () => {
    expect(batchProblem(EMPTY_BATCH)).toBe(BATCH_EMPTY);
    const batch = added(added(EMPTY_BATCH, onPinos(100), 'k1'), onMonje(40), 'k2');
    expect(batchProblem(batch)).toBeNull();
    expect(batchProblem(editBatchStreet(batch, 'k2', { name: ' ' }))).toBe('Calle 2: Ponle nombre a la calle.');
    expect(batchProblem(editBatchStreet(batch, 'k1', { widthM: 99 }))).toBe('Calle 1: El ancho va de 0,1 a 60 m.');
  });

  it('every street goes with its own stable entry id, so a resend is safe', () => {
    const batch = editBatchStreet(added(EMPTY_BATCH, onPinos(100), 'k1'), 'k1', { widthM: 6 });
    const [request] = batchRequests(batch);
    expect(request).toMatchObject({ kind: 'work_street', name: 'Jr. Los Pinos', width_m: 6, entry_id: 'k1' });
    expect(request?.line).toHaveLength(2);
    expect(batchRequests(batch)[0]?.entry_id).toBe('k1');
  });
});

describe('saving one by one', () => {
  const two = () => added(added(EMPTY_BATCH, onPinos(100), 'k1'), onMonje(40), 'k2');
  const ok: WorkProgressResult = { ok: true, message: 'Calle guardada.' };

  it('saves in order, says the progress and empties the list', async () => {
    const calls: string[] = [];
    const steps: string[] = [];
    const saved = await saveStreetBatch(two(), async (_draft, entryId) => { calls.push(entryId); return ok; }, (index, total) => steps.push(batchSaveLabel(index, total)));
    expect(calls).toEqual(['k1', 'k2']);
    expect(steps).toEqual(['Guardando 1 de 2…', 'Guardando 2 de 2…']);
    expect(saved).toEqual({ ok: true, batch: EMPTY_BATCH, savedCount: 2, message: '2 calles guardadas. Ya aparecen en el mapa.' });
  });

  it('stops at the first failure, keeps what was not saved with Portal\'s message, and resumes with the same ids', async () => {
    const failing = async (_draft: StreetDraft, entryId: string): Promise<WorkProgressResult> => (entryId === 'k2' ? { ok: false, message: 'La obra está cerrada.' } : ok);
    const first = await saveStreetBatch(two(), failing, () => undefined);
    expect(first.ok).toBe(false);
    expect(first.savedCount).toBe(1);
    expect(first.batch.streets.map((street) => street.key)).toEqual(['k2']);
    expect(first.batch.streets[0]?.error).toBe('La obra está cerrada.');
    expect(first.message).toBe('Se guardó 1 de 2. Jr. Monje: La obra está cerrada.');
    const calls: string[] = [];
    const again = await saveStreetBatch(first.batch, async (_draft, entryId) => { calls.push(entryId); return ok; }, () => undefined);
    expect(calls).toEqual(['k2']);
    expect(again.message).toBe('1 calle guardada. Ya aparece en el mapa.');
  });

  it('a thrown send is a failure with a plain message, never an unhandled error', async () => {
    const thrown = await saveStreetBatch(two(), async () => { throw new Error('socket closed'); }, () => undefined);
    expect(thrown).toMatchObject({ ok: false, savedCount: 0 });
    expect(thrown.batch.streets[0]?.error).toBe('No se pudo guardar la calle. Revisa tu señal y vuelve a guardar.');
  });

  it('the stage of a hand street rides on its draft', async () => {
    const drafts: StreetDraft[] = [];
    const batch = addHandStreet(EMPTY_BATCH, { ...EMPTY_STREET, mode: 'hand', name: 'Pasaje', points: [east(0), east(50)], widthM: null, stageId: 'e1' }, 'h1');
    await saveStreetBatch(batch, async (draft) => { drafts.push(draft); return ok; }, () => undefined);
    expect(drafts[0]).toMatchObject({ name: 'Pasaje', stageId: 'e1' });
  });
});

/** José 01/12 («ok hazlo»): the streets already in the work are shown apart, never counted nor listed. */
describe('a street already in the area', () => {
  const saved: WorkMapStreet[] = [{ id: 's1', name: 'Jr. Comercio', line: [east(0), east(500)], lengthM: 500 }];

  it('a tap on it does not select it and says so', () => {
    // Arrange / Act
    const tapped = tapStreetBatch(EMPTY_BATCH, onPinos(250), saved, 'k1');
    // Assert
    expect(tapped).toEqual({ kind: 'problem', message: '«Jr. Comercio» ya está en el área.' });
  });

  it('a tap on it where the base map has no road under the finger says the same', () => {
    expect(tapStreetBatch(EMPTY_BATCH, { underFinger: [], nearby: [], tap: east(250, 5) }, saved, 'k1')).toEqual({ kind: 'problem', message: '«Jr. Comercio» ya está en el área.' });
  });

  it('zoomed in, a crossing road tapped next to it is still selected', () => {
    expect(tapStreetBatch(EMPTY_BATCH, onMonje(5), saved, 'k1', batchTapToleranceM(18, -12)).kind).toBe('changed');
  });

  // APK 01/12 at the default zoom: the finger on «Av. El Sol» picked the base map road crossing it there.
  it('zoomed out, a tap within the finger tolerance of it answers for it, not for the road crossing there', () => {
    // Arrange
    const toleranceM = batchTapToleranceM(16, -12);
    // Act
    const tapped = tapStreetBatch(EMPTY_BATCH, onMonje(10), saved, 'k1', toleranceM);
    // Assert
    expect(toleranceM).toBeGreaterThan(10);
    expect(tapped).toEqual({ kind: 'problem', message: '«Jr. Comercio» ya está en el área.' });
  });

  it('a tap farther than the tolerance picks the crossing road', () => {
    expect(tapStreetBatch(EMPTY_BATCH, onMonje(60), saved, 'k1', batchTapToleranceM(16, -12)).kind).toBe('changed');
  });

  it('is drawn thin and muted with its name in grey, in the light and the dark map', () => {
    const light = batchAreaLines(saved, false);
    const dark = batchAreaLines(saved, true);
    expect(light).toEqual([expect.objectContaining({ streetId: 's1', tone: AREA_STREET_TONE, label: { name: 'Jr. Comercio', lengthM: 500 } })]);
    expect(light[0]?.color).not.toBe(dark[0]?.color);
    expect(light[0]?.labelColor).toMatch(/^hsl\(/);
    expect(dark[0]?.labelColor).toMatch(/^hsl\(/);
  });
});

describe('the foot with no street yet', () => {
  it('is a hint, not a greyed-out button (field rule)', () => {
    expect(BATCH_START_HINT).toBe('Toca una calle para empezar');
  });
});

/** The device (OTA ea097d78): the base map's pieces overlapped and the street folded back on itself. */
describe('unfoldLine', () => {
  const ne = east(300, 200);
  const q = east(120, 80);
  const sw = east(0, 0);
  it('a street that goes out and comes back over itself keeps only its real run, from one end to the other', () => {
    // Arrange: from the middle to one end, then back over it to the other end
    const folded = [q, ne, sw];
    // Act
    const unfolded = unfoldLine(folded);
    // Assert
    expect(unfolded).toEqual([ne, sw]);
  });

  it('a small step back where two tile pieces overlap is dropped and the two runs join', () => {
    const a = east(0);
    const b = east(100);
    const backStep = east(97);
    const c = east(250);
    expect(unfoldLine([a, b, backStep, c])).toEqual([a, backStep, c]);
  });

  it('a street that only bends stays as it is', () => {
    const bent = [east(0), east(100), north(80)];
    expect(unfoldLine(bent)).toEqual(bent);
  });

  it('a tapped street that came folded gets its number at a real end and its true length', () => {
    const foldedRoad = { properties: { class: 'minor', name: 'Jr. Paraíso' }, geometry: { type: 'LineString', coordinates: [q, ne, sw].map((point) => [point.lng, point.lat]) } };
    const tapped = tapStreetBatch(EMPTY_BATCH, { underFinger: [foldedRoad], nearby: [foldedRoad], tap: east(60, 40) }, [], 'k1');
    const batch = tapped.kind === 'changed' ? tapped.batch : EMPTY_BATCH;
    expect(batch.streets[0]?.points[0]).toEqual(ne);
    expect(batchTotals(batch).lengthM).toBe(361);
  });
});
