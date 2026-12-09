import { randomBytes } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { stickerLinkRefusalText, type StickerLinkClip, type StickerLinkErrorCode, type StickerLinkJobView, type StickerLinkSource, type StickerLinkStage } from '@lilachat/shared';
import { DownloadQuota } from './stickerLinkQuota.js';
import { cutLinkClip, preparePreview, type PreparedPreview, type WorkOutcome, type WorkStep } from './stickerLinkWork.js';
import { ytDlpVersion, type ToolRunner } from './stickerLinkTools.js';

/**
 * The jobs of a sticker from a link (spec §3.1 and §3.3). One download at a
 * time on the mini and three waiting; more is «busy». One job per person at a
 * time, 30 real downloads per hour and 100 per day (a cached video, a failure or a
 * cancel does not count, José 09/12). A preview is cached by video and range for
 * 30 minutes and shared; the whole cache stays under 2 GB, oldest out first.
 * In memory: the server is one process, and a restart only forgets previews.
 */
const MINUTE_MS = 60_000;
export const STICKER_LINK_JOB_BUDGET_MS = 90_000;
const JOB_TTL_MS = 30 * MINUTE_MS;
const PREVIEW_TTL_MS = 30 * MINUTE_MS;
const CACHE_CAP_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_WAITING = 3;
const PER_HOUR = 30;
const PER_DAY = 100;
const CLIP_TIMEOUT_MS = 20_000;
/** A progress event every 5 points is enough for the bar; more would flood the socket. */
const PROGRESS_STEP = 5;
/** Whether yt-dlp exists is asked once in a while, not on every link. */
const TOOL_CHECK_MS = 10 * MINUTE_MS;

type Job = {
  id: string;
  userId: string;
  source: StickerLinkSource;
  stage: StickerLinkStage;
  percent: number;
  createdAt: number;
  title: string | null;
  author: string | null;
  thumbnail: string | null;
  totalMs: number | null;
  error: StickerLinkErrorCode | null;
  previewKey: string | null;
  abort: AbortController;
  /** Served from the cache: no download, so it does not use the person's quota. */
  fromCache: boolean;
};
type Entry = PreparedPreview & { lastUsed: number; clips: Map<string, string> };

export type StickerLinkJobsDeps = {
  run: ToolRunner;
  root: string;
  now?: () => number;
  notify?: (userId: string, view: StickerLinkJobView) => void;
  log?: (line: string) => void;
  /** Where the preview and the filmstrip of a job are read from (signed addresses). */
  addresses: (jobId: string) => { videoUrl: string; framesUrl: string };
};

export type StartRefusal = { status: 429 | 503; code: StickerLinkErrorCode };

export class StickerLinkJobs {
  private readonly now: () => number;
  private readonly log: (line: string) => void;
  private readonly jobs = new Map<string, Job>();
  private readonly entries = new Map<string, Entry>();
  private readonly waiting: Job[] = [];
  private running: Job | null = null;
  private readonly quota = new DownloadQuota({ perHour: PER_HOUR, perDay: PER_DAY });
  private toolChecked: { at: number; version: string } | null = null;
  private rootReady: Promise<void> | null = null;
  private clipTail: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: StickerLinkJobsDeps) {
    this.now = deps.now ?? Date.now;
    this.log = deps.log ?? ((line: string) => console.log(line));
  }

  /** A new job for a link, or why not. The same link asked again while it runs gets the same job. */
  async start(userId: string, source: StickerLinkSource): Promise<{ ok: true; view: StickerLinkJobView } | ({ ok: false } & StartRefusal)> {
    this.sweep();
    const active = [this.running, ...this.waiting].find((job) => job?.userId === userId) ?? null;
    if (active && active.source.url === source.url) return { ok: true, view: this.viewOf(active) };
    if (active) return { ok: false, status: 429, code: 'busy' };
    if (!(await this.toolInstalled())) return { ok: false, status: 503, code: 'tool-missing' };
    if (this.waiting.length >= MAX_WAITING) return { ok: false, status: 503, code: 'busy' };
    if (!this.quota.allows(userId, this.now())) return { ok: false, status: 429, code: 'rate' };
    const job: Job = { id: randomBytes(12).toString('hex'), userId, source, stage: 'probing', percent: 0, createdAt: this.now(), title: null, author: null, thumbnail: null, totalMs: null, error: null, previewKey: null, abort: new AbortController(), fromCache: false };
    this.jobs.set(job.id, job);
    this.waiting.push(job);
    void this.runNext();
    return { ok: true, view: this.viewOf(job) };
  }

  /** What the person sees of their job; someone else's does not exist for them. */
  view(jobId: string, userId: string): StickerLinkJobView | null {
    this.sweep();
    const job = this.ownJob(jobId, userId);
    return job ? this.viewOf(job) : null;
  }

  /** «Cancelar»: a waiting job leaves the queue; a running one is stopped. */
  cancel(jobId: string, userId: string): boolean {
    const job = this.ownJob(jobId, userId);
    if (!job) return false;
    const index = this.waiting.indexOf(job);
    if (index >= 0) this.waiting.splice(index, 1);
    job.abort.abort();
    this.jobs.delete(jobId);
    return true;
  }

  /** The preview of a ready job (for its signed files), touched so it lives on while it is used. */
  previewOf(jobId: string): Entry | null {
    const job = this.jobs.get(jobId);
    const entry = job?.previewKey ? this.entries.get(job.previewKey) : undefined;
    if (!entry || job?.stage !== 'ready') return null;
    entry.lastUsed = this.now();
    return entry;
  }

  isClipOf(entry: Entry, clipId: string): boolean {
    return [...entry.clips.values()].includes(clipId);
  }

  /** The clip asked by the person, cut once per range and framing; its id names the file. One ffmpeg at a time. */
  async clip(jobId: string, userId: string, asked: StickerLinkClip): Promise<{ ok: true; clipId: string } | { ok: false; status: 404 | 409 | 410 | 500 }> {
    const job = this.ownJob(jobId, userId);
    if (!job) return { ok: false, status: 404 };
    if (job.stage !== 'ready') return { ok: false, status: 409 };
    const entry = this.previewOf(jobId);
    if (!entry) return { ok: false, status: 410 };
    const key = `${asked.startMs}-${asked.endMs}-${asked.frame}-${asked.frame === 'square' ? asked.cropX.toFixed(3) : ''}`;
    const known = entry.clips.get(key);
    if (known) return { ok: true, clipId: known };
    const clipId = randomBytes(8).toString('hex');
    const cut = this.clipTail.then(() => cutLinkClip(this.deps.run, entry, asked, join(entry.dir, `clip-${clipId}.mp4`), CLIP_TIMEOUT_MS));
    this.clipTail = cut.catch(() => false);
    if (!(await cut.catch(() => false))) return { ok: false, status: 500 };
    entry.clips.set(key, clipId);
    return { ok: true, clipId };
  }

  private ownJob(jobId: string, userId: string): Job | null {
    const job = this.jobs.get(jobId);
    return job && job.userId === userId ? job : null;
  }

  private viewOf(job: Job): StickerLinkJobView {
    const entry = job.previewKey ? this.entries.get(job.previewKey) : undefined;
    const preview = job.stage === 'ready' && entry ? { ...this.deps.addresses(job.id), durationMs: entry.info.durationMs, width: entry.info.width, height: entry.info.height, offsetMs: entry.offsetMs, totalMs: entry.totalMs ?? entry.info.durationMs, hasAudio: entry.info.hasAudio } : null;
    return { id: job.id, stage: job.stage, percent: job.percent, site: job.source.site, title: job.title, author: job.author, thumbnail: job.thumbnail, totalMs: job.totalMs, error: job.error ? { code: job.error, message: stickerLinkRefusalText(job.error) } : null, preview };
  }

  private tell(job: Job): void {
    this.deps.notify?.(job.userId, this.viewOf(job));
  }

  // A restart leaves folders nobody knows: the first job empties the root.
  private prepareRoot(): Promise<void> {
    this.rootReady ??= rm(this.deps.root, { recursive: true, force: true }).then(() => mkdir(this.deps.root, { recursive: true })).then(() => undefined);
    return this.rootReady;
  }

  /** Old jobs and previews go; then the oldest previews until the cache fits. No timer: it runs on each call. */
  private sweep(): void {
    const at = this.now();
    for (const [id, job] of this.jobs) if (at - job.createdAt > JOB_TTL_MS && job !== this.running && !this.waiting.includes(job)) this.jobs.delete(id);
    const byAge = [...this.entries.values()].sort((a, b) => a.lastUsed - b.lastUsed);
    let total = byAge.reduce((sum, entry) => sum + entry.bytes, 0);
    for (const entry of byAge) {
      if (entry.key === this.running?.previewKey) continue;
      if (at - entry.lastUsed <= PREVIEW_TTL_MS && total <= CACHE_CAP_BYTES) continue;
      this.entries.delete(entry.key);
      total -= entry.bytes;
      void rm(entry.dir, { recursive: true, force: true });
    }
  }

  private applyStep(job: Job, step: WorkStep): void {
    if (step.probe) Object.assign(job, { title: step.probe.title, author: step.probe.author, thumbnail: step.probe.thumbnail, totalMs: step.probe.durationMs });
    const sameStage = step.stage === job.stage;
    const percent = sameStage ? Math.max(job.percent, step.percent) : step.percent;
    const moved = !sameStage || percent - job.percent >= PROGRESS_STEP || (percent === 100 && job.percent !== 100) || Boolean(step.probe);
    job.stage = step.stage;
    job.percent = percent;
    if (moved) this.tell(job);
  }

  private async finish(job: Job, outcome: WorkOutcome, startedAt: number): Promise<void> {
    const seconds = ((this.now() - startedAt) / 1000).toFixed(1);
    if (outcome.ok) {
      const entry: Entry = this.entries.get(outcome.preview.key) ?? { ...outcome.preview, lastUsed: this.now(), clips: new Map() };
      entry.lastUsed = this.now();
      this.entries.set(entry.key, entry);
      Object.assign(job, { stage: 'ready', percent: 100, previewKey: entry.key });
      this.log(`[sticker-links] ${job.source.site} ${Math.round((entry.totalMs ?? entry.info.durationMs) / 1000)}s ready in ${seconds}s`);
    } else {
      Object.assign(job, { stage: 'failed', error: outcome.code });
      const version = outcome.code === 'tool-missing' ? 'missing' : await ytDlpVersion(this.deps.run).catch(() => null);
      this.log(`[sticker-links] ${job.source.site} failed (${outcome.code}) in ${seconds}s · yt-dlp ${version ?? '?'}${outcome.detail ? ` · ${outcome.detail.replace(/\s+/g, ' ').slice(-200)}` : ''}`);
    }
    this.tell(job);
  }

  private async runNext(): Promise<void> {
    if (this.running) return;
    const job = this.waiting.shift();
    if (!job) return;
    this.running = job;
    const startedAt = this.now();
    const timer = setTimeout(() => job.abort.abort(), STICKER_LINK_JOB_BUDGET_MS);
    try {
      await this.prepareRoot();
      const outcome = await preparePreview(job.source, {
        run: this.deps.run, root: this.deps.root, now: this.now, deadline: startedAt + STICKER_LINK_JOB_BUDGET_MS, signal: job.abort.signal,
        onStep: (step) => this.applyStep(job, step),
        cached: (key) => {
          const hit = this.entries.get(key) ?? null;
          job.fromCache = hit !== null;
          return hit;
        },
      }).catch((error: unknown): WorkOutcome => ({ ok: false, code: 'failed', detail: error instanceof Error ? error.message : String(error) }));
      if (outcome.ok && !job.fromCache) this.quota.record(job.userId, this.now());
      await this.finish(job, outcome, startedAt);
    } finally {
      clearTimeout(timer);
      this.running = null;
      this.sweep();
      void this.runNext();
    }
  }

  private async toolInstalled(): Promise<boolean> {
    // Only a yes is remembered: once yt-dlp is installed, the next link finds it.
    if (this.toolChecked && this.now() - this.toolChecked.at <= TOOL_CHECK_MS) return true;
    const version = await ytDlpVersion(this.deps.run).catch(() => null);
    this.toolChecked = version ? { at: this.now(), version } : null;
    if (!version) this.log('[sticker-links] yt-dlp is not installed (YTDLP_BIN or PATH): links answer 503');
    return version !== null;
  }
}
