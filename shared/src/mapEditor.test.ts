import { describe, expect, it } from 'vitest';
import type { ReportFormRequest } from './reportCreation.js';
import type { WorkMap } from './workMap.js';
import type { WorkMapMark } from './workMapMarks.js';
import type { WorkMarkWrite } from './fieldMarks.js';
import { createMapEditor, editRestoreRequest, MAP_EDIT_TEXTS, MAP_EDIT_TOOLS, mapEditHint, markPhrase, markReachM, removeTargetAt, type MapEditSnapshot } from './mapEditor.js';

/** José 30/12 (prototype «Mapa: Avance y Campo»): «Editar mapa» puts every drawing tool in one bar, with «Deshacer». */
const lineAt = (lat: number) => [{ lat, lng: -77 }, { lat, lng: -76.999 }];
const STREET_A = '6772f1c2a9e4b1d0c3f5e801';
const STREET_B = '6772f1c2a9e4b1d0c3f5e802';
const STAGE_1 = '6772f1c2a9e4b1d0c3f5e901';
const STAGE_2 = '6772f1c2a9e4b1d0c3f5e902';
const GIBA_ID = 'c0a8012e-3f4b-4d6a-9e1f-2b7c5d8e9a01';
const GIBA: WorkMapMark = { id: GIBA_ID, type: 'giba', shape: { kind: 'symbol', at: { lat: -12, lng: -76.9995 } } };
const MAP: WorkMap = {
  streets: [{ id: STREET_A, name: 'Av. Los Incas', line: lineAt(-12), lengthM: 109 }, { id: STREET_B, name: 'Jr. Los Pinos', line: lineAt(-12.01), lengthM: 109 }],
  scopes: [{ id: '6772f1c2a9e4b1d0c3f5ea01', streetId: STREET_A, fromM: 0, toM: 109, workIds: [], stageId: null }],
  progress: [],
  works: [],
  stages: [{ id: STAGE_1, name: 'Etapa 1' }],
  marks: [GIBA],
};
const onStreetA = { lat: -12.00005, lng: -76.9992 };
const offStreets = { lat: -12.005, lng: -76.9995 };

function harness(options: { refuseMark?: string; map?: WorkMap } = {}) {
  const marks: Array<{ request: WorkMarkWrite; key: string }> = [];
  const sent: ReportFormRequest[] = [];
  const removed: string[] = [];
  const drawn: Array<string | undefined> = [];
  const snapshots: MapEditSnapshot[] = [];
  let reloads = 0;
  let ids = 0;
  const editor = createMapEditor({
    map: options.map ?? MAP,
    send: () => async (request) => {
      sent.push(request);
      return { ok: true, message: 'Listo.' };
    },
    writeMark: async (request, key) => {
      marks.push({ request, key });
      return options.refuseMark ?? null;
    },
    removeStreet: async (streetId) => {
      removed.push(streetId);
      return null;
    },
    drawStreet: (stageId) => drawn.push(stageId),
    reload: () => { reloads += 1; },
    newEntryId: () => `5f0c6a3e-8d2b-4c1a-9e7f-00000000000${++ids}`,
    onChange: (snapshot) => snapshots.push(snapshot),
  });
  const settle = async () => {
    for (let round = 0; round < 20; round += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { editor, marks, sent, removed, drawn, snapshots, settle, reloads: () => reloads };
}

describe('the bar', () => {
  it('offers the eight tools of the prototype, in its order', () => {
    expect(MAP_EDIT_TOOLS.map((tool) => tool.label)).toEqual(['Tramo', 'Giba', 'Buzón', 'Poste', 'Bocacalle', 'Sardinel', 'Etapa', 'Quitar']);
  });

  it('says what each tool wants, with the right article', () => {
    expect(mapEditHint(null, true)).toBe('Elige qué agregar o toca algo del mapa para verlo.');
    expect(mapEditHint('giba', true)).toBe('Toca el mapa donde está la giba, o usa tu punto azul.');
    expect(mapEditHint('buzon', true)).toBe('Toca el mapa donde está el buzón, o usa tu punto azul.');
    expect(mapEditHint('etapa', true)).toBe('Toca un tramo para pasarlo a:');
    expect(mapEditHint('etapa', false)).toBe(MAP_EDIT_TEXTS.noStages);
    expect(mapEditHint('quitar', true)).toBe('Toca la calle o el dibujo que ya no va en el proyecto.');
    expect(MAP_EDIT_TEXTS.added('bocacalle')).toBe('Bocacalle agregada · arriba puedes deshacer');
    expect(MAP_EDIT_TEXTS.added('poste')).toBe('Poste agregado · arriba puedes deshacer');
  });
});

describe('what a tap means for «Quitar»', () => {
  it('reaches about a finger, from the zoom', () => {
    expect(markReachM(undefined, -12)).toBe(15);
    expect(markReachM(20, -12)).toBe(4);
    expect(markReachM(17, -12)).toBeCloseTo(12.9, 0);
    expect(markReachM(5, -12)).toBe(60);
  });

  it('takes the mark under the finger before the street it sits on, else the street, else nothing', () => {
    expect(removeTargetAt(MAP, [GIBA], { lat: -12.00002, lng: -76.9995 }, 18)).toEqual({ kind: 'mark', id: GIBA_ID, phrase: 'la giba' });
    expect(removeTargetAt(MAP, [GIBA], onStreetA, 18)).toEqual({ kind: 'street', id: STREET_A, phrase: 'Av. Los Incas' });
    expect(removeTargetAt(MAP, [GIBA], offStreets, 18)).toBeNull();
  });

  it('names a mark of another kind by its note', () => {
    expect(markPhrase({ type: 'otro', note: 'Tubería expuesta' })).toBe('«Tubería expuesta»');
    expect(markPhrase({ type: 'buzon' })).toBe('el buzón');
  });

  it('brings a street or a mark back from «Borrados»', () => {
    expect(editRestoreRequest({ kind: 'mark', id: GIBA_ID, phrase: '' })).toEqual({ kind: 'work_restore', mark_id: GIBA_ID, forms: expect.any(Number) });
    expect(editRestoreRequest({ kind: 'street', id: STREET_A, phrase: '' })).toMatchObject({ kind: 'work_restore', street_id: STREET_A });
  });
});

describe('createMapEditor', () => {
  it('drops a mark where she taps, keyed by the entry id that IS its id at Portal, and undoes it', async () => {
    const { editor, marks, settle } = harness();
    editor.pick('giba');
    expect(editor.takesTaps()).toBe(true);
    editor.tap({ lat: -12.001, lng: -76.9993 });
    expect(marks[0]).toEqual({ key: marks[0]?.key, request: expect.objectContaining({ kind: 'work_mark', type: 'giba', point: { lat: -12.001, lng: -76.9993 }, entry_id: marks[0]?.key }) });
    expect(editor.snapshot()).toMatchObject({ notice: 'Giba agregada · arriba puedes deshacer', canUndo: true });
    editor.undo();
    await settle();
    expect(marks[1]?.request).toMatchObject({ kind: 'work_mark_delete', mark_id: marks[0]?.key });
    expect(editor.snapshot()).toMatchObject({ notice: 'Deshecho', canUndo: false });
  });

  it('leaves a refused mark out of «Deshacer» and says why', async () => {
    const { editor, settle } = harness({ refuseMark: 'Portal no aceptó la marca.' });
    editor.pick('poste');
    editor.tap({ lat: -12.001, lng: -76.9993 });
    await settle();
    expect(editor.snapshot()).toMatchObject({ error: 'Portal no aceptó la marca.', canUndo: false });
  });

  it('«En mi ubicación» waits for a close enough fix, then sends it with its spread', () => {
    const { editor, marks } = harness();
    editor.pick('buzon');
    editor.markHere(null);
    expect(editor.snapshot().error).toBe('Esperando el GPS…');
    editor.markHere({ lat: -12, lng: -76.9995, accuracyM: 80 });
    expect(editor.snapshot().error).toMatch(/±80 m/);
    editor.markHere({ lat: -12, lng: -76.9995, accuracyM: 6 });
    expect(marks[0]?.request).toMatchObject({ kind: 'work_mark', type: 'buzon', point: { lat: -12, lng: -76.9995, precision_m: 6 } });
  });

  it('«Quitar» asks first, takes the mark off, and «Deshacer» restores it', async () => {
    const { editor, marks, sent, settle, reloads } = harness();
    editor.pick('quitar');
    editor.tap({ lat: -12.00002, lng: -76.9995 }, 18);
    expect(editor.snapshot().asking).toEqual({ kind: 'mark', id: GIBA_ID, phrase: 'la giba' });
    expect(marks).toHaveLength(0);
    editor.confirmRemove();
    expect(marks[0]?.request).toMatchObject({ kind: 'work_mark_delete', mark_id: GIBA_ID });
    expect(editor.snapshot()).toMatchObject({ asking: null, notice: 'Se quitó la giba del proyecto · arriba puedes deshacer' });
    editor.undo();
    await settle();
    expect(sent).toEqual([expect.objectContaining({ kind: 'work_restore', mark_id: GIBA_ID })]);
    expect(reloads()).toBe(1);
  });

  it('«Quitar» on a street deletes it and «Cancelar» leaves it', async () => {
    const { editor, removed, sent, settle } = harness();
    editor.pick('quitar');
    editor.tap(onStreetA, 18);
    editor.cancelRemove();
    expect(removed).toEqual([]);
    editor.tap(onStreetA, 18);
    editor.confirmRemove();
    expect(removed).toEqual([STREET_A]);
    editor.undo();
    await settle();
    expect(sent[0]).toMatchObject({ kind: 'work_restore', street_id: STREET_A });
    editor.tap(offStreets, 18);
    expect(editor.snapshot().error).toBe(MAP_EDIT_TEXTS.offRemove);
  });

  it('«Tramo» opens the tramo editor with the stage in hand', () => {
    const { editor, drawn } = harness();
    editor.pick('calle');
    expect(drawn).toEqual([STAGE_1]);
    expect(editor.snapshot().tool).toBeNull();
    expect(editor.takesTaps()).toBe(false);
  });

  it('«Etapa» moves the tapped tramo to the stage, paints it, and undoes it', async () => {
    const { editor, sent, settle } = harness();
    editor.pick('etapa');
    editor.tap(offStreets);
    expect(editor.snapshot()).toMatchObject({ error: 'Toca sobre una calle de la obra.', canUndo: false });
    editor.tap(onStreetA);
    expect(editor.lines(MAP).map((line) => line.streetId)).toEqual([STREET_A]);
    await settle();
    expect(sent[0]).toMatchObject({ street_id: STREET_A, stage_id: STAGE_1 });
    // Portal's map comes back with the tramo in the stage; the undo goes against it.
    editor.mapChanged({ ...MAP, scopes: MAP.scopes.map((scope) => ({ ...scope, stageId: STAGE_1 })) });
    editor.undo();
    await settle();
    expect(sent).toHaveLength(2);
    expect(editor.snapshot().canUndo).toBe(false);
  });

  it('«+ Nueva etapa» creates the next one and picks it when Portal shows it', async () => {
    const { editor, sent, settle, reloads } = harness();
    editor.pick('etapa');
    editor.newStage();
    await settle();
    expect(sent[0]).toMatchObject({ kind: 'work_stage', name: 'Etapa 2' });
    expect(editor.snapshot().notice).toBe('Etapa 2 creada · ya está en la fila de etapas');
    expect(reloads()).toBe(1);
    editor.mapChanged({ ...MAP, stages: [...MAP.stages, { id: STAGE_2, name: 'Etapa 2' }] });
    expect(editor.snapshot().stageId).toBe(STAGE_2);
  });

  it('a second tap on the tool in hand puts it down', () => {
    const { editor } = harness();
    editor.pick('sardinel');
    editor.pick('sardinel');
    expect(editor.snapshot().tool).toBeNull();
    expect(editor.takesTaps()).toBe(false);
  });
});
