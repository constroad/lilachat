import { describe, expect, it } from 'vitest';
import { cardListItems } from './cardList';

describe('cardListItems', () => {
  it('each section is its label and its rows; the first and last round the card', () => {
    const items = cardListItems([{ key: 'a', title: 'Obra', rows: ['x', 'y', 'z'] }], (row) => row);
    expect(items).toEqual([
      { kind: 'label', key: 'label:a', title: 'Obra' },
      { kind: 'row', key: 'a:x', row: 'x', first: true, last: false },
      { kind: 'row', key: 'a:y', row: 'y', first: false, last: false },
      { kind: 'row', key: 'a:z', row: 'z', first: false, last: true },
    ]);
  });

  it('a single row is the whole card, a section without a title has no label, and an empty one is not drawn', () => {
    const items = cardListItems([{ key: 'a', title: 'Vacía', rows: [] }, { key: 'b', title: null, rows: ['x'] }], (row) => row);
    expect(items).toEqual([{ kind: 'row', key: 'b:x', row: 'x', first: true, last: true }]);
  });

  it('what goes at the right of the label travels with it', () => {
    const [label] = cardListItems([{ key: 'a', title: 'Hoy', aside: '2 nuevas', rows: ['x'] }], (row) => row);
    expect(label).toEqual({ kind: 'label', key: 'label:a', title: 'Hoy', aside: '2 nuevas' });
  });
});
