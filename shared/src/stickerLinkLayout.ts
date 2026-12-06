import { formatClipTenths, type LinkTrim, type StickerLinkJobView, type StickerLinkPreview } from './stickerLinks.js';

/**
 * Where things go on «Recortar» (José 06/12, design sl-07): the square over the
 * preview, the full-video bar, the marks over the filmstrip and its pictures.
 * PURE: the APK and the web only draw these. Times on screen are of the WHOLE video
 * (a long one brought only its minute: `offsetMs`).
 */
export type ScreenBox = { width: number; height: number };
export type ScreenRect = { left: number; top: number; width: number; height: number };

/** «2:47» or «1:02:05»: a video's length or a moment of it. */
export function formatVideoLength(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

/** The picture inside the preview box, kept whole (contain). */
export function pictureRect(box: ScreenBox, video: ScreenBox): ScreenRect {
  if (box.width <= 0 || box.height <= 0 || video.width <= 0 || video.height <= 0) return { left: 0, top: 0, width: 0, height: 0 };
  const scale = Math.min(box.width / video.width, box.height / video.height);
  const width = video.width * scale;
  const height = video.height * scale;
  return { left: (box.width - width) / 2, top: (box.height - height) / 2, width, height };
}

/** «Cuadrado» on screen: the square the sticker keeps, its center at `cropX` along a wide picture (a tall one: centered). */
export function squareOnScreen(picture: ScreenRect, cropX: number): ScreenRect {
  const side = Math.min(picture.width, picture.height);
  const center = Math.min(Math.max(cropX, 0), 1) * picture.width;
  const left = picture.left + Math.min(Math.max(center - side / 2, 0), picture.width - side);
  return { left, top: picture.top + (picture.height - side) / 2, width: side, height: side };
}

/** The finger moved the square `dx` px from where it was: its new center, 0 … 1. */
export function cropXAfterDrag(fromCropX: number, dx: number, picture: ScreenRect): number {
  if (picture.width <= 0) return fromCropX;
  const side = Math.min(picture.width, picture.height);
  const half = side / 2 / picture.width;
  const moved = fromCropX + dx / picture.width;
  // At the edges the square stops: the center cannot pass half a side from them.
  return Math.min(Math.max(moved, half), 1 - half);
}

/** The dot of the full-video bar: where the trim is in the whole video, 0 … 1. */
export function fullBarRatio(trim: LinkTrim, preview: Pick<StickerLinkPreview, 'offsetMs' | 'totalMs'>): number {
  return preview.totalMs > 0 ? Math.min(1, Math.max(0, (preview.offsetMs + trim.startMs) / preview.totalMs)) : 0;
}

/** A tap on the full-video bar moves the trim there (its length kept), inside the part that was fetched. */
export function trimAtBarTap(ratio: number, trim: LinkTrim, preview: Pick<StickerLinkPreview, 'offsetMs' | 'totalMs' | 'durationMs'>): LinkTrim {
  const length = trim.endMs - trim.startMs;
  const wanted = ratio * preview.totalMs - preview.offsetMs;
  const startMs = Math.round(Math.min(Math.max(wanted, 0), Math.max(0, preview.durationMs - length)));
  return { startMs, endMs: startMs + length };
}

/** The marks over the filmstrip (0:08 · 0:12 · 0:16 · 0:20 · 0:24): `count` evenly from start to end. */
export function zoomMarks(zoom: LinkTrim, offsetMs: number, count = 5): string[] {
  if (count < 2) return [];
  const step = (zoom.endMs - zoom.startMs) / (count - 1);
  return Array.from({ length: count }, (_, index) => formatVideoLength(offsetMs + zoom.startMs + step * index));
}

/** The moments of the filmstrip's pictures: the middle of each of `count` equal parts of the zoom. */
export function filmstripTimes(zoom: LinkTrim, count: number): number[] {
  const part = (zoom.endMs - zoom.startMs) / count;
  return Array.from({ length: count }, (_, index) => Math.round(zoom.startMs + part * (index + 0.5)));
}

/** «0:12,4» of the whole video, for INICIO and FIN. */
export const absoluteTenths = (ms: number, offsetMs: number): string => formatClipTenths(offsetMs + ms);

/** Where the trim sits on the filmstrip (px), clipped to it. */
export function trimOnStrip(trim: LinkTrim, zoom: LinkTrim, width: number): { left: number; width: number } {
  const span = zoom.endMs - zoom.startMs;
  if (span <= 0 || width <= 0) return { left: 0, width: 0 };
  const left = ((Math.max(trim.startMs, zoom.startMs) - zoom.startMs) / span) * width;
  const right = ((Math.min(trim.endMs, zoom.endMs) - zoom.startMs) / span) * width;
  return { left, width: Math.max(0, right - left) };
}

export type PreparingStep = { key: 'leer' | 'traer' | 'miniaturas'; label: string; status: 'done' | 'active' | 'pending'; percent: number | null };

const ORDER = ['probing', 'fetching', 'thumbs', 'ready'] as const;

/** The three rows of sl-04: done, the one running (with its %), and the ones still pending. */
export function preparingSteps(job: StickerLinkJobView | null): PreparingStep[] {
  const at = job ? ORDER.indexOf(job.stage === 'failed' ? 'probing' : job.stage) : 0;
  const status = (index: number): PreparingStep['status'] => (index < at ? 'done' : index === at ? 'active' : 'pending');
  return [
    { key: 'leer', label: 'Leer el enlace', status: status(0), percent: null },
    { key: 'traer', label: 'Traer una vista previa liviana', status: status(1), percent: at === 1 ? (job?.percent ?? 0) : null },
    { key: 'miniaturas', label: 'Preparar las miniaturas', status: status(2), percent: null },
  ];
}

/** «Obras Lima · 2:47» under the title of the link card in sl-04. */
export function linkCardLine(job: StickerLinkJobView | null, label: string): string {
  const total = job?.totalMs ? formatVideoLength(job.totalMs) : null;
  return [job?.author ?? label, total].filter(Boolean).join(' · ');
}
