import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import { pdfPinchScaleBounds, pdfZoomAfterDoubleTap, pdfZoomAfterPinch } from '@lilachat/shared';

/** Where the zoom keeps its spot, from the top-left of the scroll box. */
export type PdfZoomAnchor = { x: number; y: number };
/** The live preview while a pinch or a trackpad zoom goes on: the pages scale around the fingers. */
export type PdfZoomPreview = { scale: number; originX: number; originY: number };

/** A trackpad pinch (or ⌘/Ctrl + wheel) lands once the wheel is still this long, in ms. */
const WHEEL_SETTLE_MS = 180;
/** How much one wheel unit scales the preview: a trackpad pinch sends many small ones. */
const WHEEL_SENSITIVITY = 200;

const clamp = (value: number, bounds: { min: number; max: number }) => Math.min(bounds.max, Math.max(bounds.min, value));

/** The spot of a pointer in the box's frame (`anchor`) and in the scrolled content's frame (the preview's origin). */
function spotsOf(box: HTMLElement, clientX: number, clientY: number): { anchor: PdfZoomAnchor; content: PdfZoomAnchor } {
  const rect = box.getBoundingClientRect();
  const anchor = { x: clientX - rect.left, y: clientY - rect.top };
  return { anchor, content: { x: anchor.x + box.scrollLeft, y: anchor.y + box.scrollTop } };
}

/**
 * ⌘/Ctrl + wheel and a trackpad pinch (the browser sends it as a wheel with Ctrl): the pages scale live and, once
 * the wheel rests, land on the nearest step around the pointer. A plain wheel still scrolls.
 */
function useWheelZoom(box: RefObject<HTMLElement>, zoom: number, setPreview: (preview: PdfZoomPreview | null) => void, onZoom: (target: number, anchor: PdfZoomAnchor) => void) {
  const live = useRef<{ scale: number; anchor: PdfZoomAnchor; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const spots = spotsOf(element, event.clientX, event.clientY);
      const now = live.current ?? { scale: 1, anchor: spots.anchor, timer: null };
      now.scale = clamp(now.scale * Math.exp(-event.deltaY / WHEEL_SENSITIVITY), pdfPinchScaleBounds(zoom));
      if (now.timer) clearTimeout(now.timer);
      now.timer = setTimeout(() => {
        live.current = null;
        setPreview(null);
        onZoom(pdfZoomAfterPinch(zoom, now.scale), now.anchor);
      }, WHEEL_SETTLE_MS);
      live.current = now;
      setPreview({ scale: now.scale, originX: now.anchor.x + element.scrollLeft, originY: now.anchor.y + element.scrollTop });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [box, zoom, setPreview, onZoom]);
}

type Pinch = { start: number; scale: number; anchor: PdfZoomAnchor };
const distanceOf = (points: Map<number, { x: number; y: number }>) => {
  const [a, b] = [...points.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
};

/** Two fingers on a touch screen: the pages scale live around them and land on the nearest step on release. */
function useTouchPinch(box: RefObject<HTMLElement>, zoom: number, setPreview: (preview: PdfZoomPreview | null) => void, onZoom: (target: number, anchor: PdfZoomAnchor) => void) {
  const points = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<Pinch | null>(null);
  const begin = (element: HTMLElement) => {
    const [a, b] = [...points.current.values()];
    if (!a || !b) return;
    const spots = spotsOf(element, (a.x + b.x) / 2, (a.y + b.y) / 2);
    pinch.current = { start: distanceOf(points.current), scale: 1, anchor: spots.anchor };
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'touch' || !box.current) return;
    points.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (points.current.size === 2) begin(box.current);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!points.current.has(event.pointerId) || !box.current) return;
    points.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const now = pinch.current;
    if (!now || points.current.size < 2 || now.start <= 0) return;
    now.scale = clamp(distanceOf(points.current) / now.start, pdfPinchScaleBounds(zoom));
    setPreview({ scale: now.scale, originX: now.anchor.x + box.current.scrollLeft, originY: now.anchor.y + box.current.scrollTop });
  };
  const onPointerEnd = (event: PointerEvent) => {
    points.current.delete(event.pointerId);
    const now = pinch.current;
    if (!now || points.current.size >= 2) return;
    pinch.current = null;
    setPreview(null);
    onZoom(pdfZoomAfterPinch(zoom, now.scale), now.anchor);
  };
  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd };
}

/**
 * The web viewer's zoom gestures (José 29/12): a trackpad pinch or ⌘/Ctrl + wheel, two fingers on a phone, and a
 * double click or double tap (100 → 200 %, anything else back to 100 %, as the APK). Each lands on a zoom step
 * around the pointer; `preview` is the live scale meanwhile.
 */
export function usePdfGesturesWeb(box: RefObject<HTMLElement>, zoom: number, onZoom: (target: number, anchor: PdfZoomAnchor) => void) {
  const [preview, setPreview] = useState<PdfZoomPreview | null>(null);
  const land = useCallback((target: number, anchor: PdfZoomAnchor) => onZoom(target, anchor), [onZoom]);
  useWheelZoom(box, zoom, setPreview, land);
  const touch = useTouchPinch(box, zoom, setPreview, land);
  const onDoubleClick = (event: MouseEvent) => {
    if (!box.current) return;
    land(pdfZoomAfterDoubleTap(zoom), spotsOf(box.current, event.clientX, event.clientY).anchor);
  };
  return { preview, handlers: { ...touch, onDoubleClick } };
}
