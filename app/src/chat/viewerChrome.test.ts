import { describe, expect, it } from 'vitest';
import { nextPlaybackRate, playbackRateLabel, progressFraction, seekSecondsAt, videoTimeLabel, viewerHint, viewerSubtitle, VIEWER_HINT } from './viewerChrome';

/** The One UI viewer (José 15/12, prototype `out_o9/v5` `viewer()`): what its chrome says. */
describe('viewerSubtitle', () => {
  it('says where the photo is among the others and when it came: «2 de 5 · hoy 7:52»', () => {
    // Act / Assert
    expect(viewerSubtitle({ index: 1, total: 5, when: 'hoy 7:52', video: false })).toBe('2 de 5 · hoy 7:52');
  });

  it('a lone photo only says when; a video says it is one', () => {
    // Act / Assert
    expect(viewerSubtitle({ index: 0, total: 1, when: 'ayer 18:10', video: false })).toBe('ayer 18:10');
    expect(viewerSubtitle({ index: 0, total: 1, when: 'hoy 7:55', video: true })).toBe('Video · hoy 7:55');
    expect(viewerSubtitle({ index: 2, total: 3, when: 'hoy 7:55', video: true })).toBe('Video · 3 de 3 · hoy 7:55');
  });
});

describe('viewerHint', () => {
  it('names only the gestures the page in sight has', () => {
    // Act / Assert
    expect(viewerHint({ photo: true, total: 5 })).toBe(VIEWER_HINT);
    expect(viewerHint({ photo: true, total: 1 })).toBe('Pellizca para acercar · arrastra hacia abajo para cerrar');
    expect(viewerHint({ photo: false, total: 3 })).toBe('Desliza a los lados para ver más');
    expect(viewerHint({ photo: false, total: 1 })).toBeNull();
  });
});

describe('videoTimeLabel', () => {
  it('reads as a player does: 0:12, 1:05, 1:02:03', () => {
    // Act / Assert
    expect(videoTimeLabel(12.7)).toBe('0:12');
    expect(videoTimeLabel(65)).toBe('1:05');
    expect(videoTimeLabel(3723)).toBe('1:02:03');
  });

  it('an unknown length (not loaded, live) reads 0:00', () => {
    // Act / Assert
    expect(videoTimeLabel(Number.NaN)).toBe('0:00');
    expect(videoTimeLabel(-4)).toBe('0:00');
    expect(videoTimeLabel(Number.POSITIVE_INFINITY)).toBe('0:00');
  });
});

describe('playback rate', () => {
  it('the «1×» button goes 1× → 1,5× → 2× and back', () => {
    // Act / Assert
    expect(nextPlaybackRate(1)).toBe(1.5);
    expect(nextPlaybackRate(1.5)).toBe(2);
    expect(nextPlaybackRate(2)).toBe(1);
    expect(nextPlaybackRate(0.75)).toBe(1);
  });

  it('labels with a decimal comma', () => {
    // Act / Assert
    expect(playbackRateLabel(1)).toBe('1×');
    expect(playbackRateLabel(1.5)).toBe('1,5×');
  });
});

describe('progress bar', () => {
  it('fills by the time played, clamped and safe before the length is known', () => {
    // Act / Assert
    expect(progressFraction(12, 48)).toBe(0.25);
    expect(progressFraction(60, 48)).toBe(1);
    expect(progressFraction(5, 0)).toBe(0);
    expect(progressFraction(5, Number.NaN)).toBe(0);
  });

  it('a touch on the bar seeks to that share of the video', () => {
    // Act / Assert
    expect(seekSecondsAt({ x: 50, width: 200, duration: 48 })).toBe(12);
    expect(seekSecondsAt({ x: -10, width: 200, duration: 48 })).toBe(0);
    expect(seekSecondsAt({ x: 300, width: 200, duration: 48 })).toBe(48);
    expect(seekSecondsAt({ x: 50, width: 0, duration: 48 })).toBe(0);
  });
});
