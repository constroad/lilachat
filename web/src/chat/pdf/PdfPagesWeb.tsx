import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { listOffsetAfterZoom, pageOffsets, pdfVisiblePart, type PdfPageSize, type PdfRect } from '@lilachat/shared';
import { PdfPageCanvasWeb } from './PdfPageCanvasWeb';
import { pdfFitWidth, pdfPageBoxes, pdfPageIsNear, pdfPagesLeft, pdfScrollLeftAfterZoom } from './pdfWebLayout';
import { usePdfGesturesWeb, type PdfZoomAnchor } from './usePdfGesturesWeb';

/** The detail waits for the pages to stand still this long (ms): a scroll on its way asks for nothing. */
const DETAIL_SETTLE_MS = 150;
const NO_VIEW: PdfRect = { x: 0, y: 0, width: 0, height: 0 };

/**
 * Where the scroll box looks: live (each scroll event, for which pages keep a picture) and once it stood still (the
 * detail). No animation frame: a tab in the background never runs one, and the pages would never appear.
 */
function useScrollView(box: React.RefObject<HTMLDivElement>) {
  const [live, setLive] = useState<PdfRect>(NO_VIEW);
  const [still, setStill] = useState<PdfRect>(NO_VIEW);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const read = useCallback(() => {
    const element = box.current;
    if (!element) return;
    const view = { x: element.scrollLeft, y: element.scrollTop, width: element.clientWidth, height: element.clientHeight };
    setLive(view);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStill(view), DETAIL_SETTLE_MS);
  }, [box]);
  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    read();
    const watcher = new ResizeObserver(read);
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [box, read]);
  return { live, still, read };
}

type Layout = { width: number; left: number; offsets: number[] };

/**
 * After a zoom the spot under the pointer (or the middle of the screen, for the buttons) stays on the same spot of
 * the same page, as on the APK. `anchor` is kept by whoever asked for the zoom.
 */
function useZoomAnchoring(box: React.RefObject<HTMLDivElement>, layout: Layout, anchor: React.MutableRefObject<PdfZoomAnchor | null>) {
  const before = useRef<Layout | null>(null);
  useLayoutEffect(() => {
    const element = box.current;
    const last = before.current;
    before.current = layout;
    if (!element || !last || last.width === layout.width) return;
    const ratio = layout.width / last.width;
    const spot = anchor.current ?? { x: element.clientWidth / 2, y: element.clientHeight / 2 };
    anchor.current = null;
    element.scrollLeft = pdfScrollLeftAfterZoom({ scrollLeft: element.scrollLeft, anchorX: spot.x, leftBefore: last.left, leftAfter: layout.left, ratio });
    element.scrollTop = listOffsetAfterZoom({ before: last.offsets, after: layout.offsets, scrollY: element.scrollTop, anchorY: spot.y, ratio });
  }, [box, layout, anchor]);
}

type PagesProps = { document: PDFDocumentProxy; pages: readonly PdfPageSize[]; zoom: number; onZoom: (target: number) => void; testId: string; src: string };

/**
 * The pages one under the other in a scroll box (José 29/12, the web's own viewer): only the pages near the view keep
 * a picture, past the cap the part on screen is drawn again sharp, and the zoom goes from 100 % to 1600 %.
 */
export function PdfPagesWeb(props: PagesProps) {
  const { pages, zoom } = props;
  const box = useRef<HTMLDivElement | null>(null);
  const anchor = useRef<PdfZoomAnchor | null>(null);
  const view = useScrollView(box);
  const width = Math.round(pdfFitWidth(view.live.width) * zoom);
  const left = pdfPagesLeft(view.live.width, width);
  const layout = useMemo(() => ({ width, left, offsets: pageOffsets(pages, width) }), [pages, width, left]);
  const placed = useMemo(() => pdfPageBoxes(pages, width, left), [pages, width, left]);
  // Once per stillness, not per frame: a new part asks the detail to draw again.
  const visibleParts = useMemo(() => placed.boxes.map((pageBox) => pdfVisiblePart(pageBox, view.still)), [placed, view.still]);
  useZoomAnchoring(box, layout, anchor);
  const zoomAt = useCallback((target: number, spot: PdfZoomAnchor) => {
    anchor.current = spot;
    props.onZoom(target);
  }, [props]);
  const gestures = usePdfGesturesWeb(box, zoom, zoomAt);
  const ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const preview = gestures.preview;
  return (
    <div ref={box} data-testid={props.testId} data-src={props.src} data-zoom={zoom} onScroll={view.read} {...gestures.handlers} className="relative h-full w-full touch-pan-x touch-pan-y overflow-auto overscroll-contain">
      <div className="relative" style={{ width: Math.max(view.live.width, width + left * 2), height: placed.height, ...(preview ? { transform: `scale(${preview.scale})`, transformOrigin: `${preview.originX}px ${preview.originY}px` } : {}) }}>
        {view.live.width > 0
          ? placed.boxes.map((pageBox, index) => (
              <PdfPageCanvasWeb key={index} document={props.document} index={index} size={pages[index]!} box={pageBox} pixelRatio={ratio} near={pdfPageIsNear(pageBox, view.live)} visible={visibleParts[index] ?? null} />
            ))
          : null}
      </div>
    </div>
  );
}
