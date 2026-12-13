import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compactArgs, ffmpegCompactor, keepCompacted, MIN_BYTES_TO_COMPACT, shouldCompact } from './videoCompact.js';

describe('which videos are compacted (José 12/12: heavy videos took ages to play)', () => {
  it('compacts a heavy video and leaves a light one as it came', () => {
    expect(shouldCompact('video', MIN_BYTES_TO_COMPACT)).toBe(true);
    expect(shouldCompact('video', MIN_BYTES_TO_COMPACT - 1)).toBe(false);
  });

  it('never touches photos or files', () => {
    expect(shouldCompact('image', 50_000_000)).toBe(false);
    expect(shouldCompact('file', 50_000_000)).toBe(false);
  });

  it('keeps the copy only when it is clearly lighter', () => {
    expect(keepCompacted(10_000_000, 3_000_000)).toBe(true);
    expect(keepCompacted(10_000_000, 9_500_000)).toBe(false);
    expect(keepCompacted(10_000_000, 0)).toBe(false);
  });
});

describe('the ffmpeg command', () => {
  it('caps the long side, the bitrate, and puts the index first so it starts while downloading', () => {
    // Arrange + Act
    const args = compactArgs('/in.mov', '/out.mp4', 'h264_videotoolbox');
    const joined = args.join(' ');
    // Assert
    expect(joined).toContain('-movflags +faststart');
    expect(joined).toContain('-c:v h264_videotoolbox');
    expect(joined).toContain('1280');
    expect(joined).toContain('-maxrate');
    expect(args.at(-1)).toBe('/out.mp4');
  });

  it('the software encoder uses a quality target instead of a fixed bitrate', () => {
    const joined = compactArgs('/in.mov', '/out.mp4', 'libx264').join(' ');
    expect(joined).toContain('-crf');
    expect(joined).toContain('-preset veryfast');
  });
});

const hasFfmpeg = (() => {
  try {
    execFileSync(process.env.FFMPEG_BIN || 'ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasFfmpeg)('with the real ffmpeg', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'lilachat-video-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('turns a heavy 1080p clip into a lighter 720p mp4', async () => {
    // Arrange: 3 s of 1920x1080 noise at a high bitrate, like a phone's gallery video.
    const source = path.join(dir, 'clip.mov');
    execFileSync(process.env.FFMPEG_BIN || 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '3', '-c:v', 'libx264', '-b:v', '20M', '-c:a', 'aac', '-shortest', source]);
    const target = path.join(dir, 'clip.mp4');
    // Act
    const made = await ffmpegCompactor(source, target);
    // Assert
    expect(made).toBe(true);
    expect((await stat(target)).size).toBeLessThan((await stat(source)).size);
    // ffmpeg prints the stream line on stderr: the copy is 1280x720.
    let info = '';
    try {
      execFileSync(process.env.FFMPEG_BIN || 'ffmpeg', ['-i', target], { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (error) {
      info = String((error as { stderr?: Buffer }).stderr ?? '');
    }
    expect(info).toContain('1280x720');
  }, 60_000);
});
