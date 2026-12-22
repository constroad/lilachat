import { describe, expect, it } from 'vitest';
import { FORMS_LEVEL } from './appForms';
import { isFieldReport } from './clientAccess';
import { fieldDocumentOf } from './fieldDocument';
import { locationMapLink } from './sharedLocation';
import { EMBED_CREATE_TYPES } from './portalEmbed';
import { draftToContinue, EDITOR_REPORT_TYPE_OPTIONS, fieldPickerReportTypes, needsMoneyToCreate, offersReportType, opensInApp, itemsLine, repeatCardOf, emptyItemsHint, pickerReportTypes, removePhotoRequest, pageLine, placeFieldValue, progressLine, progressPercent, publishFormRequest, readObservationDraft, readReportDraft, REPORT_TYPE_OPTIONS, reportDraftPath, reportDraftRequest, openPublishForm, reportFormsPath, reportTypeLabel, reportViewOf, sectionBadge, sectionFormRequest, staleAnswerIds, STATUS_BADGE, SERVICE_REPORT_OPTION, SERVICE_REPORT_PICK, withServiceReport, type ReportTypeOption, type TrackStart } from './reportCreation';

/** A CTL-IMP as Portal answers it, with one tramo whose photos go through their own tool. */
const form = (title: string) => ({ type: 'object', properties: { campo: { type: 'string', title } } });
const body = {
  id: '6aed0a1b2c3d4e5f60718293', type: 'CTL-IMP', title: 'Control de imprimación', status: 'draft',
  forms: { general: form('General'), ubicacion: form('Ubicación'), fotos: { type: 'object', properties: { foto: { type: 'string', title: 'Foto', 'x-input': 'photo' } } } },
  sections: [
    { id: 'general', title: 'Datos generales', required: true, state: 'done', summary: [], results: [], form: 'general', values: { campo: 'x' } },
    {
      id: 'tramos', title: 'Tramos', required: true, state: 'partial', summary: [],
      repeat: { itemTitle: 'Tramo', addLabel: 'Agregar tramo', min: 1, template: [{ id: 'ubicacion', title: 'Ubicación', required: true, form: 'ubicacion' }, { id: 'fotos', title: 'Fotos', required: false, form: 'fotos', tool: 'agregar_foto_de_informe' }] },
      items: [{ id: 't1', title: 'Tramo 1', summary: [], results: [], sections: [{ id: 'ubicacion', state: 'done', values: {} }, { id: 'fotos', state: 'empty', values: {} }] }],
    },
  ],
  publish: { label: 'Publicar informe', missing: [] },
};
const document = () => fieldDocumentOf(body)!;
const tramos = () => {
  const section = document().sections[1];
  if (section.kind !== 'repeat') throw new Error('tramos is a repeat');
  return section;
};

describe('the types a report can be', () => {
  it('offers the ten types of the public page, and all of them open here since 18/11', () => {
    expect(REPORT_TYPE_OPTIONS).toHaveLength(10);
    // CON-CAP in the field since 12/11 (Portal 8bc64e18): GPS, street and station fill themselves.
    // IAA since Portal's tools (12/11); since 15/11 it is measured on the APK (photo + tape), the phone PWA only shows it.
    // SOL-IMP and APR-ADI since 18/11 (José: the old public page's reports in the APK and the phone PWA; Portal ce8591df).
    const ALL = ['CTL-IMP', 'IAA', 'CTL-PIS', 'CON-CAP', 'RCP-CAM', 'REG-OBS', 'LEV-OBS', 'FRE-PAV', 'SOL-IMP', 'APR-ADI'];
    expect(REPORT_TYPE_OPTIONS.filter((option) => option.opensHere).map((option) => option.code)).toEqual(ALL);
    expect(REPORT_TYPE_OPTIONS.filter((option) => opensInApp(option)).map((option) => option.code)).toEqual(ALL);
    expect(REPORT_TYPE_OPTIONS.find((option) => option.code === 'IAA')?.caption).toBe('Zonas medidas en obra, siempre con la wincha');
    expect(REPORT_TYPE_OPTIONS.slice(0, 3).map((option) => option.code)).toEqual(['CTL-IMP', 'IAA', 'CTL-PIS']);
    REPORT_TYPE_OPTIONS.filter((option) => !option.money).forEach((option) => expect(isFieldReport({ typeLabel: option.label })).toBe(true));
  });

  it('the channel\'s own picker (APK, phone web) offers the approval only to whoever sees money', () => {
    // Act
    const withMoney = fieldPickerReportTypes(true).map((option) => option.code);
    const without = fieldPickerReportTypes(false).map((option) => option.code);
    // Assert
    expect(withMoney).toContain('APR-ADI');
    expect(without).not.toContain('APR-ADI');
    expect(without).toContain('SOL-IMP');
    expect(withMoney).toHaveLength(10);
    expect(without).toHaveLength(9);
  });
});

/** José 16/11: the APK creates only the public page's types; the wide web also creates Portal's block sheets in its editor. */
describe('Portal\'s block sheets in the web\'s picker (José 16/11)', () => {
  const PUBLIC = ['CTL-IMP', 'IAA', 'CTL-PIS', 'CON-CAP', 'RCP-CAM', 'REG-OBS', 'LEV-OBS', 'FRE-PAV', 'SOL-IMP'];
  /** The public page's list with the approval, which carries amounts (José 18/11: filled here, only with money). */
  const PUBLIC_WITH_MONEY = [...PUBLIC, 'APR-ADI'];
  /** As Portal's service list names them (`reportTypeLabel` of its clientNotices, 82f9a231). */
  const PORTAL_LABELS: Record<string, string> = {
    'ACT-CNF': 'Acta de conformidad',
    'REC-EXC': 'Informe Tecnico Reclamo Excedente',
    'MET-RES': 'Cuadro Resumen de Metrado',
    'CAL-PROT': 'Protocolo de Control de Calidad',
    'TOP-CMP': 'Protocolo topográfico completo',
    'INF-ACT': 'Actividades realizadas',
    'PNL-FOT': 'Panel fotográfico de obra',
    'CONT-SRV': 'Contrato de servicio',
    'DOS-OBR': 'Dossier de obra',
    // Portal 17/11 (José: «sumarlos al embed»): valuation and liquidation. The approval moved to the public list on 18/11.
    'VAL-SRV': 'Valorización de servicios',
    'LIQ-SRV': 'Liquidación final del servicio',
  };
  const BLOCK_SHEETS = Object.keys(PORTAL_LABELS);
  const codes = (options: readonly ReportTypeOption[]) => options.map((option) => option.code);

  it('names each one as Portal\'s service list does, so the picker and the row agree', () => {
    // Act
    const labels = Object.fromEntries(EDITOR_REPORT_TYPE_OPTIONS.map((option) => [option.code, option.label]));
    // Assert
    expect(labels).toEqual(PORTAL_LABELS);
    expect(BLOCK_SHEETS.map(reportTypeLabel)).toEqual(Object.values(PORTAL_LABELS));
  });

  it('marks the five that carry amounts, as Portal\'s MONEY_REPORT_TYPES; no public type is money', () => {
    // Act
    const money = codes(EDITOR_REPORT_TYPE_OPTIONS.filter((option) => option.money));
    // Assert
    expect(money).toEqual(['ACT-CNF', 'REC-EXC', 'MET-RES', 'CONT-SRV', 'DOS-OBR', 'VAL-SRV', 'LIQ-SRV']);
    expect(codes(REPORT_TYPE_OPTIONS.filter((option) => option.money))).toEqual(['APR-ADI']);
  });

  it('each is born in Portal\'s editor, never in a form here, and the public list (the APK\'s) has none', () => {
    // Act
    const inEditorOnly = EDITOR_REPORT_TYPE_OPTIONS.filter((option) => EMBED_CREATE_TYPES.includes(option.code) && !opensInApp(option));
    // Assert
    expect(codes(inEditorOnly)).toEqual(BLOCK_SHEETS);
    expect(codes(REPORT_TYPE_OPTIONS)).toEqual(PUBLIC_WITH_MONEY);
  });

  it('whoever sees money gets them after the public types, where the editor opens', () => {
    // Act
    const offered = pickerReportTypes(true, () => true);
    // Assert
    expect(codes(offered)).toEqual([...PUBLIC_WITH_MONEY, ...BLOCK_SHEETS]);
  });

  it('a member without money gets none, money or not (José 07/11: «todo lo que es plata solo admins»)', () => {
    // Act
    const offered = pickerReportTypes(false, () => true);
    // Assert
    expect(codes(offered)).toEqual(PUBLIC);
  });

  it('where the editor does not open (the APK, the phone-width web) nobody gets one, not even with money', () => {
    // Act
    const offered = pickerReportTypes(true, () => false);
    // Assert
    expect(codes(offered)).toEqual(PUBLIC_WITH_MONEY);
  });

  it('a money mark hides a type even under a public label: that lock does not hang on the list of labels', () => {
    // Arrange
    const marked: ReportTypeOption = { code: 'X-MONEY', label: 'Control de pista', caption: 'x', opensHere: false, money: true };
    // Act
    const offered = [offersReportType(marked, false), offersReportType(marked, true)];
    // Assert
    expect(offered).toEqual([false, true]);
  });

  it('the server asks for money to create a block sheet, never a public type; an unknown type fails closed', () => {
    // Act
    const needMoney = [...PUBLIC_WITH_MONEY, ...BLOCK_SHEETS, 'XYZ-NEW'].filter(needsMoneyToCreate);
    // Assert
    expect(needMoney).toEqual(['APR-ADI', ...BLOCK_SHEETS, 'XYZ-NEW']);
  });
});

describe('what the phone asks the server', () => {
  it('builds the paths under the service, escaping the ids', () => {
    expect(reportDraftPath('s1', 'cli 1', 'srv')).toBe('/workspaces/s1/clients/cli%201/services/srv/reports/draft');
    expect(reportFormsPath('s1', 'c', 'srv/2')).toBe('/workspaces/s1/clients/c/services/srv%2F2/reports/forms');
  });

  it('asks the draft by type, with the report once it is known', () => {
    expect(reportDraftRequest('CTL-IMP', null)).toEqual({ type: 'CTL-IMP' });
    expect(reportDraftRequest('CTL-IMP', body.id)).toEqual({ type: 'CTL-IMP', report_id: body.id });
  });

  it('opens a section with its path, the report and the app’s forms level', () => {
    const request = sectionFormRequest(document(), { sectionId: 'tramos', itemId: 't1', key: 'ubicacion' });

    expect(request).toEqual({ kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't1', key: 'ubicacion', report_id: body.id, forms: FORMS_LEVEL });
  });

  it('a new report has no report_id yet, and a photo rides with where and when it was taken', () => {
    const fresh = fieldDocumentOf({ ...body, id: null })!;

    expect(sectionFormRequest(fresh, { sectionId: 'general', itemId: null, key: 'general' })).not.toHaveProperty('report_id');
    expect(sectionFormRequest(document(), { sectionId: 'tramos', itemId: 't1', key: 'fotos' }, { lat: -12.1, lng: -77, at: '2026-11-05T15:00:00.000Z' })).toMatchObject({ lat: -12.1, lng: -77, at: '2026-11-05T15:00:00.000Z' });
    // lilachat 22/12: the accuracy goes too, so Portal draws the photo pin's margin.
    expect(sectionFormRequest(document(), { sectionId: 'tramos', itemId: 't1', key: 'fotos' }, { lat: -12.1, lng: -77, precisionM: 6, at: '2026-11-05T15:00:00.000Z' })).toMatchObject({ precisionM: 6 });
  });

  it('publishing needs a report that exists', () => {
    expect(publishFormRequest(document())).toEqual({ kind: 'publish', report_id: body.id, forms: FORMS_LEVEL });
    expect(publishFormRequest(fieldDocumentOf({ ...body, id: null })!)).toBeNull();
  });
});

describe('placeFieldValue', () => {
  const NOW = '2026-11-06T10:00:00.000Z';

  it('is the link to the map of where the device is', () => {
    expect(placeFieldValue({ lat: -12.0464, lng: -77.0428, at: NOW })).toBe(locationMapLink({ lat: -12.0464, lng: -77.0428 }));
  });

  it('without a position there is nothing to write', () => {
    expect(placeFieldValue({ at: NOW })).toBeNull();
    expect(placeFieldValue({ lat: 0, at: NOW })).toBeNull();
  });

  it('the equator and the Greenwich meridian are places', () => {
    expect(placeFieldValue({ lat: 0, lng: 0, at: NOW })).toBe(locationMapLink({ lat: 0, lng: 0 }));
  });
});

describe('openPublishForm', () => {
  it('publishes only a report that exists, titled by the action', async () => {
    const calls: { start: TrackStart; request: unknown }[] = [];
    const deps = { open: async (request: unknown) => ({ ok: true, request }), track: async (start: TrackStart, call: () => Promise<{ ok: boolean; request: unknown }>) => { calls.push({ start, request: (await call()).request }); return true; } };
    expect(await openPublishForm(deps, document())).toBe(true);
    expect(calls[0]).toEqual({ start: { appName: 'Portal', command: '', action: 'Publicar informe' }, request: { kind: 'publish', report_id: document().id, forms: FORMS_LEVEL } });
    expect(await openPublishForm(deps, { ...document(), id: null })).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it('reportViewOf: the document once it came, and the open repeat', () => {
    expect(reportViewOf(null, null)).toEqual({ report: null, items: undefined });
    expect(reportViewOf({ ok: false, message: 'no' }, 'tramos').report).toBeNull();
    const view = reportViewOf({ ok: true, document: document() }, 'tramos');
    expect(view.items?.id).toBe('tramos');
    expect(reportViewOf({ ok: true, document: document() }, null).items).toBeUndefined();
  });
});

describe('readReportDraft', () => {
  it('reads the document, or the server’s message', () => {
    const read = readReportDraft({ document: body });

    expect(read.ok && read.document.id).toBe(body.id);
    expect(readReportDraft({ error: 'not_found', message: 'Ese servicio ya no está.' })).toEqual({ ok: false, message: 'Ese servicio ya no está.' });
  });

  it('a body it cannot draw, or none, is the generic failure', () => {
    expect(readReportDraft({ document: { id: 'x' } })).toEqual({ ok: false, message: 'No se pudo abrir el informe' });
    expect(readReportDraft(null)).toEqual({ ok: false, message: 'No se pudo abrir el informe' });
  });
});

describe('what the cards say', () => {
  it('what waits in the queue says so, and a refused one is an error', () => {
    expect(sectionBadge('partial', true, 'k1').label).toBe('Pendiente de enviar');
    expect(sectionBadge('error', true, 'k1').label).toBe('Error');
  });

  it('a pill per state, and «Opcional» for an empty section nobody owes', () => {
    expect(sectionBadge('done', true)).toEqual({ label: 'Lista', tone: 'ok' });
    expect(sectionBadge('partial', true)).toEqual({ label: 'A medias', tone: 'warn' });
    expect(sectionBadge('empty', true)).toEqual({ label: 'Falta', tone: 'error' });
    expect(sectionBadge('empty', false)).toEqual({ label: 'Opcional', tone: 'neutral' });
    expect(sectionBadge('error', false)).toEqual({ label: 'Error', tone: 'error' });
    expect(STATUS_BADGE.draft.label).toBe('Borrador');
  });

  it('counts the sections and the tramos in words', () => {
    expect(progressLine({ done: 2, total: 4 })).toBe('2 de 4 secciones listas');
    expect(progressLine({ done: 1, total: 1 })).toBe('1 de 1 sección lista');
    expect(progressPercent({ done: 2, total: 3 })).toBe(67);
    expect(progressPercent({ done: 0, total: 0 })).toBe(0);
    expect(reportTypeLabel('CTL-IMP')).toBe('Control de imprimación');
    expect(reportTypeLabel('XYZ')).toBe('XYZ');
    expect(itemsLine(tramos())).toBe('1 tramo');
    expect(itemsLine({ ...tramos(), items: [] })).toBe('Sin tramos todavía');
    expect(itemsLine({ ...tramos(), itemTitle: 'Unidad', items: [] })).toBe('Sin unidades todavía');
    expect(itemsLine({ ...tramos(), itemTitle: 'Unidad', items: [tramos().items[0]!, tramos().items[0]!] })).toBe('2 unidades');
    expect(itemsLine({ ...tramos(), items: [tramos().items[0], tramos().items[0]] })).toBe('2 tramos');
  });
});

describe('the tramos card of the hub (Portal E2E 22/12: it only said the first tramo)', () => {
  type Item = ReturnType<typeof tramos>['items'][number];
  const tramo = (id: string, from: string, to: string, verdict: string, tone: 'ok' | 'warn' | 'error'): Item => ({
    id,
    title: `Tramo ${id}`,
    summary: [`${from} a ${to}`, `0.45 lt/m² · ${verdict}`],
    results: [{ label: 'Tasa de bandejas', value: '0.45 lt/m²', tone }],
    sections: [{ kind: 'form', id: 'ubicacion', title: 'Ubicación', required: true, enabled: true, state: 'done', summary: [], results: [], form: 'ubicacion', values: { progresivaDesde: from, progresivaHasta: to } }],
  });

  it('names the whole range and the worst verdict, with its tramo', () => {
    // Arrange
    const section = { ...tramos(), items: [tramo('1', '0+000', '0+100', 'Dentro de rango', 'ok'), tramo('2', '0+100', '0+220', 'Riego pasado (máx. 0.7)', 'warn')] };
    // Act
    const card = repeatCardOf(section);
    // Assert
    expect(card.summary).toEqual(['2 tramos', '0+000 a 0+220', 'Tramo 2: 0.45 lt/m² · Riego pasado (máx. 0.7)']);
    expect(card.results).toEqual([{ label: 'Tasa de bandejas', value: '0.45 lt/m²', tone: 'warn' }]);
  });

  it('one tramo reads as before, and an offline tramo without values takes its range from its line', () => {
    const one = { ...tramos(), items: [tramo('1', '0+000', '0+100', 'Dentro de rango', 'ok')] };
    expect(repeatCardOf(one).summary).toEqual(['1 tramo', '0+000 a 0+100', '0.45 lt/m² · Dentro de rango']);
    const blank: Item = { id: 'local-k', title: 'Tramo 2', summary: [], results: [], sections: [] };
    expect(repeatCardOf({ ...one, items: [...one.items, blank] }).summary).toEqual(['2 tramos', '0+000 a 0+100', '0.45 lt/m² · Dentro de rango']);
    expect(repeatCardOf({ ...one, items: [] }).summary).toEqual(['Sin tramos todavía']);
  });

  it('between two of the same tone, the farthest from its limit is the worst, and two tramos of one street are told by their number (APK E2E 22/12)', () => {
    // Arrange
    const rated = (id: string, rate: string): Item => ({ ...tramo(id, '1+000', '1+100', 'x', 'warn'), title: 'JR QA', summary: [`${rate} lt/m² · Riego escaso (mín. 0.7)`], results: [{ label: 'Tasa de bandejas', value: `${rate} lt/m²`, tone: 'warn' }] });
    const section = { ...tramos(), items: [rated('1', '0,54'), rated('2', '0,18')] };
    // Act
    const card = repeatCardOf(section);
    // Assert
    expect(card.summary[2]).toBe('Tramo 2: 0,18 lt/m² · Riego escaso (mín. 0.7)');
    expect(card.results[0]?.value).toBe('0,18 lt/m²');
  });

  it('what Portal says of all the tramos wins over any one of them', () => {
    const results = [{ label: 'Carros', value: '3', tone: 'neutral' as const }];
    expect(repeatCardOf({ ...tramos(), results, items: [tramo('1', '0+000', '0+100', 'Dentro de rango', 'ok')] }).results).toEqual(results);
  });
});

describe('emptyItemsHint', () => {
  it('names the add button, so a feminine row is never «el primer zona»', () => {
    // Arrange
    const zonas = { ...tramos(), itemTitle: 'Zona', addLabel: 'Agregar zona', items: [] };
    // Act
    const hint = emptyItemsHint(zonas);
    // Assert
    expect(hint).toBe('Toca «Agregar zona» para empezar.');
  });

  it('says nothing once there is a row, or when the repeat cannot add one', () => {
    expect(emptyItemsHint(tramos())).toBeNull();
    expect(emptyItemsHint({ ...tramos(), items: [], template: [] })).toBeNull();
  });
});

describe('staleAnswerIds', () => {
  const answer = (commandId: string, state: 'pending' | 'answered' | 'failed' | 'form') => ({ commandId, state });

  it('keeps the newest answer and names the answered ones before it', () => {
    expect(staleAnswerIds([answer('a', 'answered'), answer('b', 'answered'), answer('c', 'answered')])).toEqual(['a', 'b']);
  });

  it('an answer still running or refused stays on screen, even if older', () => {
    expect(staleAnswerIds([answer('a', 'pending'), answer('b', 'failed'), answer('c', 'form'), answer('d', 'answered')])).toEqual([]);
  });

  it('nothing to clear with one answer or none', () => {
    expect(staleAnswerIds([answer('a', 'answered')])).toEqual([]);
    expect(staleAnswerIds([])).toEqual([]);
  });
});

describe('the units of a control de pista (06/11)', () => {
  it('asks a page of units past the first, and says which page is on screen', () => {
    expect(reportDraftRequest('CTL-PIS', null, 1)).toEqual({ type: 'CTL-PIS' });
    expect(reportDraftRequest('CTL-PIS', body.id, 2)).toEqual({ type: 'CTL-PIS', report_id: body.id, page: 2 });
    expect(pageLine({ ...tramos(), page: { current: 2, total: 3 } })).toBe('Página 2 de 3');
    expect(pageLine({ ...tramos(), page: { current: 1, total: 1 } })).toBeNull();
    expect(pageLine(tramos())).toBeNull();
  });

  it('the photo\'s own key rides when its section opens: Portal tells a photo sent twice from a second one', () => {
    const place = { lat: -12, lng: -77, at: '2026-11-06T12:00:00.000Z' };
    expect(sectionFormRequest(document(), { sectionId: 'tramos', itemId: 't1', key: 'fotos' }, place, 'k1')).toMatchObject({ client_key: 'k1', lat: -12, lng: -77 });
    expect(sectionFormRequest(document(), { sectionId: 'general', itemId: null, key: 'general' })).not.toHaveProperty('client_key');
  });

  it('CTL-PIS says what it asks per truck, and opens here since Portal shipped it (06/11)', () => {
    expect(REPORT_TYPE_OPTIONS.find((option) => option.code === 'CTL-PIS')).toMatchObject({ caption: 'Llegada, temperaturas, escantillón y 4 fotos por volquete', opensHere: true });
  });
});

describe('draftToContinue (José 06/11: a draft row opened «Ver el PDF» and nothing else)', () => {
  const draft = { id: 'r1', title: 'Control de imprimación', date: '2026-11-06', status: { label: 'Borrador', tone: 'neutral' as const } };

  it('a draft of a type filled here reopens its document', () => {
    expect(draftToContinue({ reports: [draft] }, 'r1')).toEqual({ type: 'CTL-IMP', reportId: 'r1' });
  });

  it('it reads the type from the label when the title is another', () => {
    expect(draftToContinue({ reports: [{ ...draft, title: 'Tramo norte', typeLabel: 'Control de pista' }] }, 'r1')).toEqual({ type: 'CTL-PIS', reportId: 'r1' });
  });

  it('a published report keeps its sheet', () => {
    expect(draftToContinue({ reports: [{ ...draft, status: { label: 'Completado', tone: 'ok' as const } }] }, 'r1')).toBeNull();
  });

  it('a type that lives in Portal keeps its sheet, and an unknown row opens nothing', () => {
    expect(draftToContinue({ reports: [{ ...draft, title: 'Acta de conformidad' }] }, 'r1')).toBeNull();
    expect(draftToContinue({ reports: [draft] }, 'r9')).toBeNull();
  });
});

describe('removePhotoRequest', () => {
  it('names the report and the photo, and what this app can draw', () => {
    expect(removePhotoRequest('r1', 'f1')).toEqual({ kind: 'remove_photo', report_id: 'r1', photo_id: 'f1', forms: FORMS_LEVEL });
  });
});

describe('readObservationDraft', () => {
  it('reads Portal\'s observation document, and says why when there is none', () => {
    const document = { id: 'r1', type: 'REG-OBS', title: 'Registro', status: 'draft', forms: {}, sections: [{ id: 'observaciones', items: [] }], map: { streets: [] }, publish: { label: 'Publicar', missing: [] } };
    expect(readObservationDraft({ document })).toEqual({ ok: true, document: expect.objectContaining({ id: 'r1', observations: [] }) });
    expect(readObservationDraft({ error: 'x', message: 'Esa herramienta no está aprobada' })).toEqual({ ok: false, message: 'Esa herramienta no está aprobada' });
    expect(readObservationDraft(null)).toEqual({ ok: false, message: 'No se pudo abrir el informe' });
  });

  it('the registry is a field report a restricted member may see', () => {
    expect(isFieldReport({ typeLabel: 'Registro de observaciones' })).toBe(true);
  });
});

describe('withServiceReport (one «Crear informe», José 28/11)', () => {
  it('puts «Informe de servicio» first when the space offers it', () => {
    // Arrange
    const field = fieldPickerReportTypes(true);
    // Act
    const options = withServiceReport(field, true);
    // Assert
    expect(options[0]).toEqual(SERVICE_REPORT_OPTION);
    expect(options[0]?.label).toBe('Informe de servicio');
    expect(options.slice(1)).toEqual(field);
  });

  it('leaves the field types alone when it is not offered', () => {
    const field = fieldPickerReportTypes(false);
    expect(withServiceReport(field, false)).toBe(field);
  });

  it('its code is the picker\'s own: the server never creates it', () => {
    expect(needsMoneyToCreate(SERVICE_REPORT_PICK)).toBe(true);
    expect(fieldPickerReportTypes(true).some((option) => option.code === SERVICE_REPORT_PICK)).toBe(false);
  });
});
