import { describe, expect, it } from 'vitest';
import { fieldDocumentOf, type FieldDocument, type RepeatItem, type RepeatSection } from './fieldDocument';
import { reportFormAnswer } from './reportSaves';
import { waitingLayoutOf, ARRIVED_LABEL, arrivalHourOf, arrivalKeyOf, extraPhotosOf, EXTRA_PHOTOS_MAX, dataSectionOf, isUnitsRepeat, isUnitsReportType, unitsSectionOf, photoSlotsOf, placementOf, unitBadgeOf, unitCountsLine, unitGroupsOf, unitLineOf, unitStateOf, unitTitleOf } from './reportUnits';

/** The units of a control de pista as Portal lists them (06/11): rows by arrival, then the dispatches not here yet. */
const form = (name: string) => ({ type: 'object', properties: { [name]: { type: 'string', title: name } } });
const photoEntry = (kind: string) => ({ id: `foto-${kind}`, title: `Foto de ${kind}`, required: true, form: 'fotos', tool: 'agregar_foto_de_informe', photoKind: kind, requireLocation: true });
const photo = (url: string) => ({ id: url, url: `https://x/${url}.jpg` });
const unit = (id: string, title: string, summary: string[], sections: unknown[]) => ({ id, title, summary, results: [], sections });
const body = {
  id: 'r1', type: 'CTL-PIS', title: 'Control de pista', status: 'draft',
  forms: { general: form('pedido'), unidad: form('horaLlegada'), fotos: { type: 'object', properties: { foto: { type: 'string', title: 'Foto', 'x-input': 'photo' } } } },
  sections: [
    { id: 'general', title: 'Datos generales', required: true, state: 'done', summary: [], results: [], form: 'general', values: {} },
    {
      id: 'unidades', kind: 'repeat', results: [], title: 'Unidades', required: true, state: 'partial', summary: [], itemTitle: 'Unidad', addLabel: '', min: 1,
      template: [{ id: 'datos', title: 'Datos', required: true, form: 'unidad' }, photoEntry('ingreso'), photoEntry('temperatura'), photoEntry('vacia'), photoEntry('escantillon')],
      items: [
        unit('d1', 'Unidad 1 · QAP-101', ['Terminó 09:12', 'Guía G1 · 15 m³'], [{ id: 'datos', state: 'done', values: {} }, { id: 'foto-ingreso', state: 'done', values: { fotos: [photo('a')] } }, { id: 'foto-temperatura', state: 'done', values: { fotos: [photo('b')] } }, { id: 'foto-vacia', state: 'done', values: { fotos: [photo('c')] } }, { id: 'foto-escantillon', state: 'done', values: { fotos: [photo('d')] } }]),
        unit('d2', 'Unidad 2 · QAP-102', ['Guía G2 · 15 m³'], [{ id: 'datos', state: 'done', values: { horaLlegada: '07:30' } }, { id: 'foto-ingreso', state: 'empty', values: { fotos: [photo('e')] } }]),
        unit('d3', 'QAP-103', ['Salió 07:10 · 15 m³ · Guía G3'], []),
      ],
    },
  ],
  publish: { label: 'Publicar informe', missing: [] },
};
const units = (): RepeatSection => fieldDocumentOf(body)!.sections[1] as RepeatSection;
const itemOf = (id: string): RepeatItem => units().items.find((one) => one.id === id)!;

describe('the units of a control de pista', () => {
  it('is a repeat nobody adds to, with photos by kind; the tramos of an imprimación are not', () => {
    expect(isUnitsRepeat(units())).toBe(true);
    expect(isUnitsRepeat({ ...units(), canAdd: true })).toBe(false);
    expect(isUnitsRepeat({ ...units(), template: [units().template[0]!] })).toBe(false);
  });

  it('a unit left the plant, is working, or finished once Portal writes «Terminó»; the «vacía» photo alone does not close it (E2E 28/11)', () => {
    expect(unitStateOf(itemOf('d3'))).toBe('waiting');
    expect(unitStateOf(itemOf('d2'))).toBe('working');
    expect(unitStateOf(itemOf('d1'))).toBe('finished');
    const pending = { ...itemOf('d2'), sections: itemOf('d2').sections.map((one) => (one.id === 'foto-vacia' ? { ...one, values: { fotos: [photo('p')] } } : one)) };
    expect(unitStateOf(pending)).toBe('working');
  });

  /** José 06/11, a pedido of 12: the arrival order depends on nothing, so the pending ones are only listed. */
  it('groups by what each one needs: on site, to tap when it arrives, at the plant, and finished', () => {
    // Arrange
    const atPlant = { ...itemOf('d3'), id: 'd4', title: 'QAP-104', summary: ['En planta'] };
    // Act
    const groups = unitGroupsOf({ ...units(), items: [...units().items, atPlant] });
    // Assert
    expect(groups.onSite.map((one) => one.id)).toEqual(['d2']);
    expect(groups.waiting.map((one) => one.id)).toEqual(['d3']);
    expect(groups.atPlant.map((one) => one.id)).toEqual(['d4']);
    expect(groups.finished.map((one) => one.id)).toEqual(['d1']);
    expect(ARRIVED_LABEL).toBe('Llegó');
  });

  it('a unit at the plant is not a unit to tap, and anything else stays as it was', () => {
    expect(unitStateOf({ ...itemOf('d3'), summary: ['En planta'] })).toBe('atPlant');
    expect(unitStateOf({ ...itemOf('d3'), summary: ['Salió 07:10 · En planta nueva'] })).toBe('waiting');
  });

  it('a unit Portal closed with another photo missing stays on site, where the person sees it', () => {
    // Arrange
    const missing = { ...itemOf('d1'), sections: itemOf('d1').sections.map((one) => (one.id === 'foto-escantillon' ? { ...one, state: 'empty' as const, values: {} } : one)) };
    // Act
    const groups = unitGroupsOf({ ...units(), items: [missing] });
    // Assert
    expect(unitStateOf(missing)).toBe('finished');
    expect(groups.onSite.map((one) => one.id)).toEqual(['d1']);
    expect(groups.finished).toEqual([]);
  });

  it('counts each group in one line, without the empty ones', () => {
    const [one, two] = [itemOf('d1'), itemOf('d2')];
    expect(unitCountsLine({ onSite: [one, two], waiting: [one], atPlant: [], finished: [one] })).toBe('2 en pista · 1 por llegar · 1 terminó');
    expect(unitCountsLine({ onSite: [], waiting: [], atPlant: [one], finished: [one, two] })).toBe('1 en planta · 2 terminaron');
    expect(unitCountsLine({ onSite: [], waiting: [], atPlant: [], finished: [] })).toBe('');
  });

  it('reads the kicker and the plate from the title, and the pill from the state or Portal\'s «Terminó»', () => {
    expect(unitTitleOf({ title: 'Unidad 1 · QAP-101' })).toEqual({ kicker: 'Unidad 1', plate: 'QAP-101' });
    expect(unitTitleOf({ title: 'QAP-103' })).toEqual({ kicker: null, plate: 'QAP-103' });
    expect(unitBadgeOf(itemOf('d1'))).toEqual({ label: 'Terminó 09:12', tone: 'ok' });
    expect(unitBadgeOf(itemOf('d2'))).toEqual({ label: 'En pista', tone: 'warn' });
    expect(unitBadgeOf(itemOf('d3'))).toEqual({ label: 'Por llegar', tone: 'neutral' });
    expect(unitBadgeOf({ ...itemOf('d1'), summary: [] })).toEqual({ label: 'En pista', tone: 'warn' });
    expect(unitBadgeOf({ ...itemOf('d1'), summary: [], albumSentAt: '2026-11-28T19:25:16.640Z' })).toEqual({ label: 'Terminó', tone: 'ok' });
    expect(unitLineOf(itemOf('d1'))).toBe('Guía G1 · 15 m³');
  });

  it('a closed unit says its placement apart from its line (José 18/11)', () => {
    // Arrange
    const closed = { ...itemOf('d1'), summary: ['Colocación N° 2', 'Terminó 09:12', 'Guía G1 · 15 m³'] };
    // Act + Assert
    expect(placementOf(closed)).toBe('Colocación N° 2');
    expect(unitLineOf(closed)).toBe('Guía G1 · 15 m³');
    expect(unitBadgeOf(closed)).toEqual({ label: 'Terminó 09:12', tone: 'ok' });
    expect(placementOf(itemOf('d2'))).toBeNull();
  });

  it('one slot per photo kind in the template\'s order, with its last photo; the data section is the one without a tool', () => {
    const slots = photoSlotsOf(itemOf('d2'));
    expect(slots.map((slot) => [slot.section.photoKind, slot.done, slot.photo?.url ?? null])).toEqual([['ingreso', true, 'https://x/e.jpg'], ['temperatura', false, null], ['vacia', false, null], ['escantillon', false, null]]);
    expect(dataSectionOf(itemOf('d2'))?.id).toBe('datos');
    expect(photoSlotsOf(itemOf('d3'))).toHaveLength(4);
  });
});

/** E2E 06/11: «Llegó» tapped at 12:22 opened with 12:13, the hour of the last draft; with no signal it would be hours old. */
/** José 07/11, asked by the engineer Jeremy: extra photos per unit, optional, besides the four fixed ones. */
describe('which reports list units (José 30/11: «Unidades» beside Portal\'s editor)', () => {
  it('only a control de pista; an unknown row does not', () => {
    expect(isUnitsReportType('CTL-PIS')).toBe(true);
    expect(isUnitsReportType('CTL-IMP')).toBe(false);
    expect(isUnitsReportType(null)).toBe(false);
  });

  it('unitsSectionOf finds the units repeat, and nothing in a document without one', () => {
    // Arrange
    const document = fieldDocumentOf(body);
    // Act / Assert
    expect(unitsSectionOf(document)?.id).toBe('unidades');
    expect(unitsSectionOf({ ...document!, sections: document!.sections.slice(0, 1) })).toBeUndefined();
    expect(unitsSectionOf(null)).toBeUndefined();
  });
});

describe('the extra photos of a unit', () => {
  const extraEntry = { ...photoEntry('adicional'), required: false, tool: 'agregar_foto_adicional' };
  const extraUnit = (count: number) => {
    const shots = Array.from({ length: count }, (_, index) => ({ id: `x${index}`, url: `https://x/x${index}.jpg`, hora: '08:0' + (index % 10) }));
    const [general, repeat] = body.sections as [unknown, Record<string, unknown>];
    const items = [unit('d1', 'Unidad 1 · QAP-101', ['Terminó 09:12'], [{ id: 'datos', state: 'done', values: {} }, ...['ingreso', 'temperatura', 'vacia', 'escantillon'].map((kind) => ({ id: `foto-${kind}`, state: 'done', values: { fotos: [photo(kind)] } })), { id: 'foto-adicional', state: count ? 'done' : 'empty', values: { fotos: shots } }])];
    const repeatSection = fieldDocumentOf({ ...body, sections: [general, { ...repeat, template: [...(repeat.template as unknown[]), extraEntry], items }] })!.sections[1] as RepeatSection;
    return { repeatSection, item: repeatSection.items[0]! };
  };

  it('are not one of the fixed slots, and an empty strip does not hold a finished unit back', () => {
    const { repeatSection, item } = extraUnit(0);
    expect(photoSlotsOf(item).map((slot) => slot.section.id)).toEqual(['foto-ingreso', 'foto-temperatura', 'foto-vacia', 'foto-escantillon']);
    expect(unitGroupsOf(repeatSection).finished.map((one) => one.id)).toEqual(['d1']);
  });

  it('list their photos with the hour, and stop offering more at the top', () => {
    expect(extraPhotosOf(extraUnit(3).item)).toMatchObject({ full: false, photos: [{ hour: '08:00' }, { hour: '08:01' }, { hour: '08:02' }] });
    expect(extraPhotosOf(extraUnit(EXTRA_PHOTOS_MAX).item)?.full).toBe(true);
  });

  it('is nothing for a template without them', () => {
    expect(extraPhotosOf(itemOf('d1'))).toBeNull();
  });
});

/** José 07/11: «primero tomar la foto de ingreso»; the data comes after, with the hour of that photo. */
describe('what «Llegó» opens', () => {
  it('is the ingreso photo of a unit not here yet', () => {
    expect(unitStateOf(itemOf('d3'))).toBe('waiting');
    expect(arrivalKeyOf(itemOf('d3'))).toBe('foto-ingreso');
  });

  it('falls back to the data when the template has no photos', () => {
    const noPhotos = { ...itemOf('d2'), sections: itemOf('d2').sections.filter((one) => !one.photoKind) };
    expect(arrivalKeyOf(noPhotos)).toBe('datos');
  });
});

describe('the hour of «Llegó»', () => {
  const noon = new Date(2026, 10, 6, 12, 22).toISOString();
  const timeForm = { type: 'object', properties: { horaLlegada: { type: 'string', format: 'time', title: 'Hora de llegada' }, horaInicio: { type: 'string', format: 'time', title: 'Inicio' } }, required: ['horaLlegada'] };
  const waiting = (values: Record<string, string>): FieldDocument => {
    const [general, repeat] = body.sections;
    const items = [unit('d9', 'QAP-109', ['Salió 07:10'], [{ id: 'datos', state: 'empty', values }])];
    return fieldDocumentOf({ ...body, forms: { ...body.forms, unidad: timeForm }, sections: [general, { ...repeat, items }] })!;
  };
  const path = { sectionId: 'unidades', itemId: 'd9', key: 'datos' };
  const propertiesOf = (document: FieldDocument, hour?: string) => {
    const answer = reportFormAnswer(document, path, { arrivalHour: hour });
    return answer?.response.responseType === 'form' ? answer.response.form.schema.properties : undefined;
  };

  it('is the phone\'s clock for a unit with nothing written', () => {
    expect(arrivalHourOf(waiting({}), path, noon)).toBe('12:22');
  });

  it('pads the hour as the form reads it', () => {
    expect(arrivalHourOf(waiting({}), path, new Date(2026, 10, 6, 7, 5).toISOString())).toBe('07:05');
  });

  it('a truck the plant still shows there takes the hour of the tap too (José 06/11)', () => {
    // Arrange
    const document = waiting({});
    const repeat = document.sections.find((one) => one.id === 'unidades');
    if (repeat?.kind === 'repeat') repeat.items.forEach((item) => { if (item.id === path.itemId) item.summary = ['En planta']; });
    // Act and assert
    expect(arrivalHourOf(document, path, noon)).toBe('12:22');
  });

  const withIngreso = (hour: string | undefined): FieldDocument => {
    const [general, repeat] = body.sections;
    const shot = { id: 'p1', url: 'https://x/p1.jpg', ...(hour === undefined ? { pending: true } : { hora: hour }) };
    const items = [unit('d9', 'QAP-109', [], [{ id: 'datos', state: 'empty', values: {} }, { id: 'foto-ingreso', state: 'empty', values: { fotos: [shot] } }])];
    return fieldDocumentOf({ ...body, forms: { ...body.forms, unidad: timeForm }, sections: [general, { ...repeat, items }] })!;
  };

  it('is the hour of the ingreso photo once it was taken (José 07/11)', () => {
    expect(arrivalHourOf(withIngreso('07:48'), path, noon)).toBe('07:48');
  });

  it('is the clock while that photo is still on the phone', () => {
    expect(arrivalHourOf(withIngreso(undefined), path, noon)).toBe('12:22');
    expect(arrivalHourOf(withIngreso('7.48 am'), path, noon)).toBe('12:22');
  });

  it('leaves alone a unit already on site, a photo and anything outside a unit', () => {
    expect(arrivalHourOf(fieldDocumentOf(body)!, { sectionId: 'unidades', itemId: 'd2', key: 'datos' }, noon)).toBeUndefined();
    expect(arrivalHourOf(fieldDocumentOf(body)!, { sectionId: 'unidades', itemId: 'd2', key: 'foto-ingreso' }, noon)).toBeUndefined();
    expect(arrivalHourOf(fieldDocumentOf(body)!, { sectionId: 'general', itemId: null, key: 'general' }, noon)).toBeUndefined();
  });

  it('fills only the required hour, and the optional ones stay to be chosen', () => {
    const properties = propertiesOf(waiting({}), '12:22');
    expect(properties?.horaLlegada).toMatchObject({ default: '12:22' });
    expect(properties?.horaInicio).not.toHaveProperty('default');
  });

  it('the hour the driver marked stays: Portal sends it and the clock does not replace it', () => {
    expect(propertiesOf(waiting({ horaLlegada: '11:58' }), '12:22')?.horaLlegada).toMatchObject({ default: '11:58' });
  });
});

describe('waitingLayoutOf (with several units on site the rows fell two screens down)', () => {
  const groupsWith = (onSite: number, waiting: number) => ({ onSite: Array.from({ length: onSite }), waiting: Array.from({ length: waiting }) });

  it('one unit on site leaves the rows in sight', () => {
    expect(waitingLayoutOf(groupsWith(1, 6))).toBe('rows');
  });

  it('from two on site the plates go in a strip on top', () => {
    expect(waitingLayoutOf(groupsWith(2, 6))).toBe('strip');
  });

  it('nobody on the way needs no strip', () => {
    expect(waitingLayoutOf(groupsWith(4, 0))).toBe('rows');
  });
});


describe('a «Todavía falta» line opens what it names (José 09/11: Jeremy never found the escantillón in cm)', () => {
  it('«Unidad 2 AXN780: falta escantillón» opens the data of unit 2; a line without a unit opens nothing', async () => {
    // Arrange
    const { blockerPathOf } = await import('./reportUnits.js');
    const section = { kind: 'repeat', id: 'tramos', items: [
      { id: 'd1', title: 'Unidad 1 · QAP-101', sections: [{ id: 'datos', state: 'done' }] },
      { id: 'd2', title: 'Unidad 2 · AXN780', sections: [{ id: 'datos', state: 'done' }, { id: 'foto-escantillon', tool: 'agregar_foto_de_informe', photoKind: 'escantillon', state: 'done' }] },
      { id: 'd12', title: 'Unidad 12 · ZZZ-999', sections: [{ id: 'datos', state: 'empty' }] },
    ] };
    const report = { sections: [{ kind: 'form', id: 'general' }, section] } as never;
    // Act / Assert
    expect(blockerPathOf(report, 'Unidad 2 AXN780: falta escantillón.')).toEqual({ sectionId: 'tramos', itemId: 'd2', key: 'datos' });
    expect(blockerPathOf(report, 'Unidad 12 ZZZ-999: falta temperatura.')).toEqual({ sectionId: 'tramos', itemId: 'd12', key: 'datos' });
    expect(blockerPathOf(report, 'Unidad 2 AXN780: falta foto de escantillón.')).toEqual({ sectionId: 'tramos', itemId: 'd2', key: 'foto-escantillon' });
    expect(blockerPathOf(report, 'Hay cambios sin enviar.')).toBeNull();
    expect(blockerPathOf(report, 'Unidad 7 X: falta escantillón.')).toBeNull();
  });
});
