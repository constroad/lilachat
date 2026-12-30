import { describe, expect, it } from 'vitest';
import type { WorkMap } from './workMap.js';
import { CARD_ACTIONS, carouselHeader, carouselNext, workCarouselOf } from './workCarousel.js';

/** José 30/12 («no es intuitivo cambiar entre partidas… tengo que dar click al botón cambiar»): one card per work. */
const line = [{ lat: -12, lng: -77 }, { lat: -12, lng: -76.999 }];
const MAP: WorkMap = {
  streets: [
    { id: 't1', name: 'Tramo 1', line, lengthM: 700, widthM: 6 },
    { id: 't3', name: 'Tramo 3', line, lengthM: 734, widthM: 6 },
  ],
  scopes: [
    { id: 's1', streetId: 't1', fromM: 0, toM: 700, workIds: ['imp', 'car'] },
    { id: 's3', streetId: 't3', fromM: 0, toM: 734, workIds: ['imp', 'car'] },
  ],
  progress: [
    { streetId: 't1', workId: 'imp', fromM: 0, toM: 700, date: '2026-12-20', rework: false },
    { streetId: 't3', workId: 'imp', fromM: 0, toM: 704, date: '2026-12-28', rework: false },
    { streetId: 't1', workId: 'car', fromM: 0, toM: 700, date: '2026-12-29', rework: false },
  ],
  works: [{ id: 'imp', name: 'Imprimación asfáltica con MC30', color: '#2563eb' }, { id: 'car', name: 'Colocación de carpeta asfáltica e=2"', color: '#16a34a' }, { id: 'mov', name: 'Movilización', color: '#64748b' }],
  stages: [],
};

describe('workCarouselOf', () => {
  it('gives one card per work on the map, in the map order, with its figure and the picked one marked', () => {
    // Act
    const cards = workCarouselOf(MAP, null, 'car');
    // Assert
    expect(cards.map((card) => card.workId)).toEqual(['imp', 'car']);
    expect(cards[0]).toMatchObject({ name: 'Imprimación asfáltica con MC30', color: '#2563eb', percentText: '98 %', selected: false });
    expect(cards[0]!.headline).toMatch(/de 8\s604 m²$/);
    expect(cards[1]).toMatchObject({ percentText: '49 %', selected: true });
  });

  it('a work with no street (Movilización) has no card: it has nothing to show on the map', () => {
    expect(workCarouselOf(MAP, null, 'imp').some((card) => card.workId === 'mov')).toBe(false);
  });
});

describe('carousel header and arrows', () => {
  it('says where you are and that it slides; wide screens list them all', () => {
    expect(carouselHeader(0, 2, false)).toBe('Trabajo 1 de 2 · desliza para cambiar');
    expect(carouselHeader(1, 2, true)).toBe('Avance por trabajo · toca uno');
    expect(carouselHeader(0, 1, false)).toBe('Avance del trabajo');
  });

  it('the arrows move one card and stop at the ends', () => {
    const cards = workCarouselOf(MAP, null, 'imp');
    expect(carouselNext(cards, 'imp', 1)).toBe('car');
    expect(carouselNext(cards, 'car', 1)).toBeNull();
    expect(carouselNext(cards, 'imp', -1)).toBeNull();
  });

  it('the card keeps the two actions of the day', () => {
    expect(CARD_ACTIONS).toEqual({ field: 'Recorrer obra', record: 'Registrar avance' });
  });
});
