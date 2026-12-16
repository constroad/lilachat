import { describe, expect, it } from 'vitest';
import { showsOffline } from './conexion';

describe('showsOffline', () => {
  it('sin red, se dice enseguida', () => {
    expect(showsOffline({ enLinea: false, socketConectado: false, sinSocketDesdeMs: 0, ahora: 0 })).toBe(true);
  });

  it('con red y socket, nada', () => {
    expect(showsOffline({ enLinea: true, socketConectado: true, sinSocketDesdeMs: null, ahora: 10_000 })).toBe(false);
  });

  it('un corte del socket de un par de segundos (reconexión) no asusta a nadie', () => {
    expect(showsOffline({ enLinea: true, socketConectado: false, sinSocketDesdeMs: 1000, ahora: 3000 })).toBe(false);
  });

  it('back in the app, the count starts again: the phone had stopped the clock and cut the socket (José 16/12)', () => {
    const asleep = { enLinea: true, socketConectado: false, sinSocketDesdeMs: 1000 };
    expect(showsOffline({ ...asleep, volvioMs: 60_000, ahora: 61_000 })).toBe(false);
    expect(showsOffline({ ...asleep, volvioMs: 60_000, ahora: 65_001 })).toBe(true);
    // A phone waking up says it has no network for a moment.
    expect(showsOffline({ ...asleep, enLinea: false, volvioMs: 60_000, ahora: 61_000 })).toBe(false);
  });

  it('sin socket por más de 5 s con «red», sí: el server no contesta', () => {
    expect(showsOffline({ enLinea: true, socketConectado: false, sinSocketDesdeMs: 1000, ahora: 7000 })).toBe(true);
  });
});
