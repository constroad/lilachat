import { describe, expect, it } from 'vitest';
import { locationCardWords } from './locationCard.js';

const now = new Date('2026-12-17T13:00:00Z');
const clock = (iso: string) => iso.slice(11, 16);
const point = { lat: -12, lng: -77 };

describe('the two lines of a location card', () => {
  it('the address wins over the accuracy; with neither there is one line', () => {
    expect(locationCardWords({ ...point, accuracy: 4, address: 'Av. Larco 1150, Miraflores' }, now, clock)).toEqual({ title: 'Ubicación', line: 'Av. Larco 1150, Miraflores' });
    expect(locationCardWords({ ...point, accuracy: 4 }, now, clock)).toEqual({ title: 'Ubicación', line: 'Precisión 4 m' });
    expect(locationCardWords(point, now, clock)).toEqual({ title: 'Ubicación', line: null });
  });

  it('a live one says until when, and then that it ended', () => {
    const live = { ...point, accuracy: 4, liveUntil: '2026-12-17T14:00:00Z' };
    expect(locationCardWords(live, now, clock)).toEqual({ title: 'Ubicación en tiempo real', line: 'Hasta las 14:00' });
    expect(locationCardWords({ ...live, endedAt: '2026-12-17T12:59:00Z' }, now, clock).line).toBe('Ya no comparte su ubicación');
  });

  it('a place with a name shows it', () => {
    expect(locationCardWords({ ...point, name: 'Planta de asfalto' }, now, clock).title).toBe('Planta de asfalto');
  });
});
