import { describe, expect, it } from 'vitest';
import { nextPlaybackRate, pdfViewerSubtitle, PDF_OPENING_TEXT, playbackRateLabel, progressFraction, stripScrollFor, videoTimeLabel, viewerPosition } from './viewerChrome';

/** The One UI viewer on the web (José 15/12, prototype `out_o9/v5` `viewer()`). */
describe('viewerPosition', () => {
  it('«2 de 5» among several, nothing for a lone photo; a video says so', () => {
    // Act / Assert
    expect(viewerPosition({ index: 1, total: 5, video: false })).toBe('2 de 5');
    expect(viewerPosition({ index: 0, total: 1, video: false })).toBeNull();
    expect(viewerPosition({ index: 0, total: 1, video: true })).toBe('Video');
    expect(viewerPosition({ index: 2, total: 3, video: true })).toBe('Video · 3 de 3');
  });
});

describe('pdfViewerSubtitle', () => {
  it('says «Abriendo el PDF…» while Portal answers 202 and the download retries', () => {
    // Act / Assert
    expect(pdfViewerSubtitle('loading', 'Hoy, 7:52')).toBe(PDF_OPENING_TEXT);
    expect(PDF_OPENING_TEXT).toBe('Abriendo el PDF…');
  });

  it('once open (or failed) it keeps the opener\'s line', () => {
    // Act / Assert
    expect(pdfViewerSubtitle('ready', 'Hoy, 7:52')).toBe('Hoy, 7:52');
    expect(pdfViewerSubtitle('failed', undefined)).toBeUndefined();
  });
});

describe('video controls', () => {
  it('time reads 0:12, 1:05, 1:02:03 and 0:00 while unknown', () => {
    // Act / Assert
    expect(videoTimeLabel(12.7)).toBe('0:12');
    expect(videoTimeLabel(65)).toBe('1:05');
    expect(videoTimeLabel(3723)).toBe('1:02:03');
    expect(videoTimeLabel(Number.NaN)).toBe('0:00');
  });

  it('speed walks 1× → 1,5× → 2× → 1×', () => {
    // Act / Assert
    expect([1, 1.5, 2, 0.5].map(nextPlaybackRate)).toEqual([1.5, 2, 1, 1]);
    expect(playbackRateLabel(1.5)).toBe('1,5×');
  });

  it('the bar fills by the time played, safe before the length is known', () => {
    // Act / Assert
    expect(progressFraction(12, 48)).toBe(0.25);
    expect(progressFraction(60, 48)).toBe(1);
    expect(progressFraction(5, Number.NaN)).toBe(0);
  });
});

/** José 17/12: `scrollIntoView` also scrolled the viewer itself, and the next photo showed beside. */
describe('stripScrollFor', () => {
  it('puts the thumbnail in the middle of the strip', () => {
    expect(stripScrollFor({ thumbLeft: 500, thumbWidth: 44, stripWidth: 300, contentWidth: 1000 })).toBe(372);
  });
  it('never before the start nor past the end', () => {
    expect(stripScrollFor({ thumbLeft: 10, thumbWidth: 44, stripWidth: 300, contentWidth: 1000 })).toBe(0);
    expect(stripScrollFor({ thumbLeft: 950, thumbWidth: 44, stripWidth: 300, contentWidth: 1000 })).toBe(700);
  });
  it('a strip that fits does not scroll', () => {
    expect(stripScrollFor({ thumbLeft: 100, thumbWidth: 44, stripWidth: 300, contentWidth: 200 })).toBe(0);
  });
});
