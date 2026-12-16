import { describe, expect, it } from 'vitest';
import { reminderBody, reminderChanged, reminderDraftOf } from './reminderForm.js';
import type { AgendaReminder } from './tiposDeAgenda.js';

const NOW = new Date(2026, 11, 16, 10, 20);
const saved: AgendaReminder = { _id: 'r1', title: 'Pagar la luz', startsAt: new Date(2026, 11, 17, 9, 0).toISOString(), recurrence: 'monthly', repeat: { monthDay: 'last' }, active: true, location: 'Banco' };

describe('reminderDraftOf', () => {
  it('a new one starts at the next hour, once, warning 15 minutes before', () => {
    expect(reminderDraftOf(undefined, NOW)).toEqual({ title: '', note: '', startsAt: new Date(2026, 11, 16, 11, 0), recurrence: 'once', repeat: undefined, advance: [15], location: '' });
  });
  it('one being edited shows what it has, without adding the usual advance', () => {
    expect(reminderDraftOf(saved, NOW)).toMatchObject({ title: 'Pagar la luz', recurrence: 'monthly', repeat: { monthDay: 'last' }, advance: [], location: 'Banco' });
  });
});

describe('reminderBody', () => {
  it('travels trimmed; once carries an empty rule, so the stored one is cleared', () => {
    const body = reminderBody({ ...reminderDraftOf(saved, NOW), title: ' Pagar ', recurrence: 'once' });
    expect(body).toMatchObject({ title: 'Pagar', note: '', location: 'Banco', recurrence: 'once', repeat: {} });
  });
  it('monthly on its day is anchored to the day it starts', () => {
    expect(reminderBody({ ...reminderDraftOf(saved, NOW), repeat: { monthDay: 'same' } }).repeat).toEqual({ monthDay: 'same', day: 17 });
  });
});

describe('reminderChanged', () => {
  it('says when leaving would lose something written', () => {
    expect(reminderChanged(reminderDraftOf(undefined, NOW))).toBe(false);
    expect(reminderChanged({ ...reminderDraftOf(undefined, NOW), note: 'Llevar recibo' })).toBe(true);
    expect(reminderChanged(reminderDraftOf(saved, NOW), saved)).toBe(false);
    expect(reminderChanged({ ...reminderDraftOf(saved, NOW), location: '' }, saved)).toBe(true);
  });
});
