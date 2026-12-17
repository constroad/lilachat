import { describe, expect, it } from 'vitest';
import { bootTraceLine } from './bootTraceRoute.js';

/** José 17/12: a slow opening on his phone, and nothing in the log said where it waited. */
describe('the line of a slow opening', () => {
  it('keeps the known marks, in their order, with the end of the user id', () => {
    expect(bootTraceLine('6b2468daa847b9dcd6ce7880', { marks: { 'renewal-ok': 1200.4, rows: 41000 }, standalone: true })).toBe('[web-boot] user=…ce7880 pwa=1 renewal-ok:1200 rows:41000');
  });

  it('drops what it does not know, a text, a negative or an absurd time', () => {
    expect(bootTraceLine('u1', { marks: { name: 'José', rows: -1, socket: 'x', 'list-fetched': 99_999_999 } })).toBeNull();
    expect(bootTraceLine('u1', null)).toBeNull();
  });
});
