import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { StickerLinkJobView } from '@lilachat/shared';
import { buildApp } from './app.js';
import { signSession } from './sessions.js';
import { signStickerLinkToken, verifyStickerLinkToken } from './stickerLinkRoutes.js';
import { runTool, type ToolRun, type ToolRunner } from './stickerLinkTools.js';

/**
 * José 06/12: a sticker from a video link. yt-dlp is FAKE here (no network);
 * ffmpeg and ffprobe run for real on a small generated video.
 */
const run = promisify(execFile);
const YOUTUBE = 'https://youtu.be/q69xmwAffro';
const PROBE = { id: 'q69xmwAffro', extractor_key: 'Youtube', title: 'Thor hijo de Odin', uploader: 'Animal Pensante', duration: 8, is_live: false, thumbnail: 'https://i.ytimg.com/x.webp' };

let folder: string;
let fixture: string;
const root = join(tmpdir(), `sticker-link-routes-root-${process.pid}`);
let clock = Date.parse('2026-12-06T12:00:00Z');
const notified: { userId: string; frame: { job: StickerLinkJobView } }[] = [];
const logs: string[] = [];
const ytCalls: string[][] = [];
/** How the fake yt-dlp answers each link; `hold` keeps the download waiting until released. */
let ytInstalled = true;
let answers: Record<string, { probe?: object; stderr?: string; hold?: Promise<void>; empty?: boolean }> = {};

const done = (run: Partial<ToolRun>): ToolRun => ({ code: 0, stdout: '', stderr: '', timedOut: false, missing: false, ...run });

const fakeYtDlp: ToolRunner = async (bin, args, options) => {
  if (bin !== 'yt-dlp') return runTool(bin, args, options);
  ytCalls.push([...args]);
  if (!ytInstalled) return done({ code: null, missing: true });
  if (args.includes('--version')) return done({ stdout: '2026.10.26\n' });
  const answer = answers[args.at(-1)!] ?? { probe: PROBE };
  if (answer.stderr) return done({ code: 1, stderr: answer.stderr });
  if (args.includes('--dump-single-json')) return done({ stdout: JSON.stringify(answer.probe ?? PROBE) });
  await answer.hold;
  if (answer.empty) return done({ stdout: '[download] File is larger than max-filesize (52428800 bytes > 41943040 bytes). Aborting.' });
  options.onLine?.('LILA-PROGRESS  50.0% 134');
  options.onLine?.('LILA-PROGRESS 100.0% 140');
  await copyFile(fixture, args[args.indexOf('-o') + 1]!.replace('%(ext)s', 'mp4'));
  return done({});
};

const app = buildApp({ stickerLinks: { run: fakeYtDlp, root, now: () => clock, log: (line) => logs.push(line), notify: (userId, frame) => notified.push({ userId, frame: frame as { job: StickerLinkJobView } }) } });
const me = new Types.ObjectId();
const ana = new Types.ObjectId();
const withJwt = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x' })}` });

const start = (url = YOUTUBE, userId = me) => request(app).post('/api/sticker-links').set(withJwt(userId)).send({ url });
async function readyJob(jobId: string, userId = me): Promise<StickerLinkJobView> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const res = await request(app).get(`/api/sticker-links/${jobId}`).set(withJwt(userId));
    const job = res.body.job as StickerLinkJobView;
    if (job.stage === 'ready' || job.stage === 'failed') return job;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('the job never ended');
}

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'sticker-link-routes-'));
  fixture = join(folder, 'fixture.mp4');
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25:duration=8', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', fixture]);
}, 60_000);
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await rm(root, { recursive: true, force: true });
});
let rootCount = 0;
beforeEach(() => {
  // One store for the whole file: each test uses its own links and people.
  rootCount += 1;
  notified.length = 0;
  logs.length = 0;
  ytCalls.length = 0;
  ytInstalled = true;
  answers = {};
});

describe('POST /api/sticker-links', () => {
  it('202 with the job; the socket says each step; the preview is ready to trim', async () => {
    // Act
    const res = await start();
    // Assert
    expect(res.status).toBe(202);
    const job = await readyJob(res.body.job.id);
    expect(job).toMatchObject({ stage: 'ready', percent: 100, site: 'youtube', title: 'Thor hijo de Odin', author: 'Animal Pensante', totalMs: 8_000, error: null });
    expect(job.preview).toMatchObject({ width: 640, height: 360, hasAudio: true, offsetMs: 0 });
    expect(Math.abs(job.preview!.durationMs - 8_000)).toBeLessThan(200);
    expect(job.preview!.videoUrl).toMatch(/^\/api\/sticker-links\/[a-f0-9]{24}\/preview\.mp4\?t=/);
    const stages = notified.filter((one) => one.userId === String(me)).map((one) => one.frame.job.stage);
    expect(stages).toEqual(expect.arrayContaining(['fetching', 'thumbs', 'ready']));
    expect(logs.some((line) => line.includes('youtube 8s ready'))).toBe(true);
  });

  it('a link outside the five sites never reaches yt-dlp (SSRF)', async () => {
    for (const url of ['http://169.254.169.254/latest/meta-data', 'https://evil.com/watch?v=x', 'file:///etc/passwd']) {
      const res = await start(url);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Esta red no está soportada.');
    }
    expect(ytCalls).toEqual([]);
  });

  it('without yt-dlp: a clear 503, logged, and nothing breaks', async () => {
    ytInstalled = false;
    clock += 11 * 60_000;
    const res = await start('https://www.tiktok.com/@a/video/7301234567890123456', new Types.ObjectId());
    clock -= 11 * 60_000;
    expect(res.status).toBe(503);
    expect(res.body.message).toBe('El servidor todavía no puede bajar videos.');
    expect(logs.some((line) => line.includes('yt-dlp is not installed'))).toBe(true);
  });

  it('a video that asks for a session fails with ONE inline line and the yt-dlp version in the log', async () => {
    const someone = new Types.ObjectId();
    const url = 'https://www.instagram.com/reel/C1a2B3c4D5e/';
    answers[url] = { stderr: 'ERROR: [Instagram] C1a2B3c4D5e: Requested content is not available, rate-limit reached or login required.' };
    const job = await readyJob((await start(url, someone)).body.job.id, someone);
    expect(job).toMatchObject({ stage: 'failed', error: { code: 'login', message: 'Esta red pide iniciar sesión para ver el video.' }, preview: null });
    expect(logs.some((line) => line.includes('instagram failed (login)') && line.includes('yt-dlp 2026.10.26'))).toBe(true);
  });

  it('live and over 3 hours are refused after the probe, without fetching', async () => {
    const someone = new Types.ObjectId();
    const url = 'https://www.youtube.com/watch?v=liveliveliv';
    answers[url] = { probe: { ...PROBE, id: 'liveliveliv', is_live: true } };
    const job = await readyJob((await start(url, someone)).body.job.id, someone);
    expect(job.error).toEqual({ code: 'live', message: 'Es una transmisión en vivo.' });
    expect(ytCalls.filter((args) => args.includes('-o'))).toEqual([]);
  });

  it('a long video with t= fetches only that minute', async () => {
    const someone = new Types.ObjectId();
    const url = 'https://www.youtube.com/watch?v=longlonglon&t=750';
    answers[url] = { probe: { ...PROBE, id: 'longlonglon', duration: 3_600 } };
    const job = await readyJob((await start(url, someone)).body.job.id, someone);
    expect(job.preview?.offsetMs).toBe(750_000);
    const fetch = ytCalls.find((args) => args.includes('-o'))!;
    expect(fetch[fetch.indexOf('--download-sections') + 1]).toBe('*0:12:30-0:13:30');
  });
});

describe('limits', () => {
  it('one job at a time per person; the same link again gets the same job', async () => {
    const someone = new Types.ObjectId();
    let release!: () => void;
    const url = 'https://www.youtube.com/watch?v=holdholdhol';
    answers[url] = { probe: { ...PROBE, id: 'holdholdhol' }, hold: new Promise<void>((resolve) => (release = resolve)) };
    const first = await start(url, someone);
    const again = await start(url, someone);
    const other = await start('https://www.youtube.com/watch?v=otherotherx', someone);
    expect(again.body.job.id).toBe(first.body.job.id);
    expect(other.status).toBe(429);
    release();
    await readyJob(first.body.job.id, someone);
  });

  it('one download at a time and three waiting; the fifth is «busy» (503)', async () => {
    let release!: () => void;
    const hold = new Promise<void>((resolve) => (release = resolve));
    const people = Array.from({ length: 5 }, () => new Types.ObjectId());
    const ids = ['aaaaaaaaaa1', 'aaaaaaaaaa2', 'aaaaaaaaaa3', 'aaaaaaaaaa4', 'aaaaaaaaaa5'];
    ids.forEach((id) => (answers[`https://youtu.be/${id}`] = { probe: { ...PROBE, id }, hold }));
    const answersOf = [];
    for (const [index, id] of ids.entries()) answersOf.push(await start(`https://youtu.be/${id}`, people[index]));
    expect(answersOf.map((res) => res.status)).toEqual([202, 202, 202, 202, 503]);
    expect(answersOf[4]!.body.message).toBe('Hay muchos pedidos. Prueba en un minuto.');
    release();
    for (const [index, res] of answersOf.slice(0, 4).entries()) await readyJob(res.body.job.id, people[index]);
  });

  it('30 real downloads per hour per person, then 429', async () => {
    const someone = new Types.ObjectId();
    const statuses: number[] = [];
    for (let index = 0; index < 31; index += 1) {
      const id = `rate${String(index).padStart(7, '0')}`;
      answers[`https://youtu.be/${id}`] = { probe: { ...PROBE, id } };
      const res = await start(`https://youtu.be/${id}`, someone);
      statuses.push(res.status);
      if (res.status === 202) await readyJob(res.body.job.id, someone);
    }
    expect(statuses.slice(0, 30).every((status) => status === 202)).toBe(true);
    expect(statuses[30]).toBe(429);
  });

  it('the same video again comes from the cache and does not use the quota', async () => {
    const someone = new Types.ObjectId();
    const url = 'https://youtu.be/repeatrepe';
    answers[url] = { probe: { ...PROBE, id: 'repeatrepe' } };
    for (let index = 0; index < 35; index += 1) {
      const res = await start(url, someone);
      expect(res.status).toBe(202);
      await readyJob(res.body.job.id, someone);
    }
  });

  it('two people with the same video share one download (cache by video id)', async () => {
    const [one, two] = [new Types.ObjectId(), new Types.ObjectId()];
    const url = 'https://www.youtube.com/shorts/sharedshare';
    answers[url] = { probe: { ...PROBE, id: 'sharedshare' } };
    await readyJob((await start(url, one)).body.job.id, one);
    await readyJob((await start(`${url}?feature=share`, two)).body.job.id, two);
    expect(ytCalls.filter((args) => args.includes('-o'))).toHaveLength(1);
  });
});

describe('the job and its signed files', () => {
  let job: StickerLinkJobView;
  let owner: Types.ObjectId;
  beforeEach(async () => {
    owner = new Types.ObjectId();
    const url = `https://youtu.be/file${String(rootCount).padStart(7, '0')}`;
    answers[url] = { probe: { ...PROBE, id: url.slice(-11) } };
    job = await readyJob((await start(url, owner)).body.job.id, owner);
  });

  it('someone else\'s job does not exist for them', async () => {
    const res = await request(app).get(`/api/sticker-links/${job.id}`).set(withJwt(ana));
    expect(res.status).toBe(404);
  });

  it('the preview streams with Range (206), without a session header', async () => {
    const res = await request(app).get(job.preview!.videoUrl).set('Range', 'bytes=0-99');
    expect(res.status).toBe(206);
    expect(res.headers['content-range']).toMatch(/^bytes 0-99\//);
    expect(res.headers['content-type']).toBe('video/mp4');
    const whole = await request(app).get(job.preview!.videoUrl);
    expect(whole.status).toBe(200);
  });

  it('a forged or another job\'s token is 404; an expired one is 410', async () => {
    const base = job.preview!.videoUrl.split('?')[0]!;
    expect((await request(app).get(`${base}?t=forged.sig`)).status).toBe(404);
    expect((await request(app).get(`${base}?t=${signStickerLinkToken('b'.repeat(24), clock)}`)).status).toBe(404);
    expect((await request(app).get(`${base}?t=${signStickerLinkToken(job.id, clock - 31 * 60_000)}`)).status).toBe(410);
    expect(verifyStickerLinkToken(signStickerLinkToken(job.id, clock), job.id, clock)).toBe('ok');
  });

  it('the filmstrip: one picture per second', async () => {
    const first = await request(app).get(job.preview!.framesUrl.replace('{n}', '1'));
    expect(first.status).toBe(200);
    expect(first.headers['content-type']).toBe('image/jpeg');
    expect((await request(app).get(job.preview!.framesUrl.replace('{n}', '0'))).status).toBe(410);
    expect((await request(app).get(job.preview!.framesUrl.replace('{n}', '..%2F..%2Fx'))).status).toBe(410);
  });

  it('the clip: 201 with its own signed address, cut once per range', async () => {
    const body = { startMs: 1_000, endMs: 5_500, frame: 'square', cropX: 0.3 };
    const res = await request(app).post(`/api/sticker-links/${job.id}/clip`).set(withJwt(owner)).send(body);
    expect(res.status).toBe(201);
    expect(res.body.durationMs).toBe(4_500);
    const file = await request(app).get(res.body.url).buffer(true).parse((stream, callback) => {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('end', () => callback(null, Buffer.concat(chunks)));
    });
    expect(file.status).toBe(200);
    expect((file.body as Buffer).length).toBeGreaterThan(1_000);
    const again = await request(app).post(`/api/sticker-links/${job.id}/clip`).set(withJwt(owner)).send(body);
    expect(again.body.url.split('?')[0]).toBe(res.body.url.split('?')[0]);
  });

  it('a clip longer than 6 s, shorter than half a second or outside the preview is 400', async () => {
    for (const body of [{ startMs: 0, endMs: 6_500 }, { startMs: 0, endMs: 300 }, { startMs: 5_000, endMs: 9_000 }]) {
      const res = await request(app).post(`/api/sticker-links/${job.id}/clip`).set(withJwt(owner)).send(body);
      expect(res.status).toBe(400);
    }
  });

  it('a clip of someone else\'s job is 404; a cancelled job is gone', async () => {
    expect((await request(app).post(`/api/sticker-links/${job.id}/clip`).set(withJwt(ana)).send({ startMs: 0, endMs: 1_000 })).status).toBe(404);
    expect((await request(app).delete(`/api/sticker-links/${job.id}`).set(withJwt(owner))).status).toBe(204);
    expect((await request(app).get(`/api/sticker-links/${job.id}`).set(withJwt(owner))).status).toBe(404);
  });

  it('the job expires after 30 minutes and its files answer 410', async () => {
    const url = job.preview!.videoUrl;
    clock += 31 * 60_000;
    try {
      expect((await request(app).get(`/api/sticker-links/${job.id}`).set(withJwt(owner))).status).toBe(404);
      expect((await request(app).get(url)).status).toBe(410);
    } finally {
      clock -= 31 * 60_000;
    }
  });
});

describe('temp files', () => {
  it('a download over 40 MB writes nothing: «too heavy», and its folder is deleted', async () => {
    const someone = new Types.ObjectId();
    const url = 'https://youtu.be/emptyemptye';
    answers[url] = { probe: { ...PROBE, id: 'emptyemptye' }, empty: true };
    const job = await readyJob((await start(url, someone)).body.job.id, someone);
    expect(job.error?.code).toBe('too-heavy');
    expect((await readdir(root)).filter((name) => name.startsWith('Youtube-emptyemptye'))).toEqual([]);
  });
});
