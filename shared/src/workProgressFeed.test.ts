import { describe, expect, it } from 'vitest';
import { workMapOf, type WorkMap } from './workMap.js';
import type { ByApproveList } from './workByApprove.js';
import { FEED_PILL, FEED_RANGES, feedCounts, feedInRange, feedPhotoCount, feedPhotoFiles, feedSummaryOf, feedWhen, progressFeedOf } from './workProgressFeed.js';

/** Design ma05 (José 28/11): every progress of the work, today, this week or all, with its state. */
const line = [{ lat: -12, lng: -77 }, { lat: -12, lng: -76.997 }];
const TODAY = '2026-11-28';

const mapOf = (): WorkMap => {
  const map = workMapOf({
    workStreets: {
      streets: [{ _id: 's1', name: 'Jr. Progreso', geometry: line, lengthM: 284, widthM: 6 }, { _id: 's2', name: 'Av. Lima', geometry: line, lengthM: 400 }],
      scopes: [{ _id: 'c1', streetId: 's1', fromM: 0, toM: 284, tagIds: ['imp', 'car'], partidaIds: [] }],
      progress: [
        { streetId: 's1', tagId: 'car', fromM: 0, toM: 60, date: '2026-11-27' },
        { streetId: 's1', tagId: 'imp', fromM: 0, toM: 40, date: '2026-11-01' },
      ],
      tags: [{ _id: 'imp', name: 'Imprimación', color: '#d97706', order: 1 }, { _id: 'car', name: 'Carpeta 2"', color: '#2563eb', order: 2 }],
      stages: [],
    },
  });
  if (!map) throw new Error('expected a map');
  return map;
};

const list: ByApproveList = {
  total: 4,
  items: [
    { id: 'a2', state: 'pendiente', date: TODAY, streetId: 's1', fromM: 120, toM: 166, workId: 'imp', quantity: 46, author: 'Juan Quispe', own: true, rejectNote: null },
    { id: 'a1', state: 'pendiente', date: TODAY, streetId: 's2', fromM: 330, toM: 410, workId: 'imp', quantity: 80, author: 'Juan Quispe', own: false, rejectNote: null },
    { id: 'a0', state: 'pendiente', date: '2026-11-26', streetId: 's1', fromM: 100, toM: 120, workId: 'imp', quantity: 20, author: 'Juan Quispe', own: true, rejectNote: null },
    { id: 'r1', state: 'rechazado', date: '2026-11-27', streetId: 's1', fromM: 0, toM: 40, workId: 'imp', quantity: 40, author: 'Rosa Huamán', own: false, rejectNote: 'La foto no muestra el tramo' },
  ],
};

describe('ma05: the feed', () => {
  it('merges what waits, what was refused and what was approved, newest first', () => {
    // Arrange / Act
    const cards = progressFeedOf(mapOf(), list, TODAY);
    // Assert
    expect(cards.map((card) => card.state)).toEqual(['pendiente', 'pendiente', 'rechazado', 'aprobado', 'pendiente', 'aprobado']);
    expect(cards[0]).toMatchObject({ id: 'a2', title: 'Imprimación · Jr. Progreso', color: '#d97706', stretch: '0+120 → 0+166', meters: '46 m', area: '276 m²', when: 'Hoy', author: 'Juan Quispe', pill: '', undoable: true, toM: 166 });
    expect(cards[1]).toMatchObject({ title: 'Imprimación · Av. Lima', area: null, undoable: false });
    expect(cards[2]).toMatchObject({ pill: 'DESHECHO', rejectNote: 'La foto no muestra el tramo', when: 'Ayer' });
    expect(cards[3]).toMatchObject({ title: 'Carpeta 2" · Jr. Progreso', pill: '', author: null, meters: '60 m' });
    expect(FEED_PILL).toEqual({ pendiente: '', aprobado: '', rechazado: 'DESHECHO' });
  });

  it('«Deshacer» for anyone only on the newest own pending one of each street and work', () => {
    const cards = progressFeedOf(mapOf(), list, TODAY);
    expect(cards.filter((card) => card.undoable).map((card) => card.id)).toEqual(['a2']);
  });

  it('an admin undoes any record that counts and has an id, never one already undone (José 28/11)', () => {
    // Arrange: Portal sends the id of what is done; the first one has it.
    const map = mapOf();
    const withId: WorkMap = { ...map, progress: [{ ...map.progress[0]!, id: 'p9' }, map.progress[1]!] };
    // Act
    const cards = progressFeedOf(withId, list, TODAY, true);
    // Assert
    expect(cards.filter((card) => card.undoable).map((card) => card.id)).toEqual(['a2', 'a1', 'p9', 'a0']);
  });

  it('lists once a pending record the map already counts', () => {
    // Arrange: the map with what Portal keeps pending folded in, as the boards pass it.
    const map = mapOf();
    const folded: WorkMap = { ...map, progress: [...map.progress, { id: 'a2', streetId: 's1', workId: 'imp', fromM: 120, toM: 166, date: TODAY, rework: false }] };
    // Act
    const cards = progressFeedOf(folded, list, TODAY);
    // Assert
    expect(cards.filter((card) => card.id === 'a2')).toHaveLength(1);
    expect(cards).toHaveLength(6);
  });

  it('without the list (an older Portal) it still shows what was approved', () => {
    expect(progressFeedOf(mapOf(), null, TODAY).map((card) => card.state)).toEqual(['aprobado', 'aprobado']);
  });

  it('a progress without stretch or of a work gone still reads', () => {
    const odd: ByApproveList = { total: 1, items: [{ id: 'x', state: 'pendiente', date: '', streetId: null, fromM: null, toM: null, workId: 'gone', quantity: 12, author: null, own: true, rejectNote: null }] };
    expect(progressFeedOf({ ...mapOf(), progress: [] }, odd, TODAY)[0]).toMatchObject({ title: 'Trabajo · Calle sin nombre', stretch: '', meters: '12 m', when: '', undoable: false });
  });
});

describe('the photos of a record (José 28/11: «Agregar foto»)', () => {
  it('carries the count Portal sent, 0 for a done record, and what was just added wins', () => {
    // Arrange
    const withPhotos: ByApproveList = { total: 1, items: [{ ...list.items[0]!, photos: 2 }] };
    // Act
    const cards = progressFeedOf(mapOf(), withPhotos, TODAY);
    // Assert
    expect(cards.find((card) => card.id === 'a2')?.photos).toBe(2);
    expect(cards.filter((card) => card.state === 'aprobado').every((card) => card.photos === 0)).toBe(true);
    expect(feedPhotoCount(cards[0]!, {})).toBe(cards[0]!.photos);
    expect(feedPhotoCount({ id: 'a2', photos: 2 }, { a2: 3 })).toBe(3);
    expect(feedPhotoCount({ id: 'a2', photos: 2 }, { a2: 1 })).toBe(2);
  });

  it('only a record Portal named can take a photo', () => {
    const cards = progressFeedOf(mapOf(), list, TODAY);
    expect(cards.find((card) => card.id === 'a2')?.photoable).toBe(true);
    expect(cards.find((card) => card.id === 'r1')?.photoable).toBe(false);
    expect(cards.filter((card) => card.id.startsWith('aprobado-')).every((card) => !card.photoable)).toBe(true);
  });
});

describe('ma05: Hoy / Semana / Todo', () => {
  it('filters by Lima day; the week is the last seven days; an undated one only in «Todo»', () => {
    const cards = progressFeedOf(mapOf(), list, TODAY);
    expect(feedInRange(cards, 'hoy', TODAY).map((card) => card.id)).toEqual(['a2', 'a1']);
    expect(feedInRange(cards, 'semana', TODAY)).toHaveLength(5);
    expect(feedInRange(cards, 'todo', TODAY)).toHaveLength(6);
    expect(feedCounts(cards, TODAY)).toEqual({ hoy: 2, semana: 5, todo: 6 });
    expect(FEED_RANGES.map((range) => range.label)).toEqual(['Hoy', 'Semana', 'Todo']);
  });

  it('the week crosses a month boundary', () => {
    const cards = progressFeedOf(mapOf(), { total: 1, items: [{ ...list.items[0]!, date: '2026-11-25' }] }, '2026-12-01');
    expect(feedInRange(cards, 'semana', '2026-12-01').map((card) => card.id)).toEqual(['aprobado-s1-car-0', 'a2']);
    expect(feedInRange(cards, 'semana', '2026-12-03').map((card) => card.id)).toEqual(['aprobado-s1-car-0']);
  });

  it('the summary adds metres and m² of what is not refused', () => {
    const cards = feedInRange(progressFeedOf(mapOf(), list, TODAY), 'hoy', TODAY);
    expect(feedSummaryOf(cards)).toEqual({ meters: '126', area: '276', count: '2 avances' });
    expect(feedSummaryOf([])).toEqual({ meters: '0', area: null, count: '0 avances' });
    expect(feedSummaryOf(cards.slice(0, 1)).count).toBe('1 avance');
  });

  it('«Hoy», «Ayer» or the day', () => {
    expect(feedWhen(TODAY, TODAY)).toBe('Hoy');
    expect(feedWhen('2026-11-27', TODAY)).toBe('Ayer');
    expect(feedWhen('2026-11-20', TODAY)).toBe('20 nov');
    expect(feedWhen('', TODAY)).toBe('');
  });
});

describe('progress history (historial_de_avances_de_obra, 28/11)', () => {
  it('shows an approved record of the history with its author, photos and «Deshacer» from puedeDeshacer', async () => {
    // Arrange
    const { byApproveOf } = await import('./workByApprove.js');
    const history = byApproveOf({
      total: 1,
      avances: [{ avanceId: '6b0afed55d78e3fcaad02765', estado: 'aprobado', fecha: '2026-11-28', calleId: 's1', desdeM: 0, hastaM: 52, tagId: 'imp', metrado: 208, autor: 'J zamora', propio: true, fotos: 3, puedeDeshacer: true }],
    });
    // Act
    const [card] = progressFeedOf(mapOf(), history, TODAY);
    // Assert
    expect(card).toMatchObject({ id: '6b0afed55d78e3fcaad02765', state: 'aprobado', pill: '', author: 'J zamora', photos: 3, photoable: true, undoable: true, stretch: '0+000 → 0+052' });
  });

  it('gives no «Deshacer» to a non-admin when Portal says it cannot be undone', async () => {
    const { byApproveOf } = await import('./workByApprove.js');
    const history = byApproveOf({ avances: [{ avanceId: 'h1', estado: 'aprobado', fecha: TODAY, calleId: 's1', desdeM: 0, hastaM: 10, tagId: 'imp', propio: true, puedeDeshacer: false }] });
    expect(progressFeedOf(mapOf(), history, TODAY)[0]?.undoable).toBe(false);
    expect(progressFeedOf(mapOf(), history, TODAY, true)[0]?.undoable).toBe(true);
  });
});

describe('one record listed once (emulator QA of OTA c327bc0f, Av. El Sol)', () => {
  // Portal's client map (`loadClientWorkStreets`) sends the approved progress WITHOUT `_id`; the history names it.
  const elSol = (progress: Array<Record<string, unknown>>): WorkMap => {
    const map = workMapOf({
      workStreets: {
        streets: [{ _id: 'sol', name: 'Av. El Sol', geometry: line, lengthM: 276, widthM: 6 }],
        scopes: [{ _id: 'c1', streetId: 'sol', fromM: 0, toM: 260, tagIds: ['imp'], partidaIds: [] }],
        progress,
        tags: [{ _id: 'imp', name: 'Imprimación', color: '#d97706', order: 1 }],
        stages: [],
      },
    });
    if (!map) throw new Error('expected a map');
    return map;
  };
  const record = { streetId: 'sol', tagId: 'imp', fromM: 0, toM: 55, date: TODAY };
  const history = (ids: string[]): ByApproveList => ({
    total: ids.length,
    items: ids.map((id) => ({ id, state: 'aprobado' as const, date: TODAY, streetId: 'sol', fromM: 0, toM: 55, workId: 'imp', quantity: 55, author: 'J zamora', own: true, rejectNote: null, canUndo: true })),
  });

  it('one server record plus its unnamed copy on the map gives one row and 55 m', () => {
    // Arrange
    const map = elSol([record]);
    // Act
    const cards = progressFeedOf(map, history(['av1']), TODAY);
    const summary = feedSummaryOf(feedInRange(cards, 'hoy', TODAY));
    // Assert
    expect(cards.map((card) => [card.id, card.author, card.undoable])).toEqual([['av1', 'J zamora', true]]);
    expect(summary).toEqual({ meters: '55', area: '330', count: '1 avance' });
  });

  it('two equal records stay two; each history row takes one map copy', () => {
    const cards = progressFeedOf(elSol([record, record]), history(['av1', 'av2']), TODAY);
    expect(cards.map((card) => card.id)).toEqual(['av1', 'av2']);
  });

  it('an older map record the history does not name is still listed', () => {
    const cards = progressFeedOf(elSol([record, { ...record, toM: 30, date: '2026-10-01' }]), history(['av1']), TODAY);
    expect(cards.map((card) => card.id)).toEqual(['av1', 'aprobado-sol-imp-1']);
  });

  it('an undone history row never hides a map record', () => {
    const undone: ByApproveList = { total: 1, items: [{ ...history(['r1']).items[0]!, state: 'rechazado' }] };
    const cards = progressFeedOf(elSol([record]), undone, TODAY);
    expect(cards).toHaveLength(2);
  });
});

describe('one record listed once by its `_id` (Portal 1563c1ea: the map record carries the history `avanceId`)', () => {
  const street = { _id: 'sol', name: 'Av. El Sol', geometry: line, lengthM: 276, widthM: 6 };
  const mapWith = (progress: Array<Record<string, unknown>>): WorkMap => {
    const map = workMapOf({ workStreets: { streets: [street], scopes: [{ _id: 'c1', streetId: 'sol', fromM: 0, toM: 276, tagIds: ['imp'], partidaIds: [] }], progress, tags: [{ _id: 'imp', name: 'Imprimación', color: '#d97706', order: 1 }], stages: [] } });
    if (!map) throw new Error('expected a map');
    return map;
  };
  const row = (id: string, toM: number): ByApproveList['items'][number] => ({ id, state: 'aprobado', date: TODAY, streetId: 'sol', fromM: 0, toM, workId: 'imp', quantity: toM, author: 'J zamora', own: true, rejectNote: null, canUndo: true });

  it('a map record with `_id` is deduped by id, even when its stretch differs from the history row', () => {
    // Arrange: Portal stretched the stored record after a redraw; the id still names it.
    const map = mapWith([{ _id: 'av1', streetId: 'sol', tagId: 'imp', fromM: 0, toM: 60, date: TODAY }]);
    // Act
    const cards = progressFeedOf(map, { total: 1, items: [row('av1', 55)] }, TODAY);
    // Assert
    expect(cards.map((card) => [card.id, card.author])).toEqual([['av1', 'J zamora']]);
  });

  it('a map record without `_id` falls back to street, work, day and stretch', () => {
    // Arrange: counts did not match on Portal, so this one came unnamed.
    const map = mapWith([{ _id: 'av1', streetId: 'sol', tagId: 'imp', fromM: 0, toM: 55, date: TODAY }, { streetId: 'sol', tagId: 'imp', fromM: 55, toM: 90, date: TODAY }]);
    // Act
    const cards = progressFeedOf(map, { total: 2, items: [row('av1', 55), { ...row('av2', 90), fromM: 55 }] }, TODAY);
    // Assert
    expect(cards.map((card) => card.id)).toEqual(['av1', 'av2']);
  });

  it('a map record whose `_id` the history does not have is still listed, under that id', () => {
    // Arrange: older than the 30 days of the history.
    const map = mapWith([{ _id: 'old1', streetId: 'sol', tagId: 'imp', fromM: 0, toM: 40, date: '2026-09-01' }]);
    // Act
    const cards = progressFeedOf(map, { total: 1, items: [{ ...row('av1', 80), fromM: 40 }] }, TODAY);
    // Assert
    expect(cards.map((card) => [card.id, card.author, card.photoable])).toEqual([['av1', 'J zamora', true], ['old1', null, true]]);
  });

  it('an unnamed map record never takes the history row another record already claimed by id', () => {
    // Arrange: same stretch twice; one named, one not, and two history rows.
    const map = mapWith([{ _id: 'av2', streetId: 'sol', tagId: 'imp', fromM: 0, toM: 55, date: TODAY }, { streetId: 'sol', tagId: 'imp', fromM: 0, toM: 55, date: TODAY }]);
    // Act
    const cards = progressFeedOf(map, { total: 2, items: [row('av1', 55), row('av2', 55)] }, TODAY);
    // Assert
    expect(cards.map((card) => card.id)).toEqual(['av1', 'av2']);
  });
});

describe('the thumbnail of a record (Portal 1563c1ea: `fotosUrl`)', () => {
  const thumb = 'https://lila.constroad.com/files/6747a1b2c3d4e5f6a7b8c9d0-thumb.jpg';

  it('the card carries the history thumbnails; the first one is what «Avances» shows', () => {
    // Arrange
    const withPhotos: ByApproveList = { total: 1, items: [{ ...list.items[0]!, photos: 2, photoUrls: [thumb, 'https://lila.constroad.com/files/m2.jpg'] }] };
    // Act
    const [card] = progressFeedOf(mapOf(), withPhotos, TODAY).filter((one) => one.id === 'a2');
    // Assert
    expect(card).toMatchObject({ photos: 2, thumbnail: thumb, photoUrls: [thumb, 'https://lila.constroad.com/files/m2.jpg'] });
  });

  it('a record without thumbnails, or from the map alone, has none', () => {
    const cards = progressFeedOf(mapOf(), list, TODAY);
    expect(cards.every((card) => card.thumbnail === null && card.photoUrls.length === 0)).toBe(true);
  });

  it('the viewer gets every thumbnail of the record as an image', () => {
    // Act
    const files = feedPhotoFiles({ title: 'Imprimación · Jr. Progreso', photoUrls: [thumb, 'https://lila.constroad.com/files/m2.jpg'] });
    // Assert
    expect(files).toEqual([
      { url: thumb, name: 'Imprimación · Jr. Progreso · foto 1', mime: 'image/jpeg', thumbUrl: thumb },
      { url: 'https://lila.constroad.com/files/m2.jpg', name: 'Imprimación · Jr. Progreso · foto 2', mime: 'image/jpeg', thumbUrl: 'https://lila.constroad.com/files/m2.jpg' },
    ]);
    expect(feedPhotoFiles({ title: 'x', photoUrls: [] })).toEqual([]);
  });
});
