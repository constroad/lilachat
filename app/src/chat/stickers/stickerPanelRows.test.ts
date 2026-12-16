import { describe, expect, it } from 'vitest';
import type { LibrarySticker, StickerSection } from '@lilachat/shared';
import { stickerPanelRows } from './stickerPanelRows';

const stickers = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index}`, url: `https://x/${prefix}${index}.webp` }) as LibrarySticker);
const section = (key: StickerSection['key'], count: number): StickerSection => ({ key, title: key, stickers: stickers(key, count) });
const options = { columns: 4, collapsedMine: 7, allMine: false, filtered: false };
const cells = (rows: ReturnType<typeof stickerPanelRows>, key: string) => rows.flatMap((row) => (row.kind === 'cells' && row.section === key ? row.cells.map((cell) => cell.sticker?.id ?? 'create') : []));

/** 16/12/2026: every sticker of every section was drawn and animating at once; as rows, the list draws only what is on screen. */
describe('stickerPanelRows', () => {
  it('puts «Crear» first, in the first section only, and fills rows of four', () => {
    const rows = stickerPanelRows([section('favorites', 5), section('mine', 2)], options);
    expect(rows.map((row) => row.kind)).toEqual(['header', 'cells', 'cells', 'header', 'cells']);
    expect(cells(rows, 'favorites')).toEqual(['create', 'favorites0', 'favorites1', 'favorites2', 'favorites3', 'favorites4']);
    expect(cells(rows, 'mine')).toEqual(['mine0', 'mine1']);
  });

  it('every sticker shows once per section, in order', () => {
    const rows = stickerPanelRows([section('recent', 3), section('pack:obra', 25)], options);
    expect(cells(rows, 'pack:obra')).toEqual(stickers('pack:obra', 25).map((one) => one.id));
  });

  it('«Mis stickers» folds to seven and offers the rest; unfolded or filtered, all of them', () => {
    const sections = [section('mine', 12)];
    const folded = stickerPanelRows(sections, options);
    expect(cells(folded, 'mine')).toHaveLength(1 + 7);
    expect(folded[0]).toMatchObject({ kind: 'header', foldable: true });
    expect(cells(stickerPanelRows(sections, { ...options, allMine: true }), 'mine')).toHaveLength(1 + 12);
    const filtered = stickerPanelRows(sections, { ...options, filtered: true });
    expect(cells(filtered, 'mine')).toHaveLength(1 + 12);
    expect(filtered[0]).toMatchObject({ foldable: false });
  });

  it('an empty «Mis stickers» says how to make the first one', () => {
    expect(stickerPanelRows([section('mine', 0)], options).map((row) => row.kind)).toEqual(['header', 'cells', 'hint']);
    expect(stickerPanelRows([section('recent', 1), section('mine', 0)], options).map((row) => row.kind)).toEqual(['header', 'cells', 'header', 'hint']);
  });

  it('the cells that rise at the start are numbered across the first section', () => {
    const rows = stickerPanelRows([section('recent', 5), section('mine', 1)], options);
    expect(rows.flatMap((row) => (row.kind === 'cells' ? row.cells.map((cell) => cell.entry) : []))).toEqual([0, 1, 2, 3, 4, 5, null]);
  });

  it('the last row of a section leaves its bottom margin; keys never repeat', () => {
    const rows = stickerPanelRows([section('recent', 5), section('mine', 9)], options);
    expect(rows.flatMap((row) => (row.kind === 'cells' ? [row.last] : []))).toEqual([false, true, false, true]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });
});
