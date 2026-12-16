import { describe, expect, it } from 'vitest';
import type { AccountQuote } from '@lilachat/shared';
import { MAX_STAGGERED, quotePdfOf, quoteTitleOf, TAB_RISE, tabRiseDelayMs } from './clientTabMotion';

const quote = (extra: Partial<AccountQuote> = {}): AccountQuote => ({ id: 'q1', code: '0000318', status: { label: 'Pendiente', tone: 'warn' }, ...extra });

describe('tabRiseDelayMs (prototype rise: 35 ms per row, the first ten)', () => {
  it('waits 35 ms more for each row', () => {
    expect([0, 1, 2, 9].map((index) => tabRiseDelayMs(index))).toEqual([0, 35, 70, 315]);
  });

  it('past the tenth row, or with reduced motion, nothing moves', () => {
    expect(tabRiseDelayMs(MAX_STAGGERED)).toBeNull();
    expect(tabRiseDelayMs(0, true)).toBeNull();
    expect(tabRiseDelayMs(-1)).toBeNull();
    expect(tabRiseDelayMs(1.5)).toBeNull();
  });

  it('rises 10 px in 360 ms', () => {
    expect(TAB_RISE).toEqual({ durationMs: 360, offset: 10, stepMs: 35 });
  });
});

describe('quotePdfOf (a quote in one tap)', () => {
  it('a quote with its PDF opens it in the viewer, named after the quote', () => {
    expect(quotePdfOf(quote({ pdfUrl: 'https://portal.example.com/q/318' }))).toEqual({ url: 'https://portal.example.com/q/318', name: 'Cotización 0000318 · PDF', mime: 'application/pdf' });
  });

  it('without a PDF there is nothing to open directly: its sheet opens', () => {
    expect(quotePdfOf(quote())).toBeNull();
  });

  it('a quote without a code is just «Cotización»', () => {
    expect(quoteTitleOf(quote({ code: undefined }))).toBe('Cotización');
    expect(quoteTitleOf(quote())).toBe('Cotización 0000318');
  });
});
