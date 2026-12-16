import { describe, expect, it } from 'vitest';
import type { AccountQuote } from '@lilachat/shared';
import { quotePdfOf, quoteTitleOf, TAB_RISE_CLASS, tabRiseOf } from './clientTabMotion';

const quote = (extra: Partial<AccountQuote> = {}): AccountQuote => ({ id: 'q1', code: '0000318', status: { label: 'Pendiente', tone: 'warn' }, ...extra });

describe('tabRiseOf (prototype rise: 35 ms per row, the first ten)', () => {
  it('the first row rises at once, each next one 35 ms later', () => {
    expect(tabRiseOf(0)).toEqual({ className: TAB_RISE_CLASS });
    expect(tabRiseOf(2)).toEqual({ className: TAB_RISE_CLASS, style: { animationDelay: '70ms' } });
    expect(tabRiseOf(9).style).toEqual({ animationDelay: '315ms' });
  });

  it('past the tenth row it shows without moving', () => {
    expect(tabRiseOf(10)).toEqual({ className: '' });
    expect(tabRiseOf(-1)).toEqual({ className: '' });
  });
});

describe('quotePdfOf (a quote in one tap)', () => {
  it('a quote with its PDF opens it in the viewer, named after the quote', () => {
    expect(quotePdfOf(quote({ pdfUrl: 'https://portal.example.com/q/318' }))).toEqual({ url: 'https://portal.example.com/q/318', name: 'Cotización 0000318 · PDF', mime: 'application/pdf' });
  });

  it('without a PDF its sheet opens instead', () => {
    expect(quotePdfOf(quote())).toBeNull();
    expect(quoteTitleOf(quote({ code: undefined }))).toBe('Cotización');
  });
});
