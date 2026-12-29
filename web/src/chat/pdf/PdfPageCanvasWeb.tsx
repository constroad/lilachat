import { memo, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { pdfDetailWidth, type PdfPageSize, type PdfRect } from '@lilachat/shared';
import { pdfBaseDrawnWidth } from './pdfWebLayout';

/** A drawing on its way: `done` says whether it finished, `cancel` stops it when the page leaves or the zoom changes. */
type Drawing = { done: Promise<boolean>; cancel: () => void };

/** Draws `region` (pixels of the page drawn `drawnWidth` wide) of page `index` into `canvas`. */
function drawRegion(document: PDFDocumentProxy, index: number, canvas: HTMLCanvasElement, drawnWidth: number, region: PdfRect): Drawing {
  let task: { cancel: () => void } | null = null;
  let cancelled = false;
  const done = document.getPage(index + 1).then(async (page) => {
    if (cancelled) return false;
    const scale = drawnWidth / page.getViewport({ scale: 1 }).width;
    const context = canvas.getContext('2d');
    if (!context) return false;
    canvas.width = Math.max(1, Math.round(region.width));
    canvas.height = Math.max(1, Math.round(region.height));
    const rendering = page.render({ canvasContext: context, viewport: page.getViewport({ scale }), transform: [1, 0, 0, 1, -region.x, -region.y] });
    task = rendering;
    await rendering.promise;
    return !cancelled;
  });
  return { done, cancel: () => { cancelled = true; task?.cancel(); } };
}

/** A cancelled drawing is the expected end of a page that left: only a real failure is logged. */
function warnDrawFailure(error: unknown): void {
  if ((error as { name?: string } | null)?.name !== 'RenderingCancelledException') console.warn('[pdf] page not drawn:', error instanceof Error ? error.message : error);
}

/** Frees a canvas's pixels: a page far from the view keeps no picture in memory. */
const emptyCanvas = (canvas: HTMLCanvasElement | null) => {
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
};

type PageProps = { document: PDFDocumentProxy; index: number; size: PdfPageSize; box: PdfRect; pixelRatio: number; near: boolean; /** The part of the page on screen once the view stood still. */ visible: PdfRect | null };

/**
 * One page of the web viewer (José 29/12): a white sheet with the page drawn once at a capped size, and over it,
 * past that cap, the part on screen drawn again at the zoom's own resolution, so a plan reads sharp at 1600 %.
 */
export const PdfPageCanvasWeb = memo(function PdfPageCanvasWeb(props: PageProps) {
  const { document, index, size, box, pixelRatio, near } = props;
  const base = useRef<HTMLCanvasElement | null>(null);
  const drawnWidth = pdfBaseDrawnWidth(size, box.width, pixelRatio);
  const detailWidth = pdfDetailWidth(box.width, pixelRatio, drawnWidth);
  useEffect(() => {
    const canvas = base.current;
    if (!near || !canvas) return emptyCanvas(canvas);
    const drawing = drawRegion(document, index, canvas, drawnWidth, { x: 0, y: 0, width: drawnWidth, height: (drawnWidth * size.height) / Math.max(1, size.width) });
    drawing.done.catch(warnDrawFailure);
    return drawing.cancel;
  }, [document, index, near, drawnWidth, size.width, size.height]);
  return (
    <div data-testid={`pdf-pagina-${index + 1}`} className="absolute overflow-hidden rounded-md bg-white shadow-[0_2px_12px_rgba(0,0,0,0.12)]" style={{ left: box.x, top: box.y, width: box.width, height: box.height }}>
      <canvas ref={base} aria-hidden className="block h-full w-full" />
      {near && detailWidth && props.visible ? <PdfDetailCanvas key={detailWidth} document={document} index={index} pageWidth={box.width} drawnWidth={detailWidth} visible={props.visible} /> : null}
    </div>
  );
});

/**
 * The sharp part on screen: drawn off screen first and only then shown in its place, so a pan never flashes white;
 * one canvas the size of the screen per page in view is all the memory it takes.
 */
function PdfDetailCanvas(props: { document: PDFDocumentProxy; index: number; pageWidth: number; drawnWidth: number; visible: PdfRect }) {
  const { document, index, pageWidth, drawnWidth, visible } = props;
  const shown = useRef<HTMLCanvasElement | null>(null);
  const [place, setPlace] = useState<PdfRect | null>(null);
  useEffect(() => {
    const scale = drawnWidth / pageWidth;
    const spare = window.document.createElement('canvas');
    const drawing = drawRegion(document, index, spare, drawnWidth, { x: visible.x * scale, y: visible.y * scale, width: visible.width * scale, height: visible.height * scale });
    drawing.done
      .then((finished) => {
        const canvas = shown.current;
        if (!finished || !canvas || !spare.width) return;
        canvas.width = spare.width;
        canvas.height = spare.height;
        canvas.getContext('2d')?.drawImage(spare, 0, 0);
        emptyCanvas(spare);
        setPlace(visible);
      })
      .catch(warnDrawFailure);
    return () => {
      drawing.cancel();
      emptyCanvas(spare);
    };
  }, [document, index, pageWidth, drawnWidth, visible]);
  return <canvas ref={shown} data-testid={`pdf-detalle-${index + 1}`} aria-hidden className="absolute" style={place ? { left: place.x, top: place.y, width: place.width, height: place.height } : { display: 'none' }} />;
}
