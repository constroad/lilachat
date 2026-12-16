import { describe, expect, it } from 'vitest';
import { attendeesView, eventHours, reminderMoment } from './pendingRows.js';
import type { AgendaReminder } from './tiposDeAgenda.js';

const NOW = new Date(2026, 11, 16, 10, 0);
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
/** Intl puts narrow no-break spaces in «p. m.». */
const plain = (text: string) => text.replace(/[  ]/g, ' ');

describe('eventHours', () => {
  it('the day and the hours, «p. m.» said once', () => {
    expect(plain(eventHours({ startsAt: at(16, 15), endsAt: at(16, 16) }, { now: NOW }))).toBe('Hoy, 3:00 a 4:00 p. m.');
    expect(plain(eventHours({ startsAt: at(16, 11), endsAt: at(16, 13) }, { now: NOW }))).toBe('Hoy, 11:00 a. m. a 1:00 p. m.');
  });
  it('under «Hoy» or «Mañana» the day is not said again', () => {
    expect(plain(eventHours({ startsAt: at(16, 15), endsAt: at(16, 16) }, { now: NOW, dayless: true }))).toBe('3:00 a 4:00 p. m.');
    expect(plain(eventHours({ startsAt: at(17, 15) }, { now: NOW, dayless: true }))).toBe('3:00 p. m.');
  });
  it('ending another day, the end carries its own', () => {
    expect(plain(eventHours({ startsAt: at(16, 22), endsAt: at(17, 2) }, { now: NOW, dayless: true }))).toBe('10:00 p. m. a mañana, 2:00 a. m.');
  });
  it('an end that is not after the start is left out', () => {
    expect(plain(eventHours({ startsAt: at(16, 15), endsAt: at(16, 14) }, { now: NOW }))).toBe('Hoy, 3:00 p. m.');
  });
});

describe('reminderMoment', () => {
  const reminder = (over: Partial<AgendaReminder> = {}): AgendaReminder => ({ _id: 'r', title: 'Llamar', startsAt: at(16, 16), recurrence: 'once', active: true, ...over });
  it('today, only the hour; further on, the date', () => {
    expect(plain(reminderMoment(reminder(), new Date(at(16, 16)), 'hoy', NOW))).toBe('4:00 p. m.');
    expect(plain(reminderMoment(reminder(), new Date(at(19, 16)), 'semana', NOW))).toMatch(/^19 dic.*, 4:00 p\. m\.$/);
  });
  it('overdue: when it rang', () => {
    expect(plain(reminderMoment(reminder(), new Date(at(15, 16)), 'vencidos', NOW))).toBe('Sonó ayer, 4:00 p. m.');
  });
  it('one that repeats says how; turned off, its old date says nothing', () => {
    expect(plain(reminderMoment(reminder({ recurrence: 'daily' }), new Date(at(17, 11)), 'manana', NOW))).toBe('Diario, 11:00 a. m.');
    expect(plain(reminderMoment(reminder({ recurrence: 'daily', active: false }), new Date(at(2, 11)), 'apagados', NOW))).toBe('Diario, 11:00 a. m.');
    expect(plain(reminderMoment(reminder({ active: false }), new Date(at(15, 11)), 'apagados', NOW))).toBe('Ayer, 11:00 a. m.');
  });
});

describe('attendeesView', () => {
  const people = (count: number) => Array.from({ length: count }, (_, index) => `P${index}`);
  it('a few who go, and the rest behind «Ver todas las respuestas»', () => {
    expect(attendeesView([{ clave: 'yes', titulo: 'Van', nombres: people(8) }])).toEqual({ going: 8, shown: ['P0', 'P1'], invited: 8, hasMore: true });
  });
  it('there is more when someone answered something else', () => {
    expect(attendeesView([{ clave: 'yes', titulo: 'Van', nombres: people(1) }, { clave: 'pending', titulo: 'Sin responder', nombres: people(3) }])).toMatchObject({ going: 1, invited: 4, hasMore: true });
  });
  it('nothing to open when all are in sight', () => {
    expect(attendeesView([{ clave: 'yes', titulo: 'Van', nombres: people(2) }]).hasMore).toBe(false);
    expect(attendeesView([])).toEqual({ going: 0, shown: [], invited: 0, hasMore: false });
  });
});
