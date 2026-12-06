import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { linkFetchPlanOf, type LinkFetchPlan, type StickerLinkClip, type StickerLinkErrorCode, type StickerLinkSource } from '@lilachat/shared';
import { classifyYtDlpError, framesArgs, linkClipArgs, parsePreviewInfo, parseProbe, previewArgs, previewInfoArgs, probeArgs, progressOf, STICKER_LINK_MAX_BYTES, type PreviewInfo, type ProbedVideo } from './stickerLinkFetch.js';
import { ffmpegBin, ffprobeBin, ytDlpBin, type ToolRunner } from './stickerLinkTools.js';

/**
 * The work of a sticker from a link, step by step (spec §3.1): read the video,
 * decide what to fetch, fetch the light preview, measure it and cut its
 * filmstrip. Every step has the time left of the job (90 s in all); a failure
 * deletes its own folder before answering.
 */
export const PREVIEW_FILE = 'preview.mp4';
export const FRAMES_FOLDER = 'frames';
/** ffprobe answers in a moment; the filmstrip of 10 minutes takes a few seconds on the mini. */
const PROBE_INFO_TIMEOUT_MS = 15_000;
/** The first file of a merged download (the video) weighs most: it fills the bar up to here. */
const FIRST_FILE_SHARE = 85;
const PERCENT = 100;

export type PreparedPreview = { key: string; dir: string; bytes: number; info: PreviewInfo; offsetMs: number; totalMs: number | null; probe: ProbedVideo };
export type WorkStep = { stage: 'probing' | 'fetching' | 'thumbs'; percent: number; probe?: ProbedVideo };
export type WorkContext = {
  run: ToolRunner;
  root: string;
  deadline: number;
  now: () => number;
  signal: AbortSignal;
  onStep: (step: WorkStep) => void;
  /** A preview already fetched for this video and range, reused instead of fetching again. */
  cached: (key: string) => PreparedPreview | null;
};

const left = (context: WorkContext) => Math.max(1_000, context.deadline - context.now());
const failed = (code: StickerLinkErrorCode) => ({ ok: false as const, code });

/** The cache key of a video and the part of it fetched: two people with the same Short share one download. */
export const previewKeyOf = (probe: ProbedVideo, plan: Exclude<LinkFetchPlan, { kind: 'refuse' }>) => (plan.kind === 'whole' ? `${probe.key}-all` : `${probe.key}-${plan.startMs}`);

async function probeOf(source: StickerLinkSource, context: WorkContext): Promise<{ ok: true; probe: ProbedVideo } | { ok: false; code: StickerLinkErrorCode; detail?: string }> {
  const answer = await context.run(ytDlpBin(), probeArgs(source.url), { timeoutMs: left(context), signal: context.signal });
  if (answer.missing) return failed('tool-missing');
  if (answer.timedOut) return failed('failed');
  if (answer.code !== 0) return { ok: false, code: classifyYtDlpError(`${answer.stderr}\n${answer.stdout}`), detail: answer.stderr.slice(-300) };
  const probe = parseProbe(answer.stdout);
  return probe ? { ok: true, probe } : failed('no-video');
}

/** Turns yt-dlp's per-file progress into one bar: a merged download is two files (video, then sound). */
function progressReporter(context: WorkContext): (line: string) => void {
  const formats: string[] = [];
  return (line) => {
    const progress = progressOf(line);
    if (!progress) return;
    if (!formats.includes(progress.format)) formats.push(progress.format);
    const first = formats.indexOf(progress.format) === 0;
    const percent = first ? (progress.percent * FIRST_FILE_SHARE) / PERCENT : FIRST_FILE_SHARE + (progress.percent * (PERCENT - FIRST_FILE_SHARE)) / PERCENT;
    context.onStep({ stage: 'fetching', percent: Math.round(percent) });
  };
}

async function fetchPreview(source: StickerLinkSource, dir: string, plan: Exclude<LinkFetchPlan, { kind: 'refuse' }>, context: WorkContext): Promise<{ ok: true; bytes: number } | { ok: false; code: StickerLinkErrorCode; detail?: string }> {
  const answer = await context.run(ytDlpBin(), previewArgs(source.url, join(dir, 'preview.%(ext)s'), plan), { timeoutMs: left(context), signal: context.signal, onLine: progressReporter(context) });
  const bytes = await stat(join(dir, PREVIEW_FILE)).then((info) => info.size, () => 0);
  if (answer.missing) return failed('tool-missing');
  if (answer.timedOut) return failed('failed');
  const output = `${answer.stderr}\n${answer.stdout}`;
  // yt-dlp ends well and writes nothing when the file is over --max-filesize.
  if (bytes === 0) {
    const code = classifyYtDlpError(output);
    return { ok: false, code: answer.code === 0 && code === 'failed' ? 'too-heavy' : code, detail: answer.stderr.slice(-300) };
  }
  return bytes > STICKER_LINK_MAX_BYTES ? failed('too-heavy') : { ok: true, bytes };
}

async function measure(dir: string, context: WorkContext): Promise<PreviewInfo | null> {
  const answer = await context.run(ffprobeBin(), previewInfoArgs(join(dir, PREVIEW_FILE)), { timeoutMs: Math.min(PROBE_INFO_TIMEOUT_MS, left(context)), signal: context.signal });
  return answer.code === 0 ? parsePreviewInfo(answer.stdout) : null;
}

/** The filmstrip is a help, not a must: without it the strip is plain. */
async function cutFrames(dir: string, context: WorkContext): Promise<number> {
  const folder = join(dir, FRAMES_FOLDER);
  await mkdir(folder, { recursive: true });
  await context.run(ffmpegBin(), framesArgs(join(dir, PREVIEW_FILE), folder), { timeoutMs: left(context), signal: context.signal });
  const names = await readdir(folder).catch(() => [] as string[]);
  const sizes = await Promise.all(names.map((name) => stat(join(folder, name)).then((info) => info.size, () => 0)));
  return sizes.reduce((sum, size) => sum + size, 0);
}

export type WorkOutcome = { ok: true; preview: PreparedPreview } | { ok: false; code: StickerLinkErrorCode; detail?: string };

/** From a link to a preview ready to trim, or why not. */
export async function preparePreview(source: StickerLinkSource, context: WorkContext): Promise<WorkOutcome> {
  context.onStep({ stage: 'probing', percent: 0 });
  const probed = await probeOf(source, context);
  if (!probed.ok) return probed;
  const probe = probed.probe;
  context.onStep({ stage: 'fetching', percent: 0, probe });
  const plan = linkFetchPlanOf({ durationMs: probe.durationMs, isLive: probe.isLive, startHintMs: source.startHintMs });
  if (plan.kind === 'refuse') return failed(plan.code);
  const key = previewKeyOf(probe, plan);
  const hit = context.cached(key);
  if (hit) return { ok: true, preview: hit };
  const dir = join(context.root, `${key}-${context.now().toString(36)}`);
  let kept = false;
  try {
    await mkdir(dir, { recursive: true });
    const fetched = await fetchPreview(source, dir, plan, context);
    if (!fetched.ok) return fetched;
    const info = await measure(dir, context);
    if (!info) return failed('no-video');
    context.onStep({ stage: 'thumbs', percent: PERCENT });
    const frameBytes = await cutFrames(dir, context);
    kept = true;
    return { ok: true, preview: { key, dir, bytes: fetched.bytes + frameBytes, info, offsetMs: plan.kind === 'section' ? plan.startMs : 0, totalMs: probe.durationMs, probe } };
  } finally {
    if (!kept) await rm(dir, { recursive: true, force: true });
  }
}

/** The clip cut from a preview, written next to it. Null when ffmpeg could not. */
export async function cutLinkClip(run: ToolRunner, preview: PreparedPreview, clip: StickerLinkClip, target: string, timeoutMs: number): Promise<boolean> {
  const answer = await run(ffmpegBin(), linkClipArgs(join(preview.dir, PREVIEW_FILE), target, clip, preview.info), { timeoutMs });
  const size = answer.code === 0 ? await stat(target).then((info) => info.size, () => 0) : 0;
  if (size === 0) await rm(target, { force: true });
  return size > 0;
}
