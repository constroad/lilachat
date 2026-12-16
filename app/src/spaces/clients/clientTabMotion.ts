import type { AccountQuote, ViewableFile } from '@lilachat/shared';

/**
 * The tabs of a client's channel in One UI (José 15/12, prototype `out_o9/v5`,
 * `clientTab`): when a tab opens, its rows rise 10 px one after the other,
 * 35 ms apart, only the first ten; with reduced motion nothing moves. And a
 * quote opens its PDF in one tap. PURE: the Reanimated builders live in
 * `clientTabEntering.ts`.
 */
/** The curve of every One UI entry: cubic-bezier(.2,.9,.25,1). */
export const ONE_UI_CURVE = [0.2, 0.9, 0.25, 1] as const;
/** Prototype `rise`: translateY(10px) and a fade, .36s. */
export const TAB_RISE = { durationMs: 360, offset: 10, stepMs: 35 } as const;
/** Only the first ten rows move; a long list would trail for seconds. */
export const MAX_STAGGERED = 10;

/** How long the row at `index` waits before rising; null: it shows without moving. */
export function tabRiseDelayMs(index: number, reducedMotion = false): number | null {
  if (reducedMotion || !Number.isInteger(index) || index < 0 || index >= MAX_STAGGERED) return null;
  return index * TAB_RISE.stepMs;
}

export const quoteTitleOf = (quote: AccountQuote): string => (quote.code ? `Cotización ${quote.code}` : 'Cotización');

/** The PDF a quote's row opens straight in the viewer (lote 2: «cotización en un toque»); null: its sheet opens instead. */
export function quotePdfOf(quote: AccountQuote): ViewableFile | null {
  return quote.pdfUrl ? { url: quote.pdfUrl, name: `${quoteTitleOf(quote)} · PDF`, mime: 'application/pdf' } : null;
}
