import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { classifyYtDlpError, framesArgs, linkClipArgs, parsePreviewInfo, parseProbe, previewArgs, previewInfoArgs, probeArgs, progressOf, STICKER_LINK_EXTRACTORS } from './stickerLinkFetch.js';

/** José 06/12: a sticker from a link. The server runs yt-dlp and ffmpeg with argument arrays, never a shell. */
describe('probeArgs / previewArgs', () => {
  it('only the five sites\' extractors read the link, and the link goes after `--`', () => {
    // Act
    const args = probeArgs('https://youtu.be/q69xmwAffro');
    // Assert
    expect(args.slice(args.indexOf('--use-extractors'), args.indexOf('--use-extractors') + 2)).toEqual(['--use-extractors', STICKER_LINK_EXTRACTORS]);
    expect(args).toEqual(expect.arrayContaining(['--dump-single-json', '--no-playlist', '--ignore-config']));
    expect(args.slice(-2)).toEqual(['--', 'https://youtu.be/q69xmwAffro']);
  });

  it('the preview merges 360p video and its sound into an mp4 under 40 MB (no format 18 on the mini)', () => {
    const args = previewArgs('https://youtu.be/q69xmwAffro', '/tmp/x/preview.%(ext)s', { kind: 'whole' });
    const format = args[args.indexOf('-f') + 1]!;
    expect(format.split('/')[0]).toBe('bv*[height<=360][vcodec^=avc1]+ba[ext=m4a]');
    expect(args).toEqual(expect.arrayContaining(['--merge-output-format', 'mp4', '--max-filesize', String(40 * 1024 * 1024), '--socket-timeout', '15']));
    expect(args).not.toContain('--download-sections');
    expect(args.slice(-2)).toEqual(['--', 'https://youtu.be/q69xmwAffro']);
  });

  it('a long video fetches only its minute', () => {
    const args = previewArgs('https://youtu.be/q69xmwAffro', 'p.%(ext)s', { kind: 'section', startMs: 750_000, endMs: 810_000 });
    expect(args[args.indexOf('--download-sections') + 1]).toBe('*0:12:30-0:13:30');
  });
});

describe('progressOf', () => {
  it('reads our tagged lines only', () => {
    expect(progressOf('LILA-PROGRESS  59.9% 134')).toEqual({ format: '134', percent: 59.9 });
    expect(progressOf('LILA-PROGRESS 100.0% 140')).toEqual({ format: '140', percent: 100 });
    expect(progressOf('[download]  59.9% of 1.2MiB')).toBeNull();
    expect(progressOf('LILA-PROGRESS   N/A% 18')).toBeNull();
  });
});

describe('parseProbe', () => {
  const probe = { id: 'q69xmwAffro', extractor_key: 'Youtube', title: 'Thor hijo de Odin', uploader: 'Animal Pensante ', duration: 23, is_live: false, live_status: 'not_live', thumbnail: 'https://i.ytimg.com/vi_webp/q69xmwAffro/maxresdefault.webp' };
  it('the example link (yt-dlp 2026.11.23, 06/12)', () => {
    expect(parseProbe(JSON.stringify(probe))).toEqual({ key: 'Youtube-q69xmwAffro', title: 'Thor hijo de Odin', author: 'Animal Pensante', durationMs: 23_000, isLive: false, thumbnail: probe.thumbnail });
  });

  it('a live or upcoming one is live; an unknown length is null', () => {
    expect(parseProbe(JSON.stringify({ ...probe, live_status: 'is_upcoming' }))?.isLive).toBe(true);
    expect(parseProbe(JSON.stringify({ ...probe, duration: undefined }))?.durationMs).toBeNull();
  });

  it('a playlist or garbage is no video; an http thumbnail is dropped; the key keeps only safe characters', () => {
    expect(parseProbe(JSON.stringify({ _type: 'playlist', id: 'x' }))).toBeNull();
    expect(parseProbe('not json')).toBeNull();
    expect(parseProbe(JSON.stringify({ ...probe, thumbnail: 'http://x/y.jpg' }))?.thumbnail).toBeNull();
    expect(parseProbe(JSON.stringify({ ...probe, id: '../../etc' }))?.key).toBe('Youtube-etc');
  });
});

/** What yt-dlp prints (its own texts, 2026.10–11): each is one clear inline line in sl-04. */
describe('classifyYtDlpError', () => {
  it.each([
    ["ERROR: [youtube] abcdefghijk: Private video. Sign in if you've been granted access to this video", 'private'],
    ['ERROR: [youtube] abcdefghijk: Sign in to confirm your age. This video may be inappropriate for some users.', 'login'],
    ['ERROR: [youtube] abcdefghijk: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication.', 'blocked'],
    ["ERROR: [youtube] abcdefghijk: Sign in to confirm you're not a bot. This helps protect our community.", 'blocked'],
    ['ERROR: unable to download video data: HTTP Error 403: Forbidden', 'blocked'],
    ['ERROR: [Instagram] C1a2B3c4D5e: Requested content is not available, rate-limit reached or login required. Use --cookies, --cookies-from-browser, --username and --password', 'login'],
    ['ERROR: [youtube] abcdefghijk: Video unavailable. The uploader has not made this video available in your country', 'geo'],
    ['ERROR: [youtube] abcdefghijk: This live event will begin in 3 hours.', 'live'],
    ['ERROR: Unsupported URL: https://example.com/x', 'unsupported'],
    ['ERROR: No suitable extractor found for URL https://example.com/video.mp4', 'unsupported'],
    ['ERROR: [twitter] 1790000000000000000: No video could be found in this tweet', 'no-video'],
    ['[download] File is larger than max-filesize (52428800 bytes > 41943040 bytes). Aborting.', 'too-heavy'],
    ['ERROR: [youtube] abcdefghijk: Video unavailable. This video has been removed by the uploader', 'private'],
    ['ERROR: [facebook] 123: Cannot parse data; please report this issue on https://github.com/yt-dlp/yt-dlp/issues', 'failed'],
  ])('%s → %s', (stderr, code) => {
    expect(classifyYtDlpError(stderr)).toBe(code);
  });
});

describe('parsePreviewInfo', () => {
  it('length, size and whether it has sound', () => {
    const json = JSON.stringify({ streams: [{ codec_type: 'video', width: 640, height: 360 }, { codec_type: 'audio' }], format: { duration: '23.452154' } });
    expect(parsePreviewInfo(json)).toEqual({ durationMs: 23_452, width: 640, height: 360, hasAudio: true });
    expect(parsePreviewInfo(JSON.stringify({ streams: [{ codec_type: 'audio' }], format: { duration: '3' } }))).toBeNull();
    expect(parsePreviewInfo('{')).toBeNull();
  });
});

describe('linkClipArgs', () => {
  it('cuts exactly with re-encoding, square crop before the scale, sound optional', () => {
    const args = linkClipArgs('in.mp4', 'out.mp4', { startMs: 12_400, endMs: 16_900, frame: 'square', cropX: 0.5 }, { width: 640, height: 360 });
    expect(args.slice(args.indexOf('-ss'), args.indexOf('-i'))).toEqual(['-ss', '12.400', '-t', '4.500']);
    expect(args[args.indexOf('-vf') + 1]).toBe('crop=360:360:140:0,scale=512:512');
    expect(args).toEqual(expect.arrayContaining(['-map', '0:a:0?', '-c:v', 'libx264', '-c:a', 'aac']));
  });

  it('«Completo» keeps the picture as it is', () => {
    expect(linkClipArgs('in.mp4', 'out.mp4', { startMs: 0, endMs: 3_000, frame: 'full', cropX: 0.5 }, { width: 640, height: 360 })).not.toContain('-vf');
  });
});

describe('ffmpeg for real: the filmstrip and the clip', () => {
  const run = promisify(execFile);
  let folder: string;
  let source: string;
  const infoOf = async (file: string) => parsePreviewInfo((await run('ffprobe', previewInfoArgs(file))).stdout);

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'sticker-link-test-'));
    source = join(folder, 'preview.mp4');
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25:duration=8', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', source]);
  }, 60_000);
  afterAll(() => rm(folder, { recursive: true, force: true }));

  it('one picture per second, numbered from 1', async () => {
    await run('ffmpeg', framesArgs(source, folder));
    const { readdir } = await import('node:fs/promises');
    const frames = (await readdir(folder)).filter((name) => name.endsWith('.jpg'));
    expect(frames.length).toBeGreaterThanOrEqual(8);
    expect(frames).toContain('1.jpg');
  }, 30_000);

  it('a square clip of 4.5 s with its sound, 512×512', async () => {
    const target = join(folder, 'square.mp4');
    await run('ffmpeg', linkClipArgs(source, target, { startMs: 2_000, endMs: 6_500, frame: 'square', cropX: 0.2 }, { width: 640, height: 360 }));
    const info = await infoOf(target);
    expect(info).toMatchObject({ width: 512, height: 512, hasAudio: true });
    expect(Math.abs(info!.durationMs - 4_500)).toBeLessThan(150);
  }, 30_000);

  it('a full clip keeps the 16:9 picture', async () => {
    const target = join(folder, 'full.mp4');
    await run('ffmpeg', linkClipArgs(source, target, { startMs: 0, endMs: 1_000, frame: 'full', cropX: 0.5 }, { width: 640, height: 360 }));
    expect(await infoOf(target)).toMatchObject({ width: 640, height: 360 });
  }, 30_000);
});
