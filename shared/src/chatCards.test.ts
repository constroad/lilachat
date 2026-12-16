import { describe, expect, it } from 'vitest';
import { checklistCardLabel, pollCardLabel, pollOptionDetail, reminderCardLine } from './chatCards.js';

const ME = 'me';
const agenda = new Map([['960397018', 'Wilson Zamora']]);

describe('pollCardLabel', () => {
  it('names who asked', () => {
    expect(pollCardLabel({ mine: false, name: 'Ana Torres' })).toBe('Encuesta de Ana Torres');
  });

  it('mine is mine, and without an author it is only a poll', () => {
    expect(pollCardLabel({ mine: true, name: 'José' })).toBe('Tu encuesta');
    expect(pollCardLabel({ mine: false, name: '' })).toBe('Encuesta');
    expect(pollCardLabel()).toBe('Encuesta');
  });
});

describe('pollOptionDetail', () => {
  const people = { w: { phone: '960397018' } };
  it('says who chose it', () => {
    expect(pollOptionDetail({ votes: ['w', ME], people, me: ME, agenda, anonymous: false })).toBe('Tú y Wilson Zamora');
  });

  it('anonymous says how many, never who', () => {
    expect(pollOptionDetail({ votes: ['w'], people, me: ME, agenda, anonymous: true })).toBe('1 voto');
    expect(pollOptionDetail({ votes: ['w', ME], people, me: ME, agenda, anonymous: true })).toBe('2 votos');
  });

  it('nothing without votes', () => {
    expect(pollOptionDetail({ votes: [], people, me: ME, agenda, anonymous: true })).toBe('');
    expect(pollOptionDetail({ votes: [], people, me: ME, agenda, anonymous: false })).toBe('');
  });
});

describe('reminderCardLine', () => {
  const now = new Date('2026-10-19T10:00:00');
  const once = { recurrence: 'once', active: true } as const;

  it('reads as a sentence: today, tomorrow or a date', () => {
    expect(reminderCardLine({ ...once, startsAt: '2026-10-19T18:00:00' }, now)).toMatch(/^Suena hoy, 6:00/);
    expect(reminderCardLine({ ...once, startsAt: '2026-10-20T18:00:00' }, now)).toMatch(/^Suena mañana, 6:00/);
    expect(reminderCardLine({ ...once, startsAt: '2026-10-28T18:00:00' }, now)).toMatch(/^Suena el 28 oct, 6:00/);
  });

  it('repeated, it also says how', () => {
    expect(reminderCardLine({ startsAt: '2026-10-18T07:00:00', recurrence: 'daily', active: true }, now)).toMatch(/^Suena mañana, 7:00.* · Diario$/);
  });

  it('off or past, it says so', () => {
    expect(reminderCardLine({ ...once, active: false, startsAt: '2026-10-19T18:00:00' }, now)).toBe('Apagado');
    expect(reminderCardLine({ ...once, startsAt: '2026-10-10T18:00:00' }, now)).toBe('Ya pasó');
  });
});

describe('checklistCardLabel', () => {
  it('carries the progress', () => {
    expect(checklistCardLabel({ done: 2, total: 3 })).toBe('Checklist, 2 de 3');
    expect(checklistCardLabel({ done: 0, total: 0 })).toBe('Checklist');
  });
});
