import type { CSSProperties } from 'react';
import type { AccountQuote, ViewableFile } from '@lilachat/shared';

/**
 * The tabs of a client's channel in One UI on the web (José 15/12, prototype
 * `out_o9/v5`, `clientTab`): when a tab opens, its rows rise 10 px one after
 * the other, 35 ms apart, only the first ten. The keyframes are `oneui-tab-rise`
 * in `index.css`, inside `prefers-reduced-motion: no-preference`: with reduced
 * motion nothing moves. And a quote opens its PDF in one tap. PURE.
 */
export const TAB_RISE_STEP_MS = 35;
/** Only the first ten rows move; the rest are already there. */
export const TAB_RISE_MAX = 10;
export const TAB_RISE_CLASS = 'oneui-tab-rise';

/** The class and delay of the row at `index`: past the tenth it shows without moving. */
export function tabRiseOf(index: number): { className: string; style?: CSSProperties } {
  if (!Number.isInteger(index) || index < 0 || index >= TAB_RISE_MAX) return { className: '' };
  return index ? { className: TAB_RISE_CLASS, style: { animationDelay: `${index * TAB_RISE_STEP_MS}ms` } } : { className: TAB_RISE_CLASS };
}

export const quoteTitleOf = (quote: AccountQuote): string => (quote.code ? `Cotización ${quote.code}` : 'Cotización');

/** The PDF a quote's row opens straight in the viewer (lote 2: «cotización en un toque»); null: its sheet opens instead. */
export function quotePdfOf(quote: AccountQuote): ViewableFile | null {
  return quote.pdfUrl ? { url: quote.pdfUrl, name: `${quoteTitleOf(quote)} · PDF`, mime: 'application/pdf' } : null;
}
