import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NOTICE_BADGE } from './browserNotice';

const PUBLIC = join(__dirname, '..', '..', 'public');
/** Byte 25 of a PNG is its colour type: 4 and 6 carry transparency; 3 (palette) does with a `tRNS` chunk. */
const hasTransparency = (png: Buffer) => [4, 6].includes(png[25]!) || png.includes('tRNS');

/** José 17/12: the small icon of a push came out as a white square: it was the icon with its tile. */
describe('the small icon of the web notices', () => {
  it('is the silhouette on a clear ground, the same in the push and in the page', () => {
    expect(readFileSync(join(PUBLIC, 'sw.js'), 'utf8')).toContain(`badge: '${NOTICE_BADGE}'`);
    expect(hasTransparency(readFileSync(join(PUBLIC, NOTICE_BADGE)))).toBe(true);
  });
});
