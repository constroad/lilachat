import { describe, expect, it } from 'vitest';
import { eventChanged, eventCreateBody, eventDraftOf, eventEditBody, eventProblem } from './eventForm.js';
import type { AgendaEvent } from './tiposDeAgenda.js';

const NOW = new Date(2026, 11, 16, 10, 20);
const saved: AgendaEvent = {
  id: 'e1',
  chatId: 'c1',
  title: 'Reunión de obra',
  startsAt: new Date(2026, 11, 17, 15, 0).toISOString(),
  endsAt: new Date(2026, 11, 17, 16, 0).toISOString(),
  location: 'Oficina',
  rsvpSummary: { yes: 1, maybe: 0, no: 0, pending: 0 },
  myRsvp: 'yes',
  mio: true,
  remindGuests: false,
};

describe('eventDraftOf', () => {
  it('a new one starts at the next full hour, without an end, and warns an hour before', () => {
    const draft = eventDraftOf(undefined, NOW);
    expect(draft).toEqual({ title: '', description: '', location: '', startsAt: new Date(2026, 11, 16, 11, 0), endsAt: null, remindGuests: true, guestsCanInvite: false });
  });

  it('one being edited brings what it has', () => {
    const draft = eventDraftOf(saved, NOW);
    expect(draft.title).toBe('Reunión de obra');
    expect(draft.endsAt).toEqual(new Date(2026, 11, 17, 16, 0));
    expect(draft.remindGuests).toBe(false);
  });
});

describe('eventProblem', () => {
  const draft = { ...eventDraftOf(undefined, NOW), title: 'Reunión' };
  it('asks for a name, a date that comes and an end after the start', () => {
    expect(eventProblem({ ...draft, title: '  ' }, NOW)).toBe('Ponle un nombre al evento.');
    expect(eventProblem({ ...draft, startsAt: new Date('nada') }, NOW)).toBe('Elige cuándo es.');
    expect(eventProblem({ ...draft, startsAt: new Date(2026, 11, 16, 9, 0) }, NOW)).toBe('Esa hora ya pasó. Elige una que venga.');
    expect(eventProblem({ ...draft, endsAt: draft.startsAt }, NOW)).toBe('La hora de fin tiene que ser después del inicio.');
    expect(eventProblem({ ...draft, endsAt: new Date('nada') }, NOW)).toBe('La hora de fin tiene que ser después del inicio.');
  });
  it('a complete one has none', () => {
    expect(eventProblem(draft, NOW)).toBeNull();
  });
});

describe('what travels', () => {
  it('a new one leaves out what is empty', () => {
    const body = eventCreateBody({ ...eventDraftOf(undefined, NOW), title: ' Reunión ' }, 'c1');
    expect(body).toEqual({ chatId: 'c1', title: 'Reunión', description: undefined, location: undefined, startsAt: new Date(2026, 11, 16, 11, 0).toISOString(), endsAt: undefined, remindGuests: true, guestsCanInvite: false });
  });

  it('an edited one sends what is empty, so the server clears it', () => {
    const body = eventEditBody({ ...eventDraftOf(saved, NOW), location: ' ', endsAt: null });
    expect(body).toEqual({ title: 'Reunión de obra', description: '', location: '', startsAt: saved.startsAt, endsAt: '', remindGuests: false });
  });
});

describe('eventChanged', () => {
  it('says when leaving would lose something written', () => {
    const empty = eventDraftOf(undefined, NOW);
    expect(eventChanged(empty)).toBe(false);
    expect(eventChanged({ ...empty, location: 'Oficina' })).toBe(true);
    expect(eventChanged(eventDraftOf(saved, NOW), saved)).toBe(false);
    expect(eventChanged({ ...eventDraftOf(saved, NOW), title: 'Otra' }, saved)).toBe(true);
  });
});
