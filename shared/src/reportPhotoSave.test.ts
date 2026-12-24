import { describe, expect, it } from 'vitest';
import { docOf } from './reportQueue.fixture';
import { fieldDocumentOf } from './fieldDocument';
import {
  pendingReportCopies,
  REPORT_PHOTO_NO_PHOTOS,
  REPORT_PHOTOS_MAX,
  reportCopiesOf,
  reportCopyChip,
  reportCopyLabel,
  reportPhotoButton,
  reportPhotoChoiceOf,
  reportPhotoFacts,
  reportPhotoOffer,
  reportPhotoPlan,
  reportPhotoRemovalOf,
  reportPhotoRequestOf,
  reportPhotoRowLine,
  reportPhotoPickReport,
  reportPhotoSheetOf,
  reportPhotoStart,
  watchReportTargets,
  reportPhotoTargetOf,
  reportPhotoTargetsOf,
  reportPhotoTramoProblem,
  reportTypeCodeOf,
  withoutReportCopy,
  type ReportCopy,
  type ReportPhotoTarget,
} from './reportPhotoSave';
import type { ServiceReport } from './serviceDetail';

/** «Agregar al informe» from the client's chat (José 23/12, prototype «foto del chat al informe»). */
const draft = { label: 'Borrador', tone: 'warn' as const };
const report = (id: string, typeLabel: string, over: Partial<ServiceReport> = {}): ServiceReport => ({ id, title: `${typeLabel} 22/12`, typeLabel, date: '2026-12-22', status: draft, ...over });
const imprimacion = report('r1', 'Control de imprimación');
const photo = (seq: number, over: Record<string, unknown> = {}) => ({ seq, kind: 'image', at: '2026-12-22T14:12:00.000Z', media: { mediaId: `m${seq}`, mime: 'image/jpeg', stamped: true }, ...over });
const copy = (over: Partial<ReportCopy> = {}): ReportCopy => ({ serviceId: 's1', reportId: 'r1', tramoId: 't1', label: 'Control de imprimación › Tramo 1', status: 'done', by: 'u1', at: '2026-12-22T14:20:00.000Z', photoId: 'f9', ...over });
const NOW = Date.parse('2026-12-22T14:30:00.000Z');
const photoForms = { fotos: { type: 'object', properties: { foto: { type: 'string', 'x-input': 'photo' } } } };
/** A report whose photos live in rows, with those template entries. */
const rowsDocument = (type: string, entries: object[]) => fieldDocumentOf({ id: 'rx', type, title: type, status: 'draft', forms: photoForms, sections: [{ id: 'rows', kind: 'repeat', title: 'Filas', itemTitle: 'Unidad', template: entries, items: [{ id: 'd1', title: 'Unidad 1', sections: [] }] }], publish: {} })!;

describe('which messages the report takes', () => {
  it('photos are offered and addable; a video in the selection keeps the icon but turns it off, with why', () => {
    expect(reportPhotoOffer([photo(1), photo(2)])).toEqual({ offered: true, addable: true });
    expect(reportPhotoOffer([photo(1), { seq: 2, kind: 'video', media: { mediaId: 'v', mime: 'video/mp4' } }])).toEqual({ offered: true, addable: false, reason: 'Los videos no van al informe: solo fotos' });
  });

  it('a text, a deleted photo, a sticker or nothing chosen is not offered at all', () => {
    expect(reportPhotoOffer([{ seq: 1, kind: 'text' }]).offered).toBe(false);
    expect(reportPhotoOffer([photo(1, { deletedAt: '2026-12-22T15:00:00.000Z' })]).offered).toBe(false);
    expect(reportPhotoOffer([photo(1, { media: { mediaId: 'g', mime: 'image/webp', animated: true } })]).offered).toBe(false);
    expect(reportPhotoOffer([]).offered).toBe(false);
  });
});

describe('the reports the sheet lists', () => {
  it('knows a report\'s type code by its label', () => {
    expect(reportTypeCodeOf(imprimacion)).toBe('CTL-IMP');
    expect(reportTypeCodeOf(report('r2', 'Área adicional'))).toBe('IAA');
    expect(reportTypeCodeOf({ title: 'Registro de observaciones 3' })).toBe('REG-OBS');
    expect(reportTypeCodeOf({ title: 'Algo nuevo' })).toBeUndefined();
  });

  it('a CTL-IMP takes photos by tramo, and counts the ones it already has', () => {
    const target = reportPhotoTargetOf(imprimacion, { document: docOf('r1', [{ id: 't1', photos: 2 }, { id: 't2', photos: 3 }]) });
    expect(target).toEqual({ id: 'r1', type: 'CTL-IMP', title: 'Control de imprimación', day: '2026-12-22', photos: 5, tramos: [{ id: 't1', title: 'Tramo 1' }, { id: 't2', title: 'Tramo 2' }], tool: 'agregar_foto_de_informe' });
  });

  it('every draft is listed: an area or an observation report, off with its reason; a published one is left out', () => {
    const targets = reportPhotoTargetsOf([imprimacion, report('r2', 'Área adicional'), report('r3', 'Registro de observaciones'), report('r4', 'Control de pista', { status: { label: 'Publicado', tone: 'ok' } })], { r1: { document: docOf('r1', [{ id: 't1', photos: 0 }]) } });
    expect(targets.map((one) => [one.id, one.blocked ?? null])).toEqual([['r1', null], ['r2', REPORT_PHOTO_NO_PHOTOS], ['r3', REPORT_PHOTO_NO_PHOTOS]]);
  });

  it('a report whose document did not come says so; one with no tramo yet asks for one first', () => {
    expect(reportPhotoTargetOf(imprimacion, { failed: 'No se pudo abrir el informe' }).blocked).toBe('No se pudo abrir el informe');
    expect(reportPhotoTargetOf(imprimacion, { document: docOf('r1', []) }).blocked).toBe('Aún no tiene tramos: agrega uno en el informe.');
  });

  it('no tool works without a row (Portal 23/12): a top-level photo section is off', () => {
    const document = fieldDocumentOf({ id: 'r5', type: 'RCP-CAM', title: 'Recepción de campo', status: 'draft', forms: photoForms, sections: [{ id: 'panel', title: 'Panel', form: 'fotos', tool: 'agregar_foto_de_parte', state: 'empty', values: { fotos: [{ id: 'a', url: 'https://x/a.jpg' }] } }], publish: {} })!;
    expect(reportPhotoTargetOf(report('r5', 'Recepción de campo'), { document })).toMatchObject({ photos: 1, blocked: REPORT_PHOTO_NO_PHOTOS });
  });

  it('a CTL-PIS unit takes the chat photo as its extra one, without a kind', () => {
    const target = reportPhotoTargetOf(report('r6', 'Control de pista'), { document: rowsDocument('CTL-PIS', [{ id: 'foto-ingreso', title: 'Foto de ingreso', form: 'fotos', tool: 'agregar_foto_de_informe', photoKind: 'ingreso' }]) });
    expect(target).toMatchObject({ type: 'CTL-PIS', tool: 'agregar_foto_adicional', tramos: [{ id: 'd1', title: 'Unidad 1' }] });
    expect(target.kinds).toBeUndefined();
  });

  it('a FRE-PAV tramo asks its moment, from the template; APR-ADI takes none yet', () => {
    const entries = [{ id: 'foto-antes', title: 'Foto antes', form: 'fotos', tool: 'agregar_foto_de_parte', photoKind: 'ANTES' }, { id: 'foto-durante', title: 'Foto durante', form: 'fotos', tool: 'agregar_foto_de_parte', photoKind: 'DURANTE' }];
    const target = reportPhotoTargetOf(report('r7', 'Fresado de pavimento'), { document: rowsDocument('FRE-PAV', entries) });
    expect(target).toMatchObject({ tool: 'agregar_foto_de_parte', kinds: [{ id: 'ANTES', title: 'Foto antes' }, { id: 'DURANTE', title: 'Foto durante' }] });
    expect(reportPhotoTramoProblem(target, 'd1', 'DURANTE')).toBeNull();
    expect(reportPhotoTramoProblem(target, 'd1')).toBe('Elige el momento de la foto.');
    expect(reportPhotoTramoProblem(target, 'd9', 'DURANTE')).toBe('Ese tramo no está en el informe.');
    expect(reportCopyLabel(target, 'd1', 'DURANTE')).toBe('Fresado de pavimento › Unidad 1 · Foto durante');
    expect(reportPhotoTargetOf(report('r8', 'Aprobación de adicional'), { document: rowsDocument('APR-ADI', entries) }).blocked).toBe(REPORT_PHOTO_NO_PHOTOS);
  });
});

const target: ReportPhotoTarget = { id: 'r1', type: 'CTL-IMP', title: 'Control de imprimación', photos: 18, tramos: [{ id: 't1', title: 'Tramo 1', summary: '0+000 a 0+050' }, { id: 't2', title: 'Tramo 2' }] };

describe('a row of the sheet', () => {
  it('its day, its state and how many photos it has; an off one says why', () => {
    expect(reportPhotoRowLine({ ...target, day: '2026-12-22' })).toBe('22 dic · Borrador · 18 de 20 fotos');
    expect(reportPhotoRowLine({ ...target, day: '2026-12-02', blocked: REPORT_PHOTO_NO_PHOTOS })).toBe('2 dic · Todavía no recibe fotos del chat');
  });
});

describe('where the sheet opens', () => {
  it('the last report and tramo used here; else the first that takes photos, with its only tramo', () => {
    const blocked = { ...target, id: 'r0', blocked: REPORT_PHOTO_NO_PHOTOS };
    expect(reportPhotoChoiceOf([blocked, target], { reportId: 'r1', tramoId: 't2' })).toEqual({ reportId: 'r1', tramoId: 't2' });
    expect(reportPhotoChoiceOf([blocked, target], null)).toEqual({ reportId: 'r1', tramoId: null });
    expect(reportPhotoChoiceOf([{ ...target, tramos: [{ id: 't1', title: 'Tramo 1' }] }], { reportId: 'otro' })).toEqual({ reportId: 'r1', tramoId: 't1' });
    expect(reportPhotoChoiceOf([blocked], null)).toBeNull();
  });
});

describe('the sheet\'s state', () => {
  it('starts on the remembered report, picks another with its only tramo, and draws its Cta', () => {
    const lone = { ...target, id: 'r2', tramos: [{ id: 'u1', title: 'Unidad 1' }] };
    expect(reportPhotoStart([target, lone], { reportId: 'r1', tramoId: 't2' })).toEqual({ reportId: 'r1', tramoId: 't2', photoKind: null });
    const pick = reportPhotoPickReport([target, lone], { reportId: 'r1', tramoId: 't2' }, 'r2');
    expect(pick).toEqual({ reportId: 'r2', tramoId: 'u1', photoKind: null });
    expect(reportPhotoSheetOf([target, lone], pick, [{ seq: 1, at: '2026-12-22T14:12:00.000Z', media: { stamped: true } }], NOW).button).toEqual({ label: 'Agregar la foto a la Unidad 1', disabled: false });
    expect(reportPhotoSheetOf([target], { reportId: null, tramoId: null, photoKind: null }, [], NOW).button).toBeNull();
  });

  it('a read that lands after the sheet moved on is dropped', async () => {
    const said: (string | null)[] = [];
    const stop = watchReportTargets(async () => 'filas', (answer) => said.push(answer));
    stop();
    await Promise.resolve();
    expect(said).toEqual([null]);
  });
});

describe('what an add does', () => {
  it('a photo already in that report and tramo is not repeated; one in another tramo goes', () => {
    const plan = reportPhotoPlan({ target, tramoId: 't1', items: [{ seq: 1, reportCopies: [copy()] }, { seq: 2, reportCopies: [copy({ tramoId: 't2' })] }, { seq: 3 }], now: NOW });
    expect(plan).toEqual({ fresh: [2, 3], repeated: 1, room: 2, over: false, needsTramo: false, needsKind: false });
  });

  it('a «saving» cut by a restart goes again; the tramo is required; past 20 it does not fit', () => {
    const stale = copy({ status: 'saving', at: '2026-12-22T13:00:00.000Z' });
    expect(reportPhotoPlan({ target, tramoId: 't1', items: [{ seq: 1, reportCopies: [stale] }], now: NOW }).fresh).toEqual([1]);
    expect(reportPhotoPlan({ target, tramoId: null, items: [{ seq: 1 }], now: NOW }).needsTramo).toBe(true);
    expect(reportPhotoPlan({ target, tramoId: 't1', items: [{ seq: 1 }, { seq: 2 }, { seq: 3 }], now: NOW })).toMatchObject({ over: true, room: REPORT_PHOTOS_MAX - 18 });
  });

  it('the button names the tramo, or says why it cannot', () => {
    const plan = (tramoId: string | null, seqs: number[]) => reportPhotoPlan({ target, tramoId, items: seqs.map((seq) => ({ seq })), now: NOW });
    expect(reportPhotoButton(target, 't1', plan('t1', [1, 2]))).toEqual({ label: 'Agregar 2 fotos al Tramo 1', disabled: false });
    const moments = { ...target, kinds: [{ id: 'ANTES', title: 'Foto antes' }] };
    expect(reportPhotoButton(moments, 't1', reportPhotoPlan({ target: moments, tramoId: 't1', items: [{ seq: 1 }], now: NOW }))).toEqual({ label: 'Agregar la foto al Tramo 1', disabled: true, why: 'Elige el momento de la foto.' });
    expect(reportPhotoButton(moments, 't1', reportPhotoPlan({ target: moments, tramoId: 't1', photoKind: 'ANTES', items: [{ seq: 1 }], now: NOW }))).toEqual({ label: 'Agregar la foto al Tramo 1', disabled: false });
    expect(reportPhotoButton(target, null, plan(null, [1]))).toEqual({ label: 'Agregar la foto al informe', disabled: true, why: 'Elige el tramo de la foto.' });
    expect(reportPhotoButton(target, 't1', plan('t1', [1, 2, 3]))).toEqual({ label: 'Agregar 3 fotos al Tramo 1', disabled: true, why: 'Quita 1 de la selección.' });
    expect(reportPhotoButton(target, 't1', reportPhotoPlan({ target, tramoId: 't1', items: [{ seq: 1, reportCopies: [copy()] }], now: NOW }))).toEqual({ label: 'Ya están en el informe', disabled: true });
  });

  it('the facts: the hour sent, the stamp, what repeats and what fits', () => {
    const full = { ...target, photos: 19 };
    const facts = reportPhotoFacts({ items: [{ at: '2026-12-22T14:12:00.000Z', stamped: true }, { at: '2026-12-22T14:13:00.000Z', stamped: false }, { at: '2026-12-22T14:31:00.000Z', stamped: true }], plan: reportPhotoPlan({ target: full, tramoId: 't1', items: [{ seq: 1, reportCopies: [copy()] }, { seq: 2 }, { seq: 3 }], now: NOW }), target: full });
    expect(facts.map((one) => one.text)).toEqual([
      'Van con la hora en que se mandaron al chat (09:12 a 09:31) y su GPS.',
      '1 sin sello: Portal le pone fecha, hora y lugar; las demás van tal cual.',
      '1 ya está aquí: no se repite.',
      'Este informe tiene 19 de 20 fotos: caben 1.',
    ]);
    expect(facts.map((one) => one.tone)).toEqual(['info', 'info', 'warn', 'warn']);
  });
});

describe('the request and the copies', () => {
  it('takes the contract and refuses anything off it', () => {
    expect(reportPhotoRequestOf({ serviceId: 's1', reportId: 'r1', type: 'CTL-IMP', tramoId: 't1', seqs: [3, 4], description: ' Bandeja 2 ', key: 'k1' })).toEqual({ serviceId: 's1', reportId: 'r1', type: 'CTL-IMP', tramoId: 't1', seqs: [3, 4], description: 'Bandeja 2', key: 'k1' });
    expect(reportPhotoRequestOf({ serviceId: 's1', reportId: 'r1', type: 'FRE-PAV', tramoId: 't1', seqs: [3], photoKind: 'DURANTE' })?.photoKind).toBe('DURANTE');
    expect(reportPhotoRequestOf({ serviceId: 's1', reportId: 'r1', type: 'CTL-IMP', tramoId: 't1', seqs: [] })).toBeNull();
    expect(reportPhotoRequestOf({ serviceId: 's1', reportId: 'r1', type: 'CTL-IMP', tramoId: '', seqs: [1] })).toBeNull();
    expect(reportPhotoRequestOf({ serviceId: 's1', reportId: 'r1', type: 'CTL-IMP', tramoId: 't1', seqs: [1], description: 'x'.repeat(201) })).toBeNull();
    expect(reportPhotoRemovalOf({ serviceId: 's1', reportId: 'r1', tramoId: 't1', seqs: [3] })).toEqual({ serviceId: 's1', reportId: 'r1', tramoId: 't1', seqs: [3] });
  });

  it('the stored list is checked one by one', () => {
    expect(reportCopiesOf([copy(), { reportId: 'x' }, null])).toEqual([copy()]);
    expect(reportCopiesOf('nada')).toEqual([]);
  });

  it('paints «saving» or «en cola» at once, replacing only the same report and tramo', () => {
    const request = { serviceId: 's1', reportId: 'r1', type: 'CTL-IMP', tramoId: 't1', seqs: [3] };
    const other = copy({ reportId: 'r2', label: 'Control de pista' });
    const painted = pendingReportCopies({ request, label: 'Control de imprimación › Tramo 1', previous: { 3: [other, copy({ status: 'failed', photoId: undefined })] }, by: 'u1', status: 'queued', at: '2026-12-22T14:30:00.000Z' });
    expect(painted).toEqual([{ seq: 3, reportCopies: [other, { serviceId: 's1', reportId: 'r1', tramoId: 't1', label: 'Control de imprimación › Tramo 1', status: 'queued', by: 'u1', at: '2026-12-22T14:30:00.000Z' }] }]);
    expect(withoutReportCopy(painted[0]!.reportCopies, 'r1', 't1')).toEqual([other]);
  });

  it('the label names the report and the tramo', () => {
    expect(reportCopyLabel(target, 't2')).toBe('Control de imprimación › Tramo 2');
    expect(reportCopyLabel(target, 'otro')).toBe('Control de imprimación');
  });
});

describe('the chip under the bubble', () => {
  it('one place for all: its label and how it goes', () => {
    expect(reportCopyChip([[copy()], [copy({ status: 'saving', at: '2026-12-22T14:29:00.000Z' })]], 2, NOW)).toMatchObject({ label: 'Control de imprimación › Tramo 1', state: 'saving' });
    expect(reportCopyChip([[copy({ status: 'queued' })]], 1, NOW)).toMatchObject({ label: 'En cola · Control de imprimación › Tramo 1', state: 'queued' });
  });

  it('part of an album, or two places: how many are in reports; a failure says to tap', () => {
    expect(reportCopyChip([[copy()], undefined, undefined], 3, NOW)?.label).toBe('1 de 3 en informes');
    expect(reportCopyChip([[copy(), copy({ reportId: 'r2' })]], 1, NOW)?.label).toBe('En 2 informes');
    expect(reportCopyChip([[copy({ status: 'failed', message: 'Ese tramo no está en el informe.' })]], 1, NOW)).toMatchObject({ state: 'failed', label: 'No se agregó al informe · Toca para ver' });
    expect(reportCopyChip([undefined, []], 2, NOW)).toBeNull();
  });
});
