import type { LibrarySticker, StickerSection } from '@lilachat/shared';

/** A cell of the grid: a sticker, or «Crear» (no sticker). `entry` is its place in the rise of the first section. */
export type StickerCell = { sticker: LibrarySticker | null; entry: number | null };
export type StickerRow =
  | { kind: 'header'; key: string; section: string; title: string; /** «Ver todos» / «Ver menos». */ foldable: boolean }
  | { kind: 'cells'; key: string; section: string; cells: StickerCell[]; last: boolean }
  | { kind: 'hint'; key: string; section: string };

/**
 * The Stickers tab as rows, so the list mounts only the ones on screen (José,
 * 16/12/2026: the grid drew every animated sticker at once and took some
 * 200 MB). PURE; same order and same cells as before.
 */
export function stickerPanelRows(
  sections: readonly StickerSection[],
  options: { columns: number; collapsedMine: number; allMine: boolean; /** One section alone (a chip): never folded. */ filtered: boolean }
): StickerRow[] {
  return sections.flatMap((section, index): StickerRow[] => {
    const foldable = section.key === 'mine' && !options.filtered && section.stickers.length > options.collapsedMine;
    const shown = foldable && !options.allMine ? section.stickers.slice(0, options.collapsedMine) : section.stickers;
    const first = index === 0;
    const cells: StickerCell[] = [
      ...(first ? [{ sticker: null, entry: 0 }] : []),
      ...shown.map((sticker, position) => ({ sticker, entry: first ? position + 1 : null })),
    ];
    const rows: StickerRow[] = [{ kind: 'header', key: `h:${section.key}`, section: section.key, title: section.title, foldable }];
    for (let from = 0; from < cells.length; from += options.columns) {
      rows.push({ kind: 'cells', key: `r:${section.key}:${from}`, section: section.key, cells: cells.slice(from, from + options.columns), last: from + options.columns >= cells.length });
    }
    if (section.key === 'mine' && section.stickers.length === 0) rows.push({ kind: 'hint', key: `e:${section.key}`, section: section.key });
    return rows;
  });
}
