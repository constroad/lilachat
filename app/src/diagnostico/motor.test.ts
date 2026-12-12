import { describe, expect, it } from 'vitest';
import { agregar, entradaDeError, esEntrada, MAX_ENTRADAS, tocaEnviar, type EntradaDiagnostico } from './motor';
import { withoutSent } from './motor';
import { BACKGROUND_GRACE_MS, backgroundMsAt, enterBackground, enterForeground, honestDuration, ledgerAtStart, MAX_STOPWATCH_MS } from './motor';

const perf = (op: string, cuando = 1): EntradaDiagnostico => ({ tipo: 'perf', cuando, op, ms: 10 });

/**
 * El diagnóstico a LilaStore (rn-app-loop §10, patrón de Lilafotos): un buffer
 * rotativo de errores y tiempos que se sube solo. El motor es puro; el resto
 * (AsyncStorage, red, AppState) vive en `diagnostico.ts`.
 */
describe('agregar (buffer rotativo)', () => {
  it('agrega al final', () => {
    const resultado = agregar([perf('a')], perf('b'));
    expect(resultado.map((e) => (e.tipo === 'perf' ? e.op : ''))).toEqual(['a', 'b']);
  });

  it('recorta a las últimas `max`, tirando lo más viejo', () => {
    const base = Array.from({ length: 5 }, (_, i) => perf(`op${i}`, i));

    const resultado = agregar(base, perf('nuevo', 99), 3);

    expect(resultado.map((e) => (e.tipo === 'perf' ? e.op : ''))).toEqual(['op3', 'op4', 'nuevo']);
  });

  it('no muta el buffer original', () => {
    const base = [perf('a')];
    agregar(base, perf('b'));
    expect(base).toHaveLength(1);
  });

  it('el tope por defecto es MAX_ENTRADAS', () => {
    const base = Array.from({ length: MAX_ENTRADAS }, (_, i) => perf(`op${i}`, i));

    const resultado = agregar(base, perf('ultimo', 999));

    expect(resultado).toHaveLength(MAX_ENTRADAS);
    expect(resultado[0]).toMatchObject({ op: 'op1' });
  });
});

describe('entradaDeError', () => {
  it('toma message y stack de un Error', () => {
    const entrada = entradaDeError(new Error('se rompió'), 'chat', 123);
    expect(entrada).toMatchObject({ tipo: 'error', cuando: 123, mensaje: 'se rompió', origen: 'chat' });
    expect(typeof entrada.stack).toBe('string');
  });

  it('un valor que no es Error se vuelve texto', () => {
    expect(entradaDeError('cualquier cosa')).toMatchObject({ mensaje: 'cualquier cosa' });
    expect(entradaDeError(null).tipo).toBe('error');
  });

  it('acota el mensaje largo: no se guardan novelas', () => {
    expect(entradaDeError(new Error('x'.repeat(2000))).mensaje.length).toBeLessThanOrEqual(500);
  });

  /** Un mensaje de error puede traer un JWT o un teléfono pegado: se tachan. */
  it('tacha tokens y teléfonos del mensaje', () => {
    const entrada = entradaDeError(
      new Error('401 con eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc123 para 902049935')
    );
    expect(entrada.mensaje).not.toContain('eyJhbGci');
    expect(entrada.mensaje).not.toContain('902049935');
  });

  it('sin origen no mete la clave', () => {
    expect('origen' in entradaDeError(new Error('x'))).toBe(false);
  });
});

describe('esEntrada', () => {
  it('acepta errores y tiempos, rechaza basura de un log corrupto', () => {
    expect(esEntrada(perf('a'))).toBe(true);
    expect(esEntrada({ tipo: 'error', cuando: 1, mensaje: 'x' })).toBe(true);
    expect(esEntrada({ tipo: 'otro' })).toBe(false);
    expect(esEntrada(null)).toBe(false);
  });
});

describe('tocaEnviar', () => {
  it('con algo acumulado y pasado el mínimo: sí', () => {
    expect(tocaEnviar({ ahora: 120_000, ultimoEnvio: 0, cantidad: 3 })).toBe(true);
  });

  it('sin nada acumulado: no (un POST vacío es gasto puro)', () => {
    expect(tocaEnviar({ ahora: 120_000, ultimoEnvio: 0, cantidad: 0 })).toBe(false);
  });

  it('antes del minuto desde el último: no (alternar de app no spamea)', () => {
    expect(tocaEnviar({ ahora: 30_000, ultimoEnvio: 0, cantidad: 3 })).toBe(false);
  });
});

/**
 * LilaStore, 12/12: the whole log went up on every trip to the background and the store kept
 * each copy — one «unauthorized» of a phone arrived 15 times. Only what was not sent goes.
 */
describe('withoutSent', () => {
  const perf = (cuando: number): EntradaDiagnostico => ({ tipo: 'perf', cuando, op: 'x', ms: 1 });

  it('drops what the store accepted and keeps what came in during the send', () => {
    const [a, b, c] = [perf(1), perf(2), perf(3)];
    expect(withoutSent([a, b, c], [a, b])).toEqual([c]);
  });

  it('two entries with the same time are two entries: only the sent one leaves', () => {
    const [first, twin] = [perf(5), perf(5)];
    const left = withoutSent([first, twin], [first]);
    expect(left).toHaveLength(1);
    expect(left[0]).toBe(twin);
  });

  it('nothing sent leaves the queue as it was', () => {
    const pending = [perf(1), perf(2)];
    expect(withoutSent(pending, [])).toEqual(pending);
  });
});

const HOUR_MS = 60 * 60 * 1000;

/**
 * LilaStore, 03/12: `aviso-montado` up to ~18 h, `arranque-a-lista` ~16 h and `hilo-js` ~1 h, with sane
 * medians. Those clocks ran across hours in the background (a process started by a push or kept
 * alive by the service) or across a sleep: they are not how long anything took.
 */
describe('background ledger', () => {
  it('a process started in front has no background time', () => {
    // Arrange
    const ledger = ledgerAtStart('active', 1_000);
    // Act
    const background = backgroundMsAt(ledger, 1_000 + HOUR_MS);
    // Assert
    expect(background).toBe(0);
  });

  it('a process started in the background counts from its start until it comes to the front', () => {
    // Arrange
    const ledger = ledgerAtStart('background', 1_000);
    // Act
    const inFront = enterForeground(ledger, 1_000 + HOUR_MS);
    // Assert
    expect(backgroundMsAt(ledger, 1_000 + 500)).toBe(500);
    expect(backgroundMsAt(inFront, 1_000 + 2 * HOUR_MS)).toBe(HOUR_MS);
  });

  it('adds every trip to the background, the one under way included', () => {
    // Arrange
    let ledger = ledgerAtStart('active', 0);
    // Act
    ledger = enterBackground(ledger, 100);
    ledger = enterForeground(ledger, 400);
    ledger = enterBackground(ledger, 1_000);
    // Assert
    expect(backgroundMsAt(ledger, 1_200)).toBe(500);
  });

  it('a repeated event does not count twice nor reset the trip under way', () => {
    // Arrange
    let ledger = ledgerAtStart('active', 0);
    // Act
    ledger = enterBackground(ledger, 100);
    ledger = enterBackground(ledger, 300);
    ledger = enterForeground(ledger, 400);
    ledger = enterForeground(ledger, 900);
    // Assert
    expect(backgroundMsAt(ledger, 1_000)).toBe(300);
  });
});

describe('honestDuration', () => {
  it('a measurement wholly in front is reported as it is', () => {
    expect(honestDuration({ ms: 647, backgroundMs: 0 })).toBe(647);
  });

  it('one that spanned a trip to the background is discarded', () => {
    expect(honestDuration({ ms: 65_921_194, backgroundMs: 65_900_000 })).toBeNull();
    expect(honestDuration({ ms: 3_000, backgroundMs: BACKGROUND_GRACE_MS + 1 })).toBeNull();
  });

  it('the late first «active» of a cold start is tolerated', () => {
    expect(honestDuration({ ms: 1_200, backgroundMs: 800 })).toBe(1_200);
    expect(honestDuration({ ms: 4_000, backgroundMs: BACKGROUND_GRACE_MS })).toBe(4_000);
  });

  it('one past the cap is discarded even with no background seen (a sleep with no AppState change)', () => {
    expect(honestDuration({ ms: 3_805_535, backgroundMs: 0 })).toBeNull();
    expect(honestDuration({ ms: MAX_STOPWATCH_MS, backgroundMs: 0 })).toBe(MAX_STOPWATCH_MS);
  });

  it('a clock that went back is discarded', () => {
    expect(honestDuration({ ms: -5, backgroundMs: 0 })).toBeNull();
  });
});
