/**
 * What the One UI viewer's chrome says on the web (José 15/12, prototype
 * `out_o9/v5` `viewer()`): the position line, the PDF's line while it opens
 * and the video controls' numbers. PURE: the components only draw it.
 * The APK has the same rules in `app/src/chat/viewerChrome.ts`.
 */

/** «2 de 5»; a video says so first. Null for a lone photo. `index` from 0. */
export function viewerPosition(args: { index: number; total: number; video: boolean }): string | null {
  const parts = [args.video ? 'Video' : null, args.total > 1 ? `${args.index + 1} de ${args.total}` : null].filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(' · ') : null;
}

/** What the bar says under the PDF's name while Portal answers 202 and the download retries. */
export const PDF_OPENING_TEXT = 'Abriendo el PDF…';

export function pdfViewerSubtitle(state: 'loading' | 'ready' | 'failed', opener: string | undefined): string | undefined {
  return state === 'loading' ? PDF_OPENING_TEXT : opener;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** «0:12», «1:05», «1:02:03»; a length not known yet reads «0:00». */
export function videoTimeLabel(seconds: number): string {
  const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = whole % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}

const PLAYBACK_RATES = [1, 1.5, 2] as const;

export function nextPlaybackRate(rate: number): number {
  const index = PLAYBACK_RATES.findIndex((step) => step === rate);
  return index === -1 ? PLAYBACK_RATES[0] : PLAYBACK_RATES[(index + 1) % PLAYBACK_RATES.length]!;
}

/** «1×», «1,5×»: Spanish decimal comma. */
export const playbackRateLabel = (rate: number): string => `${String(rate).replace('.', ',')}×`;

/** How much of the bar is filled, 0..1. */
export function progressFraction(current: number, duration: number): number {
  if (!(duration > 0) || !Number.isFinite(duration) || !Number.isFinite(current)) return 0;
  return Math.min(1, Math.max(0, current / duration));
}

/**
 * How far the thumbnail strip scrolls to have the one in sight in its middle, within its ends. Not
 * `scrollIntoView`: it scrolls every box around the strip too, the viewer among them, and on a phone the next
 * photo, waiting beside it, came into sight (José 17/12).
 */
export function stripScrollFor(strip: { thumbLeft: number; thumbWidth: number; stripWidth: number; contentWidth: number }): number {
  const centred = strip.thumbLeft + strip.thumbWidth / 2 - strip.stripWidth / 2;
  return Math.max(0, Math.min(centred, strip.contentWidth - strip.stripWidth));
}
