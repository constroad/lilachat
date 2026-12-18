import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { addStroke, dragCrop, extendLine, handleAt, markupPointOf, onScreen, toFraction, withCrop, type Handle, type PhotoMarkup, type Point, type Rect } from '@lilachat/shared';

export type EditorTool = 'draw' | 'crop';
export type Pen = { color: string; width: number };

/** How far from a corner or an edge a finger still grabs it (px; a fingertip is ~44). */
const REACH = 24;
/** The smallest cut on screen (px), as the APK's. */
const MIN_CROP = 48;

type Drag = { kind: 'pen'; points: Point[] } | { kind: 'crop'; handle: Handle; start: Rect; from: Point };
type Args = { stage: RefObject<HTMLElement>; shown: Rect | null; tool: EditorTool; pen: Pen; markup: PhotoMarkup; setMarkup: (update: (before: PhotoMarkup) => PhotoMarkup) => void };

/**
 * A finger (or the mouse) on the photo: with «Dibujar» it draws a line, shown live and kept when it lifts;
 * with «Recortar» it moves the frame's corner, edge or inside. The numbers are `photoMarkup` and `cropMath`.
 */
export function useMarkupPointer(args: Args) {
  const latest = useRef(args);
  latest.current = args;
  const drag = useRef<Drag | null>(null);
  const [live, setLive] = useState<Point[] | null>(null);
  const local = (event: ReactPointerEvent): Point => {
    const box = latest.current.stage.current?.getBoundingClientRect();
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
  };
  const down = (event: ReactPointerEvent) => {
    const { shown, tool, markup } = latest.current;
    if (!shown || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const at = local(event);
    if (tool === 'draw') {
      drag.current = { kind: 'pen', points: [markupPointOf(at.x, at.y, shown)] };
      setLive(drag.current.points);
    } else {
      const start = onScreen(markup.crop, shown);
      const handle = handleAt(start, at.x, at.y, REACH);
      drag.current = handle ? { kind: 'crop', handle, start, from: at } : null;
    }
    if (drag.current) (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
  };
  const move = (event: ReactPointerEvent) => {
    const now = drag.current;
    const { shown, setMarkup } = latest.current;
    if (!now || !shown) return;
    const at = local(event);
    if (now.kind === 'pen') {
      const points = extendLine(now.points, markupPointOf(at.x, at.y, shown));
      if (points !== now.points) setLive((now.points = points));
      return;
    }
    const frame = dragCrop(now.start, now.handle, at.x - now.from.x, at.y - now.from.y, shown, { minSize: MIN_CROP, aspect: null });
    setMarkup((before) => withCrop(before, toFraction(frame, shown)));
  };
  const up = () => {
    const now = drag.current;
    drag.current = null;
    if (now?.kind !== 'pen') return;
    const { pen, setMarkup } = latest.current;
    setMarkup((before) => addStroke(before, { ...pen, points: now.points }));
    setLive(null);
  };
  return { live, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } };
}
