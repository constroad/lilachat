import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { indexComesFirst, parseVideoFacts } from './videoFacts.js';

const SAID = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'x.mp4':
  Duration: 00:00:30.02, start: 0.000000, bitrate: 2113 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(tv, bt709, progressive), 720x1280, 2012 kb/s, 30 fps, 30 tbr, 90k tbn (default)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 96 kb/s (default)`;

describe('what a video already is', () => {
  it('reads codec, size and weight from ffmpeg', () => {
    expect(parseVideoFacts(SAID)).toEqual({ codec: 'h264', width: 720, height: 1280, kbps: 2113 });
  });
  it('nothing without a picture, a weight or a word', () => {
    expect(parseVideoFacts(SAID.replace(/.*Video:.*\n/, ''))).toBeNull();
    expect(parseVideoFacts(SAID.replace('2113 kb/s', 'N/A'))).toBeNull();
    expect(parseVideoFacts('')).toBeNull();
  });
});

describe('whether it starts while it downloads', () => {
  let dir: string;
  beforeEach(async () => void (dir = await mkdtemp(path.join(tmpdir(), 'video-facts-'))));
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const box = (type: string, size = 24) => {
    const bytes = Buffer.alloc(size);
    bytes.writeUInt32BE(size, 0);
    bytes.write(type, 4, 'latin1');
    return bytes;
  };
  const fileWith = async (...boxes: Buffer[]) => {
    const file = path.join(dir, 'v.mp4');
    await writeFile(file, Buffer.concat(boxes));
    return file;
  };

  it('yes with the index before the picture, no after it', async () => {
    expect(await indexComesFirst(await fileWith(box('ftyp'), box('free'), box('moov'), box('mdat')))).toBe(true);
    expect(await indexComesFirst(await fileWith(box('ftyp'), box('mdat'), box('moov')))).toBe(false);
  });
  it('a box of size zero or a cut file is a no, never a loop', async () => {
    expect(await indexComesFirst(await fileWith(Buffer.alloc(64)))).toBe(false);
    expect(await indexComesFirst(await fileWith(box('ftyp')))).toBe(false);
  });
});
