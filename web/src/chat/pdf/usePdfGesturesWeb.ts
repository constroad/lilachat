import { useCallback, useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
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
type TouchPoints = { length: number; [index: number]: { clientX: number; clientY: number } };
const spreadOf = (touches: TouchPoints) => Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);

/**
 * Two fingers on a touch screen: the pages scale live around them and land on the nearest step on release. Touch
 * events, not pointer ones: with one finger the browser keeps scrolling, and a two-finger move is taken from it
 * (`preventDefault`) so it never cancels the pinch halfway.
 */
function useTouchPinch(box: RefObject<HTMLElement>, zoom: number, setPreview: (preview: PdfZoomPreview | null) => void, onZoom: (target: number, anchor: PdfZoomAnchor) => void) {
  useEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    let pinch: Pinch | null = null;
    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const middle = { x: (event.touches[0]!.clientX + event.touches[1]!.clientX) / 2, y: (event.touches[0]!.clientY + event.touches[1]!.clientY) / 2 };
      pinch = { start: spreadOf(event.touches), scale: 1, anchor: spotsOf(element, middle.x, middle.y).anchor };
    };
    const onMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2 || pinch.start <= 0) return;
      event.preventDefault();
      pinch.scale = clamp(spreadOf(event.touches) / pinch.start, pdfPinchScaleBounds(zoom));
      setPreview({ scale: pinch.scale, originX: pinch.anchor.x + element.scrollLeft, originY: pinch.anchor.y + element.scrollTop });
    };
    const onEnd = (event: TouchEvent) => {
      if (!pinch || event.touches.length >= 2) return;
      const done = pinch;
      pinch = null;
      setPreview(null);
      onZoom(pdfZoomAfterPinch(zoom, done.scale), done.anchor);
    };
    element.addEventListener('touchstart', onStart, { passive: true });
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', onEnd);
    return () => {
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onEnd);
    };
  }, [box, zoom, setPreview, onZoom]);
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
  useTouchPinch(box, zoom, setPreview, land);
  const onDoubleClick = (event: MouseEvent) => {
    if (!box.current) return;
    land(pdfZoomAfterDoubleTap(zoom), spotsOf(box.current, event.clientX, event.clientY).anchor);
  };
  return { preview, handlers: { onDoubleClick } };
}
