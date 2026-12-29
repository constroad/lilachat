import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio } from 'react-native';
import { pdfDetailWidth, pdfTilesByPage, type PdfTile } from '@lilachat/shared';
import { pdfTileRenderer } from './pdfTileRenderer';
import { pageDisplayHeight, PDF_SIDE_MARGIN, type PdfPageSize } from './pdfLayout';

/** The tiles wait for the pages to stand still this long (ms): a fling asks for nothing on its way. */
const TILE_SETTLE_MS = 150;
const NO_TILES: ReadonlyMap<number, PdfTile[]> = new Map();
type Spot = { x: number; y: number };

/** Whether this APK draws tiles: one built before 29/12 has no `renderTile` and keeps the page it drew. */
export const canDrawPdfTiles = pdfTileRenderer !== null;

/**
 * The sharp detail past the page's cap (José 29/12, up to 1600 %): where the pages stood still last, and the tiles of
 * each page that cover the screen there. `move` follows both scrolls and the zoom; the tiles change only once the
 * pages settle, so a pan stays smooth.
 */
export function usePdfTiles(args: { pages: readonly PdfPageSize[]; offsets: readonly number[]; width: number; renderWidth: number; viewWidth: number; viewHeight: number }) {
  const { pages, offsets, width } = args;
  const [view, setView] = useState<Spot>({ x: 0, y: 0 });
  const latest = useRef<Spot>({ x: 0, y: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const move = useCallback((spot: Partial<Spot>) => {
    latest.current = { ...latest.current, ...spot };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setView(latest.current), TILE_SETTLE_MS);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const drawnWidth = canDrawPdfTiles ? pdfDetailWidth(width, PixelRatio.get(), args.renderWidth) : null;
  const byPage = useMemo(() => {
    if (!drawnWidth) return NO_TILES;
    const rects = pages.map((page, index) => ({ x: PDF_SIDE_MARGIN, y: offsets[index] ?? 0, width, height: pageDisplayHeight(page, width) }));
    return pdfTilesByPage({ pages: rects, view: { x: view.x, y: view.y, width: args.viewWidth, height: args.viewHeight }, drawnWidth });
  }, [drawnWidth, pages, offsets, width, view, args.viewWidth, args.viewHeight]);
  return { byPage, drawnWidth, move };
}
