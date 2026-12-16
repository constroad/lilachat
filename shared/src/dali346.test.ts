import { describe, expect, it } from 'vitest';
import type { ProspectView } from './prospectBoard.js';
import { boardActionOf, boardOf, undoPatchOf, undoToastTextOf } from './prospectBoardView.js';
import { quickRepliesOf } from './daliQuickReplies.js';
import { unreadDividerOf } from './unreadDivider.js';

/** IA link 346 for Dali (prototype out_o9/v6): the board, the undo, the quick replies and the unread line. */
const now = new Date('2026-12-16T20:00:00.000Z'); // 15:00 in Lima
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
const ME = '6aecc7a354a328c01722f256';
const ANA = { id: '6aecc7a354a328c01722f257', name: 'Ana Torres' };

let next = 0;
function prospect(overrides: Partial<ProspectView> = {}): ProspectView {
  next += 1;
  const serial = String(next).padStart(4, '0');
  return { id: `dali:5198722${serial}`, chatId: `6739f0c2a1b2c3d4e5f7${serial}`, phone: `5198722${serial}`, lastActivityAt: minutesAgo(5), attendedBy: 'dali', version: 3, createdAt: minutesAgo(60), ...overrides };
}

describe('boardOf (the board by lead state)', () => {
  it('puts each lead in its column, plain questions with Dali, and this month\'s results under «Cerrados»', () => {
    // Arrange
    const talking = prospect({ name: 'Jorge Salas', score: 30 });
    const asking = prospect({ name: 'María Cárdenas', intent: 'information', score: 20 });
    const hot = prospect({ name: 'Rosa Quispe', score: 86, stage: 'to_quote', readyAt: minutesAgo(20) });
    const taken = prospect({ name: 'Los Pinos', assignee: ANA });
    const won = prospect({ name: 'Las Casuarinas', result: { outcome: 'won', at: minutesAgo(90) } });
    const old = prospect({ name: 'Antiguo', result: { outcome: 'lost', at: '2026-11-20T15:00:00.000Z' } });
    // Act
    const columns = boardOf([talking, asking, hot, taken, won, old], { me: ME }, now);
    // Assert
    expect(columns.map((column) => [column.label, column.items.map((one) => one.name)])).toEqual([
      ['Dali conversando', ['Jorge Salas', 'María Cárdenas']],
      ['Atender ahora', ['Rosa Quispe']],
      ['En seguimiento', ['Los Pinos']],
      ['Cerrados', ['Las Casuarinas']],
    ]);
  });

  it('one button per card: «Tomar» when nobody has it, «Resultado» when someone does, none once closed', () => {
    expect(boardActionOf({})).toBe('take');
    expect(boardActionOf({ assignee: ANA })).toBe('result');
    expect(boardActionOf({ assignee: ANA, result: { outcome: 'won', at: minutesAgo(1) } })).toBeNull();
  });
});

describe('undo (the toast with «Deshacer»)', () => {
  it('taking undoes to whoever had it, or to nobody', () => {
    expect(undoPatchOf('take', {})).toEqual({ assignee: null });
    expect(undoPatchOf('take', { assignee: ANA })).toEqual({ assignee: { id: ANA.id } });
  });

  it('a result undoes by reopening; an already closed one has nothing to undo', () => {
    expect(undoPatchOf('result', {})).toEqual({ result: null });
    expect(undoPatchOf('result', { result: { outcome: 'lost', at: minutesAgo(1) } })).toBeNull();
  });

  it('a result clears the planned action, so its undo plans it again, ringing only if it is still to come', () => {
    const later = new Date(now.getTime() + 3 * 3_600_000).toISOString();
    const call = { kind: 'call' as const, at: later, assigneeId: ANA.id, note: 'Consultar el 3 %' };
    expect(undoPatchOf('result', { nextAction: call }, now)).toEqual({ result: null, next_action: { kind: 'call', at: later, assignee_id: ANA.id, note: 'Consultar el 3 %', remind: true } });
    expect(undoPatchOf('result', { nextAction: { kind: 'visit', at: minutesAgo(30), assigneeId: ME } }, now)).toEqual({ result: null, next_action: { kind: 'visit', at: minutesAgo(30), assignee_id: ME, remind: false } });
  });

  it('says what happened with the first name, or the phone without one', () => {
    expect(undoToastTextOf('take', prospect({ name: 'Rosa Quispe' }))).toBe('Tomaste a Rosa');
    expect(undoToastTextOf('result', prospect({ name: 'Rosa Quispe' }), 'won')).toBe('Rosa · Ganado');
    expect(undoToastTextOf('take', prospect({ phone: '51987111222' }))).toMatch(/^Tomaste a \+51 987 111 222$/);
  });
});

describe('quick replies (a chip per FAQ with an answer)', () => {
  const knowledge = { faqs: [
    { id: 'f1', question: '¿Cuánto cuesta el m² de asfalto en caliente?', answer: ' Desde S/ 45 por m², con imprimación. ' },
    { id: 'f2', question: 'Horario de visita', answer: 'De lunes a sábado, de 8:00 a 16:00.' },
    { id: 'f3', question: 'Vacía', answer: '  ' },
  ] };

  it('a chip per FAQ with an answer, its question short and without «¿?»', () => {
    expect(quickRepliesOf(knowledge)).toEqual([
      { id: 'f1', label: 'Cuánto cuesta el m² de as…', text: 'Desde S/ 45 por m², con imprimación.' },
      { id: 'f2', label: 'Horario de visita', text: 'De lunes a sábado, de 8:00 a 16:00.' },
    ]);
    expect(quickRepliesOf(null)).toEqual([]);
  });
});

describe('unreadDividerOf («N mensajes no leídos»)', () => {
  const messages = [
    { id: 'm1', mine: false },
    { id: 'm2', mine: true },
    { id: 'm3', mine: false },
    { id: 'm4', mine: false },
  ];

  it('goes before the oldest of the last unread messages that are not mine', () => {
    expect(unreadDividerOf(messages, 2)).toEqual({ beforeId: 'm3', label: '2 mensajes no leídos' });
    expect(unreadDividerOf(messages, 3)).toEqual({ beforeId: 'm1', label: '3 mensajes no leídos' });
    expect(unreadDividerOf(messages, 1)).toEqual({ beforeId: 'm4', label: '1 mensaje no leído' });
  });

  it('none with nothing unread; counts only what is on screen', () => {
    expect(unreadDividerOf(messages, 0)).toBeNull();
    expect(unreadDividerOf(messages, 9)).toEqual({ beforeId: 'm1', label: '3 mensajes no leídos' });
    expect(unreadDividerOf([{ id: 'x', mine: true }], 2)).toBeNull();
  });
});
