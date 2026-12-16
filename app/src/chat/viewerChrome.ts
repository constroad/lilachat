/**
 * What the One UI viewer's chrome says (José 15/12, prototype `out_o9/v5`
 * `viewer()`): the subtitle under the author, the gesture hint and the video
 * controls' numbers. PURE: the components only draw it.
 */

/** The hint under the strip, with every gesture a photo page has. */
export const VIEWER_HINT = 'Desliza a los lados para ver más · pellizca para acercar · arrastra hacia abajo para cerrar';

/** «2 de 5 · hoy 7:52»; a video says so first («Video · hoy 7:55»). `index` from 0. */
export function viewerSubtitle(args: { index: number; total: number; when: string; video: boolean }): string {
  const parts = [args.video ? 'Video' : null, args.total > 1 ? `${args.index + 1} de ${args.total}` : null, args.when];
  return parts.filter((part): part is string => Boolean(part)).join(' · ');
}

/** Only the gestures that exist: pinch and drag-to-close live on a photo page; swiping needs another page. */
export function viewerHint(args: { photo: boolean; total: number }): string | null {
  const parts = [args.total > 1 ? 'Desliza a los lados para ver más' : null, args.photo ? 'pellizca para acercar' : null, args.photo ? 'arrastra hacia abajo para cerrar' : null].filter((part): part is string => Boolean(part));
  if (parts.length === 0) return null;
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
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

/** The speeds the «1×» button walks through. */
export const PLAYBACK_RATES = [1, 1.5, 2] as const;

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

/** The second a touch at `x` on a bar `width` wide points to. */
export function seekSecondsAt(args: { x: number; width: number; duration: number }): number {
  if (!(args.width > 0)) return 0;
  return progressFraction(args.x, args.width) * (Number.isFinite(args.duration) && args.duration > 0 ? args.duration : 0);
}
