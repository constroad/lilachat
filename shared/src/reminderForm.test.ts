import { describe, expect, it } from 'vitest';
import { reminderBody, reminderChanged, reminderDraftOf, showsDeleteAfter } from './reminderForm.js';
import type { AgendaReminder } from './tiposDeAgenda.js';

const NOW = new Date(2026, 11, 16, 10, 20);
const saved: AgendaReminder = { _id: 'r1', title: 'Pagar la luz', startsAt: new Date(2026, 11, 17, 9, 0).toISOString(), recurrence: 'monthly', repeat: { monthDay: 'last' }, active: true, location: 'Banco' };

describe('reminderDraftOf', () => {
  it('a new one starts at the next hour, once, warning 15 minutes before', () => {
    expect(reminderDraftOf(undefined, NOW)).toEqual({ title: '', note: '', startsAt: new Date(2026, 11, 16, 11, 0), recurrence: 'once', repeat: undefined, advance: [15], location: '', deleteAfter: true });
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

/** José 17/12: «crear de una sola vez: ocurre y eliminarse». */
describe('deleteAfter', () => {
  const once: AgendaReminder = { ...saved, recurrence: 'once', repeat: undefined };

  it('starts on in a new one, and off in one saved before it existed', () => {
    expect(reminderDraftOf(undefined, NOW).deleteAfter).toBe(true);
    expect(reminderDraftOf(once, NOW).deleteAfter).toBe(false);
    expect(reminderDraftOf({ ...once, deleteAfter: true }, NOW).deleteAfter).toBe(true);
  });
  it('is offered and sent as on only while it rings once', () => {
    const fresh = reminderDraftOf(undefined, NOW);
    expect(showsDeleteAfter(fresh)).toBe(true);
    expect(reminderBody(fresh).deleteAfter).toBe(true);
    expect(showsDeleteAfter({ recurrence: 'daily' })).toBe(false);
    expect(reminderBody({ ...fresh, recurrence: 'daily' }).deleteAfter).toBe(false);
  });
  it('moving the switch is a change that leaving would lose', () => {
    expect(reminderChanged({ ...reminderDraftOf(undefined, NOW), deleteAfter: false })).toBe(true);
    expect(reminderChanged({ ...reminderDraftOf(once, NOW), deleteAfter: true }, once)).toBe(true);
    expect(reminderChanged(reminderDraftOf(once, NOW), once)).toBe(false);
  });
});
