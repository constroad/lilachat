import { describe, expect, it } from 'vitest';
import { bubbleTakesWholeRow, cardGoesBare, colorDeAutor, dondeVaLaHora, mostrarAutor, radiosDeBurbuja, CANTIDAD_DE_COLORES_DE_AUTOR } from './burbuja';

/**
 * One UI (José 15/12, prototype `out_o9/v5`): radius 20, a run of the same author
 * groups with inner corners of 6 and only the LAST one carries the tail (6).
 */
describe('radiosDeBurbuja', () => {
  it('suelta (sin vecinos del mismo autor): redonda con la cola abajo del lado del autor', () => {
    expect(radiosDeBurbuja({ mia: true, conAnterior: false, conSiguiente: false })).toEqual({
      arribaIzq: 20,
      arribaDer: 20,
      abajoIzq: 20,
      abajoDer: 6,
    });
  });

  it('propia en el medio de un bloque: esquinas internas de su lado en 6, sin cola', () => {
    expect(radiosDeBurbuja({ mia: true, conAnterior: true, conSiguiente: true })).toEqual({
      arribaIzq: 20,
      arribaDer: 6,
      abajoIzq: 20,
      abajoDer: 6,
    });
  });

  it('ajena primera del bloque: arriba redonda, abajo interna (sigue otra)', () => {
    expect(radiosDeBurbuja({ mia: false, conAnterior: false, conSiguiente: true })).toEqual({
      arribaIzq: 20,
      arribaDer: 20,
      abajoIzq: 6,
      abajoDer: 20,
    });
  });

  it('ajena última del bloque: lleva la cola abajo a la izquierda', () => {
    expect(radiosDeBurbuja({ mia: false, conAnterior: true, conSiguiente: false }).abajoIzq).toBe(6);
  });

  it('solo una foto o un video: radio 18 sin cola, como `.media` del prototipo', () => {
    expect(radiosDeBurbuja({ mia: true, conAnterior: false, conSiguiente: false, soloMedia: true })).toEqual({
      arribaIzq: 18,
      arribaDer: 18,
      abajoIzq: 18,
      abajoDer: 18,
    });
  });

  it('una foto dentro de un bloque conserva sus esquinas internas', () => {
    expect(radiosDeBurbuja({ mia: false, conAnterior: true, conSiguiente: true, soloMedia: true })).toEqual({
      arribaIzq: 6,
      arribaDer: 18,
      abajoIzq: 6,
      abajoDer: 18,
    });
  });
});

describe('mostrarAutor', () => {
  it('en un grupo, solo la PRIMERA burbuja ajena del bloque lleva el nombre', () => {
    expect(mostrarAutor({ esGrupo: true, mia: false, conAnterior: false })).toBe(true);
    expect(mostrarAutor({ esGrupo: true, mia: false, conAnterior: true })).toBe(false);
  });

  it('nunca en las propias ni en un 1:1', () => {
    expect(mostrarAutor({ esGrupo: true, mia: true, conAnterior: false })).toBe(false);
    expect(mostrarAutor({ esGrupo: false, mia: false, conAnterior: false })).toBe(false);
  });
});

describe('colorDeAutor', () => {
  it('la misma persona tiene siempre el mismo color', () => {
    expect(colorDeAutor('665f1a2b3c4d5e6f70818293')).toBe(colorDeAutor('665f1a2b3c4d5e6f70818293'));
  });

  it('está dentro de la paleta', () => {
    for (const id of ['a', '665f1a2b3c4d5e6f70818294', 'zzzzzz']) {
      const indice = colorDeAutor(id);
      expect(indice).toBeGreaterThanOrEqual(1);
      expect(indice).toBeLessThanOrEqual(CANTIDAD_DE_COLORES_DE_AUTOR);
    }
  });

  it('reparte: varias personas no caen todas en el mismo color', () => {
    const ids = ['665f1a2b3c4d5e6f70818291', '665f1a2b3c4d5e6f70818292', '665f1a2b3c4d5e6f70818293', '665f1a2b3c4d5e6f70818294'];
    expect(new Set(ids.map(colorDeAutor)).size).toBeGreaterThan(1);
  });
});

/**
 * La hora va en UN lugar (FL8; E2E del 17/10/2026: un texto pendiente o fallido
 * la mostraba dos veces — en el texto y otra vez en su propio renglón — desde FL3).
 */
describe('dondeVaLaHora', () => {
  it('texto, pendiente o no: dentro del texto, una sola vez', () => {
    expect(dondeVaLaHora({ conTexto: true, eliminado: false, fotoVisible: false })).toBe('en-el-texto');
  });

  it('foto con pie de foto: en el texto del pie, no también sobre la foto', () => {
    expect(dondeVaLaHora({ conTexto: true, eliminado: false, fotoVisible: true })).toBe('en-el-texto');
  });

  it('foto sin texto: encima de la foto', () => {
    expect(dondeVaLaHora({ conTexto: false, eliminado: false, fotoVisible: true })).toBe('sobre-la-foto');
  });

  it('voz, archivo o eliminado: en su propio renglón', () => {
    expect(dondeVaLaHora({ conTexto: false, eliminado: false, fotoVisible: false })).toBe('renglon-propio');
    expect(dondeVaLaHora({ conTexto: true, eliminado: true, fotoVisible: false })).toBe('renglon-propio');
  });
});

/** José 15/12: take the bot's card out of the bubble, as the prototype. */
describe('cardGoesBare', () => {
  it('a bot card goes bare; a deleted one or one quoting something keeps its bubble', () => {
    expect(cardGoesBare({ hasCard: true, deleted: false, quotes: false })).toBe(true);
    expect(cardGoesBare({ hasCard: true, deleted: true, quotes: false })).toBe(false);
    expect(cardGoesBare({ hasCard: true, deleted: false, quotes: true })).toBe(false);
    expect(cardGoesBare({ hasCard: false, deleted: false, quotes: false })).toBe(false);
    expect(cardGoesBare({ hasCard: true, deleted: false, quotes: false, hasLineAbove: true })).toBe(false);
  });
});

describe('bubbleTakesWholeRow', () => {
  it('a bot card and a stored note link may take the whole row; any other bubble keeps 80 %', () => {
    expect(bubbleTakesWholeRow({ storedNoteLink: false, botCard: true })).toBe(true);
    expect(bubbleTakesWholeRow({ storedNoteLink: true, botCard: false })).toBe(true);
    expect(bubbleTakesWholeRow({ storedNoteLink: false, botCard: false })).toBe(false);
  });
});
