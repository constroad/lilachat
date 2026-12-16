import { describe, expect, it } from 'vitest';
import { asistentesPorRespuesta, cuandoDelEvento, eventOrigin, resumenDeRsvp, terminaPorDefecto } from './eventos.js';

const YO = '665f1a2b3c4d5e6f70818293';
const WILSON = '665f1a2b3c4d5e6f70818294';
const MARIA = '665f1a2b3c4d5e6f70818295';
const agenda = new Map([['960397018', 'Wilson Zamora']]);
const personas = {
  [YO]: { phone: '902049935' },
  [WILSON]: { phone: '960397018' },
  [MARIA]: { phone: '900000002', name: 'María' },
};

/** «Sin hora de fin» (FL10): el diseño dice «Ends at 10:00 PM». */
describe('cuandoDelEvento', () => {
  const ahora = new Date('2026-10-18T10:00:00');

  it('sin fin, solo el comienzo', () => {
    expect(cuandoDelEvento('2026-10-18T19:00:00', undefined, ahora)).toMatch(/^Hoy, 7:00/);
  });

  it('el mismo día: «Hoy, 7:00 p. m. – 10:00 p. m.»', () => {
    expect(cuandoDelEvento('2026-10-18T19:00:00', '2026-10-18T22:00:00', ahora)).toMatch(/^Hoy, 7:00.+ – 10:00/);
  });

  it('otro día: el fin con su fecha', () => {
    expect(cuandoDelEvento('2026-10-18T22:00:00', '2026-10-19T02:00:00', ahora)).toMatch(/– Mañana, 2:00/);
  });
});

describe('terminaPorDefecto', () => {
  it('dos horas después del comienzo', () => {
    expect(terminaPorDefecto(new Date('2026-10-18T19:00:00')).getHours()).toBe(21);
  });
});

/** «Sin detalle para quien no lo creó: en qué chat» (FL10). */
describe('eventOrigin', () => {
  it('in a group: the group and who made it, with my address book', () => {
    expect(eventOrigin({ chat: { kind: 'group', name: 'Familia' }, creatorId: WILSON, people: personas, me: YO, agenda })).toEqual({ chat: 'Familia', by: 'Lo creó Wilson Zamora' });
  });

  it('mine, in a 1:1 chat', () => {
    expect(eventOrigin({ chat: { kind: 'direct', phone: '960397018' }, creatorId: YO, people: personas, me: YO, agenda })).toEqual({ chat: 'Wilson Zamora', by: 'Lo creaste tú' });
  });

  it('invited from outside the chat: who invited me', () => {
    expect(eventOrigin({ creatorId: MARIA, invitedBy: WILSON, people: personas, me: YO, agenda })).toEqual({ chat: '', by: 'Wilson Zamora te invitó' });
  });
});

/** «Quiénes van» (FL10): por respuesta, «Tú» primero. */
describe('asistentesPorRespuesta', () => {
  it('agrupa, nombra y omite los grupos vacíos', () => {
    const grupos = asistentesPorRespuesta({
      asistentes: [
        { userId: WILSON, rsvp: 'yes' },
        { userId: YO, rsvp: 'yes' },
        { userId: MARIA },
      ],
      personas,
      yo: YO,
      agenda,
    });

    expect(grupos).toEqual([
      { clave: 'yes', titulo: 'Van', nombres: ['Tú', 'Wilson Zamora'] },
      { clave: 'pending', titulo: 'Sin responder', nombres: ['María'] },
    ]);
  });
});

/**
 * El resumen de quién va, el MISMO en la Agenda y en la tarjeta del chat
 * (FL13d): la Agenda decía «1 van» y el chat «1 va».
 */
describe('resumenDeRsvp', () => {
  it('singular and plural, without what is zero', () => {
    expect(resumenDeRsvp({ yes: 1, maybe: 0, no: 0, pending: 3 })).toBe('1 va');
    expect(resumenDeRsvp({ yes: 8, maybe: 2, no: 0, pending: 0 })).toBe('8 van, 2 tal vez');
    expect(resumenDeRsvp({ yes: 0, maybe: 0, no: 1, pending: 2 })).toBe('1 no va');
    expect(resumenDeRsvp({ yes: 2, maybe: 0, no: 3, pending: 2 })).toBe('2 van, 3 no van');
  });

  it('nobody yet: how many are missing', () => {
    expect(resumenDeRsvp({ yes: 0, maybe: 0, no: 0, pending: 4 })).toBe('4 sin responder');
    expect(resumenDeRsvp({ yes: 0, maybe: 0, no: 0, pending: 0 })).toBe('Nadie respondió todavía');
  });
});

describe('asistentesPorRespuesta in the web detail (pending 10, design w3c-web-agenda)', () => {
  it('with includeEmpty, Van, Tal vez and No van always show; Sin responder only with someone', () => {
    const people = { a: { phone: '987654321', name: 'Ana' } };
    const groups = asistentesPorRespuesta({ asistentes: [{ userId: 'a', rsvp: 'yes' }], personas: people, yo: 'yo', agenda: new Map(), includeEmpty: true });
    expect(groups.map((group) => [group.clave, group.nombres.length])).toEqual([['yes', 1], ['maybe', 0], ['no', 0]]);
  });
});
