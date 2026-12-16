/**
 * Sections of rows as the flat list a virtualized `FlashList` draws: each
 * section is its label and its rows, and the first and last row know it, to
 * round the corners of the card they form together (`CardSlice`).
 */
export type CardListSection<T> = { key: string; title: string | null; /** At the right of the label («2 nuevas»). */ aside?: string; rows: readonly T[] };
export type CardListItem<T> =
  | { kind: 'label'; key: string; title: string; aside?: string }
  | { kind: 'row'; key: string; row: T; first: boolean; last: boolean };

export function cardListItems<T>(sections: readonly CardListSection<T>[], keyOf: (row: T) => string): CardListItem<T>[] {
  return sections.flatMap((section) => {
    if (section.rows.length === 0) return [];
    const rows = section.rows.map((row, index): CardListItem<T> => ({ kind: 'row', key: `${section.key}:${keyOf(row)}`, row, first: index === 0, last: index === section.rows.length - 1 }));
    if (section.title === null) return rows;
    return [{ kind: 'label' as const, key: `label:${section.key}`, title: section.title, ...(section.aside ? { aside: section.aside } : {}) }, ...rows];
  });
}
