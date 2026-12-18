import type { MarkupPlan } from '@lilachat/shared';

/**
 * The page a hidden WebView runs to paint the lines into the photo at its real size (José 17/12). The APK has
 * no canvas of its own (no Skia, no view snapshot) and a new native module would not go out by OTA; the
 * WebView is already in the APK. It loads the photo, says its size, and paints the plan `markupPlan` made.
 */
const SAVE_QUALITY = 0.92;

export const BURNER_HTML = `<!DOCTYPE html><html><body><script>
var photo = null;
function say(message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); }
window.loadPhoto = function (src) {
  photo = new Image();
  photo.onload = function () { say({ type: 'size', width: photo.naturalWidth, height: photo.naturalHeight }); };
  photo.onerror = function () { say({ type: 'failed', reason: 'decode' }); };
  photo.src = src;
};
window.paintPhoto = function (plan, type) {
  try {
    var canvas = document.createElement('canvas');
    canvas.width = plan.source.width;
    canvas.height = plan.source.height;
    var context = canvas.getContext('2d');
    context.drawImage(photo, -plan.source.originX, -plan.source.originY);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    plan.strokes.forEach(function (stroke) {
      if (!stroke.points.length) return;
      context.strokeStyle = stroke.color;
      context.lineWidth = stroke.width;
      context.beginPath();
      context.moveTo(stroke.points[0].x, stroke.points[0].y);
      stroke.points.slice(1).forEach(function (point) { context.lineTo(point.x, point.y); });
      context.stroke();
    });
    say({ type: 'done', data: canvas.toDataURL(type, ${SAVE_QUALITY}) });
  } catch (error) {
    say({ type: 'failed', reason: String(error) });
  }
};
</script></body></html>`;

export type BurnerMessage = { type: 'size'; width: number; height: number } | { type: 'done'; base64: string } | { type: 'failed'; reason: string };

const DATA_URL = /^data:image\/(jpeg|png);base64,(.+)$/s;

function isPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** What the page posted, checked; `null` for anything it would not say. */
export function burnerMessageOf(raw: string): BurnerMessage | null {
  let message: { type?: unknown; width?: unknown; height?: unknown; data?: unknown; reason?: unknown };
  try {
    message = JSON.parse(raw) as typeof message;
  } catch {
    return null;
  }
  if (message.type === 'size') return isPositive(message.width) && isPositive(message.height) ? { type: 'size', width: message.width, height: message.height } : null;
  if (message.type === 'failed') return { type: 'failed', reason: String(message.reason ?? '') };
  const base64 = message.type === 'done' && typeof message.data === 'string' ? DATA_URL.exec(message.data)?.[2] : undefined;
  return base64 ? { type: 'done', base64 } : null;
}

/** A PNG stays PNG (it may have transparency); the rest is saved as JPEG, as the crop does. */
export const savedTypeOf = (mime: string | null | undefined): 'image/png' | 'image/jpeg' => (mime === 'image/png' ? 'image/png' : 'image/jpeg');

export const loadCall = (mime: string, base64: string): string => `window.loadPhoto(${JSON.stringify(`data:${mime};base64,${base64}`)});true;`;

export const paintCall = (plan: MarkupPlan, type: string): string => `window.paintPhoto(${JSON.stringify(plan)},${JSON.stringify(type)});true;`;
