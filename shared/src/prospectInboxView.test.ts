import { describe, expect, it } from 'vitest';
import { inboxOf, type ProspectView } from './prospectBoard.js';
import { inboxRowsOf, type InboxFold } from './prospectInboxRows.js';
import { inboxFiguresOf, prospectMatches, rowAskLineOf, rowLinesOf, rowScoreOf, rowStatusOf, searchProspects } from './prospectInboxView.js';

/** The One UI Dali inbox (prototype out_o9/v5, `daliInbox()`): figures, search and the row's lines. */
const now = new Date('2026-12-16T20:00:00.000Z'); // 15:00 in Lima
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
const minutesAhead = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
const DAY_MINUTES = 24 * 60;
const ME = '6aecc7a354a328c01722f256';
const ANA = { id: '6aecc7a354a328c01722f257', name: 'Ana Torres Vega' };
const CLOSED: Record<InboxFold, boolean> = { consults: false, team: false };

let next = 0;
function prospect(overrides: Partial<ProspectView> = {}): ProspectView {
  next += 1;
  const serial = String(next).padStart(4, '0');
  return { id: `dali:5198711${serial}`, chatId: `6739f0c2a1b2c3d4e5f6${serial}`, phone: `5198711${serial}`, lastActivityAt: minutesAgo(5), attendedBy: 'dali', version: 1, createdAt: minutesAgo(60), ...overrides };
}
const action = (at: string) => ({ kind: 'call' as const, at, assigneeId: ME });

describe('inboxFiguresOf (the three figures over the list)', () => {
  it('splits my follow-ups of today into late and still to come, and counts this month\'s arrivals', () => {
    // Arrange
    const board = [
      prospect({ assignee: { id: ME, name: 'José' }, nextAction: action(minutesAgo(30)) }),
      prospect({ assignee: { id: ME, name: 'José' }, nextAction: action(minutesAhead(60)) }),
      prospect({ assignee: { id: ME, name: 'José' }, nextAction: action(minutesAhead(90)) }),
      prospect({ createdAt: '2026-11-20T15:00:00.000Z' }),
    ];
    // Act
    const figures = inboxFiguresOf(board, ME, now);
    // Assert
    expect(figures.map(({ key, label, value, hint }) => ({ key, label, value, hint }))).toEqual([
      { key: 'late', label: 'Atrasados', value: 1, hint: 'seguimientos pasados de hora' },
      { key: 'today', label: 'Para hoy', value: 2, hint: 'seguimientos que faltan hoy' },
      { key: 'fresh', label: 'Nuevos', value: 3, hint: 'llegaron este mes' },
    ]);
  });

  it('says each figure whole for a screen reader; «Para hoy» opens the follow-ups while any is due, late ones too', () => {
    // Arrange
    const board = [prospect({ assignee: { id: ME, name: 'José' }, nextAction: action(minutesAgo(10)) })];
    // Act
    const [late, today, fresh] = inboxFiguresOf(board, ME, now);
    // Assert
    expect(late).toMatchObject({ spoken: '1 seguimiento atrasado', opensFollowUps: true });
    expect(today).toMatchObject({ spoken: '0 seguimientos para hoy', opensFollowUps: true });
    expect(fresh).toMatchObject({ spoken: '1 prospecto nuevo este mes', opensFollowUps: false });
  });

  it('another seller\'s next action is not mine', () => {
    // Arrange
    const board = [prospect({ assignee: ANA, nextAction: { kind: 'call', at: minutesAgo(10), assigneeId: ANA.id } })];
    // Act
    const [late, today] = inboxFiguresOf(board, ME, now);
    // Assert
    expect([late?.value, today?.value]).toEqual([0, 0]);
  });
});

describe('prospectMatches («Buscar prospecto»)', () => {
  const rosa = prospect({ name: 'Rosa María Quispe', phone: '51987111222', service: { key: 'asfaltado', name: 'Asfaltado de patio' }, summary: 'Patio de 120 m² en Chorrillos' });

  it('finds by name without accents or case, every word', () => {
    expect(prospectMatches(rosa, 'maria quispe')).toBe(true);
    expect(prospectMatches(rosa, 'maría salas')).toBe(false);
  });

  it('finds by service and by what Dali understood', () => {
    expect(prospectMatches(rosa, 'asfaltado')).toBe(true);
    expect(prospectMatches(rosa, 'chorrillos')).toBe(true);
  });

  it('finds by phone with three digits or more, as typed with spaces or the country code', () => {
    expect(prospectMatches(rosa, '987 111')).toBe(true);
    expect(prospectMatches(rosa, '+51987111222')).toBe(true);
    expect(prospectMatches(rosa, '98')).toBe(false);
  });

  it('an empty search keeps everyone, in the same order', () => {
    const board = [rosa, prospect({ name: 'Jorge Salas' })];
    expect(searchProspects(board, '  ')).toBe(board);
    expect(searchProspects(board, 'jorge').map((one) => one.name)).toEqual(['Jorge Salas']);
  });

  it('a prospect without a name is found by its phone', () => {
    expect(prospectMatches(prospect({ phone: '51900111333' }), '111333')).toBe(true);
  });
});

describe('rowLinesOf (the One UI row)', () => {
  it('what was asked under the name; service, origin and who attends beside the pill', () => {
    // Arrange
    const taken = prospect({ summary: ' ¿Cuánto sale por 120 m²? ', service: { key: 'asfaltado', name: 'Asfaltado de patio' }, source: { kind: 'ctwa', platform: 'instagram' }, assignee: ANA });
    // Act
    const lines = rowLinesOf(taken, now);
    // Assert
    expect(lines).toEqual({ ask: '¿Cuánto sale por 120 m²?', meta: 'Asfaltado de patio · Instagram · Ana' });
  });

  it('without a summary the service is what was asked, and is not said twice', () => {
    // Arrange
    const quiet = prospect({ service: { key: 'bacheo', name: 'Bacheo' }, attendedBy: 'dali', score: 20 });
    // Act
    const lines = rowLinesOf(quiet, now);
    // Assert
    expect(lines).toEqual({ ask: 'Bacheo', meta: 'Directo · Dali' });
  });

  it('a hot one nobody took says «Sin asignar»', () => {
    expect(rowLinesOf(prospect({ score: 86, stage: 'to_quote', readyAt: minutesAgo(30) }), now).meta).toBe('Directo · Sin asignar');
  });
});

describe('the one pill of a row (moved from the web, dl-01 v4)', () => {
  it('late goes first, then what is missing, then the stage', () => {
    expect(rowStatusOf(prospect({ score: 86, stage: 'to_quote', readyAt: minutesAgo(3 * DAY_MINUTES) }), now)).toMatchObject({ tone: 'error', text: expect.stringMatching(/^Vencido · /) });
    expect(rowStatusOf(prospect({ stage: 'missing_info', missing: ['servicio', 'lugar'] }), now)).toEqual({ tone: 'warn', text: 'Falta: servicio, lugar' });
    expect(rowStatusOf(prospect({ stage: 'missing_info', intent: 'information' }), now)).toEqual({ tone: 'neutral', text: 'Solo consulta' });
    expect(rowStatusOf(prospect({ stage: 'visit' }), now)).toEqual({ tone: 'info', text: 'Visita' });
  });

  it('the ask line and the score', () => {
    expect(rowAskLineOf({ service: { key: 'venta_mezcla', name: 'Venta de mezcla' }, summary: ' Mezcla 18 m³ ' })).toBe('Venta de mezcla · Mezcla 18 m³');
    expect(rowAskLineOf({})).toBeNull();
    expect(rowScoreOf(86)).toEqual({ score: 86, level: 'hot' });
    expect(rowScoreOf(undefined)).toBeNull();
  });
});

describe('inboxRowsOf: each section\'s rows know their place in its card', () => {
  it('first, middle and last in a section of three; «only» alone', () => {
    // Arrange
    const following = [1, 2, 3].map((hours) => prospect({ assignee: ANA, lastActivityAt: minutesAgo(hours * 60) }));
    const alone = prospect({ score: 86, stage: 'to_quote', readyAt: minutesAgo(20) });
    const board = [...following, alone];
    // Act
    const rows = inboxRowsOf({ list: { prospects: board }, failed: false, inbox: inboxOf(board, { me: ME, view: 'all' }, now), teamChats: [], open: CLOSED });
    // Assert
    expect(rows.flatMap((row) => (row.kind === 'prospect' ? [row.card] : []))).toEqual(['only', 'first', 'middle', 'last']);
  });
});
