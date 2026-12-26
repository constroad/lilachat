import { describe, expect, it } from 'vitest';
import { mergeWhatsappEchoes, WHATSAPP_ECHO_WINDOW_MS, WHATSAPP_OWN_LINE_NAME, isWhatsappOwnLine, type WhatsappEchoEntry } from './whatsappEchoes.js';
import type { WhatsappGroupMessage, WhatsappGroupView } from './clientWhatsapp.js';

const KEY = '120363000000000001@g.us';
const NAME = 'Obra Recapeo · QA';
const BASE = Date.parse('2026-12-25T21:49:00Z');
const iso = (seconds: number) => new Date(BASE + seconds * 1000).toISOString();
const CAPTION = 'Base suelta a lo largo de los postes\nUbicación: -12.000001, -77.000001';

type Entry = WhatsappEchoEntry & { id: string; by: string };
const entry = (id: string, seconds: number, extra: Partial<Entry> = {}): Entry => ({ id, kind: 'files', files: [{ kind: 'image' }], group: NAME, groupKey: KEY, by: 'Admin QA', status: 'sent', at: iso(seconds), ...extra });
const echo = (id: string, seconds: number, extra: Partial<WhatsappGroupMessage> = {}): WhatsappGroupMessage => ({ id, group: NAME, groupKey: KEY, at: iso(seconds), author: WHATSAPP_OWN_LINE_NAME, own: true, kind: 'image', media: { url: `/media/${id}.jpg` }, ...extra });
const person = (id: string, seconds: number, extra: Partial<WhatsappGroupMessage> = {}): WhatsappGroupMessage => ({ id, group: NAME, groupKey: KEY, at: iso(seconds), author: 'Ing. Pérez QA', phone: '51900000001', kind: 'text', text: 'Mañana lo arreglan', ...extra });
const view = (...messages: WhatsappGroupMessage[]): WhatsappGroupView => ({ messages, people: [] });
const shownIds = (group: WhatsappGroupView | null) => group?.messages.map((one) => one.id) ?? [];

describe('isWhatsappOwnLine', () => {
  it('is the line itself only when agentes names it so and gives no phone', () => {
    // Arrange / Act / Assert
    expect(isWhatsappOwnLine({ name: WHATSAPP_OWN_LINE_NAME })).toBe(true);
    expect(isWhatsappOwnLine({ name: WHATSAPP_OWN_LINE_NAME, phone: '51900000002' })).toBe(false);
    expect(isWhatsappOwnLine({ name: 'Rosa QA', phone: '51900000003' })).toBe(false);
    expect(isWhatsappOwnLine(undefined)).toBe(false);
  });
});

describe('mergeWhatsappEchoes', () => {
  it('a bot photo with its caption: the echo of the line merges into the Obrix line (José 26/12)', () => {
    // Arrange
    const log = [entry('e1', 9, { text: CAPTION })];
    const group = view(echo('m1', 10, { text: CAPTION }), person('p1', 99));
    // Act
    const merged = mergeWhatsappEchoes(log, group);
    // Assert
    expect(shownIds(merged.group)).toEqual(['p1']);
    expect(merged.log).toEqual(log);
  });

  it('a failed line whose echo reached the group is shown as sent, without the error nor «Enviar de nuevo»', () => {
    // Arrange: Portal timed out 17 s before WhatsApp had it.
    const log = [entry('e2', -17, { files: [{ kind: 'video' }], text: 'Poste inclinado', status: 'failed', message: 'No se pudo enviar al grupo.' })];
    const group = view(echo('m2', 2, { kind: 'video', text: 'Poste inclinado' }));
    // Act
    const merged = mergeWhatsappEchoes(log, group);
    // Assert
    expect(shownIds(merged.group)).toEqual([]);
    expect(merged.log[0]!.status).toBe('sent');
    expect(merged.log[0]).not.toHaveProperty('message');
  });

  it('an album with the caption on its first photo: every photo of it merges, the caption one and the bare ones', () => {
    // Arrange
    const log = [entry('e1', 60, { files: [{ kind: 'image' }, { kind: 'image' }, { kind: 'video' }], text: 'Fin del tramo 2' })];
    const group = view(echo('a1', 5, { text: 'Fin del tramo 2' }), echo('a2', 20), echo('a3', 40, { kind: 'video' }));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual([]);
  });

  it('a batch from the tab where each file carried its own caption: each echo is one of its lines', () => {
    // Arrange
    const log = [entry('e1', 30, { files: [{ kind: 'image' }, { kind: 'image' }], text: 'Poste 1\nPoste 2' })];
    const group = view(echo('b1', 10, { text: 'Poste 1' }), echo('b2', 20, { text: 'Poste 2' }));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual([]);
  });

  it('never merges more echoes than the line sent files of that kind', () => {
    // Arrange: one photo went from Obrix, two bare photos came from the line.
    const log = [entry('e1', 0)];
    const group = view(echo('x1', 2), echo('x2', 30));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual(['x2']);
  });

  it('a text written in the tab merges with its echo, whatever the spaces', () => {
    // Arrange
    const log = [entry('t1', 0, { kind: 'text', files: [], text: 'Mañana  compartimos los informes ' })];
    const group = view(echo('m1', 3, { kind: 'text', media: undefined, text: 'Mañana compartimos los informes' }));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual([]);
  });

  it('the caption the admin edited in the send sheet is what the line keeps, so the echo of the edited one merges', () => {
    // Arrange: the bot wrote «Base húmeda», the admin sent «Base húmeda en el poste 4».
    const log = [entry('e1', 0, { text: 'Base húmeda en el poste 4' })];
    const group = view(echo('m1', 4, { text: 'Base húmeda en el poste 4' }), echo('m2', 6, { text: 'Otra foto del celular' }));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual(['m2']);
  });

  it('two identical texts sent minutes apart: each echo goes to its own line', () => {
    // Arrange
    const log = [entry('t1', 0, { kind: 'text', files: [], text: 'Ok' }), entry('t2', 180, { kind: 'text', files: [], text: 'Ok' })];
    const group = view(echo('m1', 2, { kind: 'text', media: undefined, text: 'Ok' }), echo('m2', 181, { kind: 'text', media: undefined, text: 'Ok' }));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual([]);
  });

  it('the same text sent once from Obrix and again from the phone: the phone one still shows, once', () => {
    // Arrange
    const log = [entry('t1', 0, { kind: 'text', files: [], text: 'Ok' })];
    const group = view(echo('m1', 2, { kind: 'text', media: undefined, text: 'Ok' }), echo('m2', 240, { kind: 'text', media: undefined, text: 'Ok' }));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual(['m2']);
  });

  it('clock skew: an echo stamped before the line (a line keeps the time its last file went) still merges', () => {
    // Arrange: a 3-file batch took 2 minutes; the line's time is the end.
    const log = [entry('e1', 120, { files: [{ kind: 'image' }, { kind: 'image' }, { kind: 'image' }], text: 'Tramo 3' })];
    const group = view(echo('s1', 0, { text: 'Tramo 3' }), echo('s2', 60), echo('s3', 118));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual([]);
  });

  it('outside the window, in another group, from a person, or with another text: never merged', () => {
    // Arrange
    const far = WHATSAPP_ECHO_WINDOW_MS / 1000 + 5;
    const log = [entry('e1', 0, { text: 'Poste 9' })];
    const group = view(echo('late', far, { text: 'Poste 9' }), echo('other', 3, { text: 'Poste 9', group: 'Otro grupo', groupKey: '120363000000000009@g.us' }), person('p1', 3, { kind: 'image', text: 'Poste 9', media: { url: '/m.jpg' } }), echo('diff', 4, { text: 'Poste 10 desde el celular' }));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual(['late', 'other', 'p1', 'diff']);
  });

  it('an echo with a caption never fills a line that went without one; a bare echo then takes the bare line', () => {
    // Arrange: A had the caption, B none; the bare echo is closer to A.
    const log = [entry('A', 0, { text: 'Con texto' }), entry('B', 30)];
    const group = view(echo('bare', 1), echo('captioned', 40, { text: 'Con texto' }));
    // Act / Assert
    expect(shownIds(mergeWhatsappEchoes(log, group).group)).toEqual([]);
  });

  it('a partly failed batch with some echoes keeps its failure and hides only what came back', () => {
    // Arrange
    const log = [entry('e1', 30, { files: [{ kind: 'image' }, { kind: 'image' }], status: 'failed', message: 'Salieron 1 de 2.' })];
    const group = view(echo('h1', 10));
    // Act
    const merged = mergeWhatsappEchoes(log, group);
    // Assert
    expect(shownIds(merged.group)).toEqual([]);
    expect(merged.log[0]!.status).toBe('failed');
  });

  it('matches by the group name when there is no key; the people line drops the merged echoes', () => {
    // Arrange
    const log = [entry('e1', 0, { groupKey: undefined })];
    const group: WhatsappGroupView = { messages: [echo('m1', 2, { groupKey: undefined }), person('p1', 5)], people: [{ name: WHATSAPP_OWN_LINE_NAME }, { name: 'Ing. Pérez QA', phone: '51900000001' }] };
    // Act
    const merged = mergeWhatsappEchoes(log, group);
    // Assert
    expect(shownIds(merged.group)).toEqual(['p1']);
    expect(merged.group?.people).toEqual([{ name: 'Ing. Pérez QA', phone: '51900000001' }]);
  });

  it('without a group, or without echoes, hands back what it got', () => {
    // Arrange
    const log = [entry('e1', 0)];
    const group = view(person('p1', 1));
    // Act / Assert
    expect(mergeWhatsappEchoes(log, null)).toEqual({ log, group: null });
    expect(mergeWhatsappEchoes(log, group).group).toBe(group);
  });
});
