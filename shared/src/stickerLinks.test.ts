import { describe, expect, it } from 'vitest';
import {
  clipLengthChip,
  formatClipTenths,
  initialLinkTrim,
  stickerLinkFrameUrl,
  linkFetchPlanOf,
  nudgeTrim,
  squareCropOf,
  STICKER_LINK_SECTION_MS,
  stickerLinkClipOf,
  stickerLinkRefusalText,
  stickerLinkSourceOf,
  zoomWindowOf,
  type StickerLinkErrorCode,
} from './stickerLinks.js';

/** José 06/12: a sticker from a YouTube, Shorts, TikTok, Instagram, Facebook or X link. */
describe('stickerLinkSourceOf', () => {
  it('reads the example link, with no start', () => {
    // Act
    const source = stickerLinkSourceOf('https://youtu.be/q69xmwAffro');
    // Assert
    expect(source).toEqual({ site: 'youtube', label: 'YouTube', url: 'https://youtu.be/q69xmwAffro', startHintMs: null });
  });

  it.each([
    ['https://www.youtube.com/watch?v=q69xmwAffro&t=750', 750_000],
    ['https://m.youtube.com/watch?v=q69xmwAffro&t=1m2s', 62_000],
    ['https://youtu.be/q69xmwAffro?t=42', 42_000],
    ['https://www.youtube.com/watch?v=q69xmwAffro#t=1h0m5s', 3_605_000],
    ['https://www.youtube.com/watch?v=q69xmwAffro&start=90', 90_000],
  ])('reads the start of %s', (link, startMs) => {
    expect(stickerLinkSourceOf(link)?.startHintMs).toBe(startMs);
  });

  it.each([
    ['https://www.youtube.com/shorts/q69xmwAffro', 'youtube'],
    ['https://www.tiktok.com/@obras/video/7301234567890123456', 'tiktok'],
    ['https://vm.tiktok.com/ZMabc123/', 'tiktok'],
    ['https://www.instagram.com/reel/C1a2B3c4D5e/', 'instagram'],
    ['https://www.facebook.com/watch?v=1234567890', 'facebook'],
    ['https://fb.watch/abcDEF123/', 'facebook'],
    ['https://m.facebook.com/reel/1234567890', 'facebook'],
    ['https://x.com/obras/status/1790000000000000000', 'x'],
    ['https://twitter.com/obras/status/1790000000000000000', 'x'],
    ['https://mobile.twitter.com/obras/status/1790000000000000000', 'x'],
  ])('knows the site of %s', (link, site) => {
    expect(stickerLinkSourceOf(link)?.site).toBe(site);
  });

  it('rebuilds the link from its parts: no credentials, no port, always https', () => {
    expect(stickerLinkSourceOf('http://www.youtube.com/watch?v=q69xmwAffro')?.url).toBe('https://www.youtube.com/watch?v=q69xmwAffro');
    expect(stickerLinkSourceOf('https://user:pass@youtu.be/q69xmwAffro')).toBeNull();
    expect(stickerLinkSourceOf('https://youtu.be:8443/q69xmwAffro')).toBeNull();
  });

  it.each([
    'https://evil.com/youtube.com/watch?v=q69xmwAffro',
    'https://youtube.com.evil.com/watch?v=q69xmwAffro',
    'https://169.254.169.254/latest/meta-data',
    'http://localhost:4003/api/health',
    'file:///etc/passwd',
    'ftp://youtube.com/x',
    'no es un enlace',
    '',
  ])('refuses a link outside the five sites: %s', (link) => {
    expect(stickerLinkSourceOf(link)).toBeNull();
  });

  it('refuses a site link that is not a video (a channel, the home page)', () => {
    expect(stickerLinkSourceOf('https://www.youtube.com/')).toBeNull();
    expect(stickerLinkSourceOf('https://www.youtube.com/@obraslima')).toBeNull();
    expect(stickerLinkSourceOf('https://x.com/obras')).toBeNull();
    expect(stickerLinkSourceOf('https://www.instagram.com/obras/')).toBeNull();
  });

  it('refuses a very long text', () => {
    expect(stickerLinkSourceOf(`https://youtu.be/q69xmwAffro?x=${'a'.repeat(3_000)}`)).toBeNull();
  });
});

describe('linkFetchPlanOf', () => {
  const MIN = 60_000;
  it('a video of exactly 10 minutes comes whole', () => {
    expect(linkFetchPlanOf({ durationMs: 10 * MIN, isLive: false, startHintMs: null })).toEqual({ kind: 'whole' });
  });

  it('one second more: only the first minute without a start', () => {
    expect(linkFetchPlanOf({ durationMs: 10 * MIN + 1_000, isLive: false, startHintMs: null })).toEqual({ kind: 'section', startMs: 0, endMs: STICKER_LINK_SECTION_MS });
  });

  it('a long video with t=: the minute from there', () => {
    expect(linkFetchPlanOf({ durationMs: 60 * MIN, isLive: false, startHintMs: 750_000 })).toEqual({ kind: 'section', startMs: 750_000, endMs: 810_000 });
  });

  it('a start past the end takes the last minute', () => {
    expect(linkFetchPlanOf({ durationMs: 30 * MIN, isLive: false, startHintMs: 40 * MIN })).toEqual({ kind: 'section', startMs: 29 * MIN, endMs: 30 * MIN });
  });

  it('a start in the last seconds still gives a whole minute', () => {
    expect(linkFetchPlanOf({ durationMs: 30 * MIN, isLive: false, startHintMs: 30 * MIN - 10_000 })).toEqual({ kind: 'section', startMs: 29 * MIN, endMs: 30 * MIN });
  });

  it('3 hours are fine; more is refused; live is refused', () => {
    expect(linkFetchPlanOf({ durationMs: 180 * MIN, isLive: false, startHintMs: null }).kind).toBe('section');
    expect(linkFetchPlanOf({ durationMs: 180 * MIN + 1, isLive: false, startHintMs: null })).toEqual({ kind: 'refuse', code: 'too-long' });
    expect(linkFetchPlanOf({ durationMs: 5 * MIN, isLive: true, startHintMs: null })).toEqual({ kind: 'refuse', code: 'live' });
  });

  it('an unknown length (some X posts) comes whole: the file size cap still stops it', () => {
    expect(linkFetchPlanOf({ durationMs: null, isLive: false, startHintMs: 90_000 })).toEqual({ kind: 'whole' });
  });
});

describe('nudgeTrim', () => {
  const trim = { startMs: 12_400, endMs: 16_900 };
  it('moves one edge by a tenth', () => {
    expect(nudgeTrim(trim, 'start', -100, 60_000)).toEqual({ startMs: 12_300, endMs: 16_900 });
    expect(nudgeTrim(trim, 'end', 100, 60_000)).toEqual({ startMs: 12_400, endMs: 17_000 });
  });

  it('never longer than 6 s nor shorter than half a second', () => {
    expect(nudgeTrim({ startMs: 10_000, endMs: 16_000 }, 'end', 100, 60_000)).toEqual({ startMs: 10_000, endMs: 16_000 });
    expect(nudgeTrim({ startMs: 10_000, endMs: 16_000 }, 'start', -100, 60_000)).toEqual({ startMs: 10_000, endMs: 16_000 });
    expect(nudgeTrim({ startMs: 10_000, endMs: 10_500 }, 'start', 100, 60_000)).toEqual({ startMs: 10_000, endMs: 10_500 });
  });

  it('stays inside the video', () => {
    expect(nudgeTrim({ startMs: 0, endMs: 3_000 }, 'start', -100, 60_000)).toEqual({ startMs: 0, endMs: 3_000 });
    expect(nudgeTrim({ startMs: 57_000, endMs: 60_000 }, 'end', 100, 60_000)).toEqual({ startMs: 57_000, endMs: 60_000 });
  });
});

describe('zoomWindowOf', () => {
  it('about 20 s around the trim', () => {
    expect(zoomWindowOf({ startMs: 12_400, endMs: 16_900 }, 167_000)).toEqual({ startMs: 4_650, endMs: 24_650 });
  });

  it('never outside the video', () => {
    expect(zoomWindowOf({ startMs: 0, endMs: 3_000 }, 167_000)).toEqual({ startMs: 0, endMs: 20_000 });
    expect(zoomWindowOf({ startMs: 164_000, endMs: 167_000 }, 167_000)).toEqual({ startMs: 147_000, endMs: 167_000 });
  });

  it('a short video is its own window', () => {
    expect(zoomWindowOf({ startMs: 2_000, endMs: 5_000 }, 12_000)).toEqual({ startMs: 0, endMs: 12_000 });
  });
});

describe('formatClipTenths', () => {
  it.each([
    [12_400, '0:12,4'],
    [0, '0:00,0'],
    [167_000, '2:47,0'],
    [3_605_000, '60:05,0'],
    [16_949, '0:16,9'],
    [-5, '0:00,0'],
  ])('%d ms → %s', (ms, text) => {
    expect(formatClipTenths(ms)).toBe(text);
  });
});

describe('squareCropOf', () => {
  it('a 16:9 picture: the square of its height, centered by default', () => {
    expect(squareCropOf(0.5, 640, 360)).toEqual({ x: 140, y: 0, side: 360 });
  });

  it('pushed to the edges, never out of the picture', () => {
    expect(squareCropOf(0, 640, 360)).toEqual({ x: 0, y: 0, side: 360 });
    expect(squareCropOf(1, 640, 360)).toEqual({ x: 280, y: 0, side: 360 });
    expect(squareCropOf(7, 640, 360).x).toBe(280);
    expect(squareCropOf(Number.NaN, 640, 360).x).toBe(140);
  });

  it('a tall picture: the square sits in its middle; every number is even (H.264)', () => {
    expect(squareCropOf(0.5, 361, 641)).toEqual({ x: 0, y: 140, side: 360 });
  });
});

describe('stickerLinkClipOf', () => {
  it('a valid window, square by default, centered', () => {
    expect(stickerLinkClipOf({ startMs: 1_000, endMs: 5_500 }, 20_000)).toEqual({ startMs: 1_000, endMs: 5_500, frame: 'square', cropX: 0.5 });
  });

  it('full framing and a crop position', () => {
    expect(stickerLinkClipOf({ startMs: '0', endMs: '3000', frame: 'full', cropX: 0.2 }, 20_000)).toEqual({ startMs: 0, endMs: 3_000, frame: 'full', cropX: 0.2 });
  });

  it.each([
    [{ startMs: 0, endMs: 6_100 }],
    [{ startMs: 0, endMs: 400 }],
    [{ startMs: 18_000, endMs: 21_000 }],
    [{ startMs: -1, endMs: 3_000 }],
    [{ startMs: 'x', endMs: 3_000 }],
    [{ startMs: 0, endMs: 3_000, frame: 'wide' }],
    [null],
  ])('refuses %j', (body) => {
    expect(stickerLinkClipOf(body, 20_000)).toBeNull();
  });
});

describe('stickerLinkRefusalText', () => {
  const codes: StickerLinkErrorCode[] = ['private', 'login', 'live', 'geo', 'unsupported', 'too-long', 'no-video', 'blocked', 'too-heavy', 'busy', 'rate', 'tool-missing', 'failed', 'expired'];
  it.each(codes)('%s has a neutral Spanish line, without voseo', (code) => {
    const text = stickerLinkRefusalText(code);
    expect(text.length).toBeGreaterThan(10);
    expect(text).not.toMatch(/\b(probá|tocá|elegí|podés|tenés|acá)\b/i);
  });

  it('says the texts of the spec', () => {
    expect(stickerLinkRefusalText('private')).toBe('Este video no es público.');
    expect(stickerLinkRefusalText('live')).toBe('Es una transmisión en vivo.');
    expect(stickerLinkRefusalText('too-long')).toBe('El video dura más de 3 horas.');
    expect(stickerLinkRefusalText('unsupported')).toBe('Esta red no está soportada.');
    expect(stickerLinkRefusalText('failed')).toBe('No se pudo traer el video. Prueba de nuevo.');
  });
});

describe('clipLengthChip', () => {
  it('«4,5 s · máx. 6 s» (design sl-07)', () => {
    expect(clipLengthChip({ startMs: 12_400, endMs: 16_900 })).toBe('4,5 s · máx. 6 s');
    expect(clipLengthChip({ startMs: 0, endMs: 6_000 })).toBe('6 s · máx. 6 s');
  });
});

describe('initialLinkTrim', () => {
  it('starts at the link\'s t= inside a whole video', () => {
    expect(initialLinkTrim({ durationMs: 167_000, offsetMs: 0 }, 42_000)).toEqual({ startMs: 42_000, endMs: 48_000 });
  });

  it('a fetched minute counts the t= from its own start', () => {
    expect(initialLinkTrim({ durationMs: 60_000, offsetMs: 750_000 }, 750_000)).toEqual({ startMs: 0, endMs: 6_000 });
  });

  it('a short video is trimmed whole; too short is no sticker', () => {
    expect(initialLinkTrim({ durationMs: 3_000, offsetMs: 0 }, null)).toEqual({ startMs: 0, endMs: 3_000 });
    expect(initialLinkTrim({ durationMs: 300, offsetMs: 0 }, null)).toBeNull();
  });

  it('a t= past the end keeps half a second at least', () => {
    expect(initialLinkTrim({ durationMs: 10_000, offsetMs: 0 }, 60_000)).toEqual({ startMs: 9_500, endMs: 10_000 });
  });
});

describe('stickerLinkFrameUrl', () => {
  const frames = 'https://h/api/sticker-links/j/frames/{n}.jpg?token=t';
  it('one picture per second, numbered from 1, never past the last', () => {
    expect(stickerLinkFrameUrl(frames, 0, 23_000)).toBe('https://h/api/sticker-links/j/frames/1.jpg?token=t');
    expect(stickerLinkFrameUrl(frames, 12_400, 23_000)).toContain('/frames/13.jpg');
    expect(stickerLinkFrameUrl(frames, 99_000, 23_000)).toContain('/frames/23.jpg');
  });
});
