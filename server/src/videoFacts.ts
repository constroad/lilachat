import { execFile } from 'node:child_process';
import { open } from 'node:fs/promises';
import type { VideoFacts } from '@lilachat/shared';

/**
 * What a video already is, read before making its light copy: the phones make
 * it themselves since 17/12 (`shared/src/lighterVideo.ts`), and encoding again
 * what comes light only costs time and quality.
 */
const READ_TIMEOUT_MS = 10_000;
const BOX_HEADER = 16;
/** A box with its size in the next eight bytes. */
const LARGE_SIZE = 1;
const MAX_BOXES = 64;

/** The facts in what `ffmpeg -i` says of a file (no ffprobe needed on the mini). */
export function parseVideoFacts(said: string): VideoFacts | null {
  const kbps = Number(/Duration:[^\n]*bitrate:\s*(\d+)\s*kb\/s/.exec(said)?.[1]);
  const stream = /Video:\s*(\w+)[^\n]*?\s(\d{2,5})x(\d{2,5})/.exec(said);
  if (!stream || !Number.isFinite(kbps)) return null;
  return { codec: stream[1]!, width: Number(stream[2]), height: Number(stream[3]), kbps };
}

/** With no output asked, ffmpeg always ends in error: what matters is what it said. */
export const videoFactsOf = (file: string): Promise<VideoFacts | null> =>
  new Promise((resolve) => {
    execFile(process.env.FFMPEG_BIN || 'ffmpeg', ['-hide_banner', '-i', file], { timeout: READ_TIMEOUT_MS }, (_error, _out, said) => resolve(parseVideoFacts(String(said ?? ''))));
  });

/** Whether an mp4 carries its index before the picture, so it starts while it downloads. */
export async function indexComesFirst(file: string): Promise<boolean> {
  const handle = await open(file, 'r');
  try {
    const header = Buffer.alloc(BOX_HEADER);
    let at = 0;
    for (let box = 0; box < MAX_BOXES; box += 1) {
      const { bytesRead } = await handle.read(header, 0, BOX_HEADER, at);
      if (bytesRead < BOX_HEADER) return false;
      const type = header.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      const size = header.readUInt32BE(0) === LARGE_SIZE ? Number(header.readBigUInt64BE(8)) : header.readUInt32BE(0);
      if (size < 8) return false;
      at += size;
    }
    return false;
  } finally {
    await handle.close();
  }
}
