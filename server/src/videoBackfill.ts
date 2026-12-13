import { rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Types } from 'mongoose';
import { MessageModel } from './chatModels.js';
import { mediaRoot, ownMediaRelative } from './mediaDisk.js';
import { ffmpegCompactorWithin, keepCompacted, MIN_BYTES_TO_COMPACT, type VideoCompactor } from './videoCompact.js';

/**
 * The light copy of the videos ALREADY sent in a chat (José 13/12: «Lokillos»
 * had 11 videos, 869 MB, one of 572 MB). New uploads are compacted when they
 * arrive (`videoCompact.ts`); this does the same for the old ones, once.
 *
 * The copy goes NEXT to the original (`<name>_720.mp4`) and the message points
 * at it; the original stays, so a phone that saved the old address still plays
 * it. Run on the machine that holds the media: `VIDEO_BACKFILL_CHAT=<chatId>`
 * in the server's environment and a restart; remove the variable afterwards.
 */

const COPY_SUFFIX = '_720';
/** A long video on the mini's hardware encoder takes minutes, not seconds. */
const BACKFILL_TIMEOUT_MS = 30 * 60_000;

export type StoredVideo = { seq: number; url: string; sizeBytes: number };
type Outcome = 'compacted' | 'kept' | 'light' | 'already' | 'elsewhere';

/** Where the copy of a stored video goes; null for a copy. Pure. */
export function backfillName(relative: string): string | null {
  const withoutExtension = relative.replace(/\.[^./]+$/, '');
  return withoutExtension.endsWith(COPY_SUFFIX) ? null : `${withoutExtension}${COPY_SUFFIX}.mp4`;
}

const swapLastSegment = (url: string, relative: string): string => url.replace(/[^/]+$/, path.basename(relative));

async function compactOne(video: StoredVideo, params: { root: string; compactor: VideoCompactor }): Promise<{ outcome: Outcome; url?: string; sizeBytes?: number }> {
  const relative = ownMediaRelative(video.url);
  if (!relative) return { outcome: 'elsewhere' };
  const target = backfillName(relative);
  if (!target) return { outcome: 'already' };
  if (video.sizeBytes < MIN_BYTES_TO_COMPACT) return { outcome: 'light' };
  const copy = path.join(params.root, target);
  const made = await params.compactor(path.join(params.root, relative), copy);
  const copyBytes = made ? (await stat(copy).catch(() => ({ size: 0 }))).size : 0;
  if (!keepCompacted(video.sizeBytes, copyBytes)) {
    await rm(copy, { force: true });
    return { outcome: 'kept' };
  }
  return { outcome: 'compacted', url: swapLastSegment(video.url, target), sizeBytes: copyBytes };
}

type Result = { seq: number; outcome: Outcome; from: number; to?: number; url?: string };

/** One video after another (the encoder is shared with the uploads): what happened to each, and the new address of the compacted. */
export async function compactChatVideos(params: { root: string; videos: readonly StoredVideo[]; compactor: VideoCompactor }): Promise<Result[]> {
  const results: Result[] = [];
  for (const video of params.videos) {
    const done = await compactOne(video, params);
    results.push({ seq: video.seq, outcome: done.outcome, from: video.sizeBytes, ...(done.sizeBytes ? { to: done.sizeBytes } : {}), ...(done.url ? { url: done.url } : {}) });
  }
  return results;
}

async function backfillChat(chatId: string, root: string): Promise<void> {
  const chat = new Types.ObjectId(chatId);
  const messages = await MessageModel.find({ chatId: chat, kind: 'video', deletedAt: { $exists: false } }).select('seq media.url media.sizeBytes').sort({ seq: 1 }).lean();
  const videos = messages.flatMap((message) => (message.media?.url ? [{ seq: message.seq, url: message.media.url, sizeBytes: message.media.sizeBytes ?? 0 }] : []));
  const results = await compactChatVideos({ root, videos, compactor: ffmpegCompactorWithin(BACKFILL_TIMEOUT_MS) });
  const updates = results.flatMap((result) => (result.outcome === 'compacted' && result.url && result.to ? [{ updateOne: { filter: { chatId: chat, seq: result.seq }, update: { $set: { 'media.url': result.url, 'media.sizeBytes': result.to, 'media.mime': 'video/mp4' } } } }] : []));
  if (updates.length > 0) await MessageModel.bulkWrite(updates);
  for (const result of results) console.log(`[video-backfill] ${chatId} #${result.seq} ${result.outcome} ${result.from} → ${result.to ?? result.from}`);
}

/** Runs the backfill of `VIDEO_BACKFILL_CHAT` (comma-separated chat ids) in the background, if set. */
export function startVideoBackfill(): void {
  const chatIds = (process.env.VIDEO_BACKFILL_CHAT ?? '').split(',').map((id) => id.trim()).filter((id) => Types.ObjectId.isValid(id));
  const root = mediaRoot();
  if (chatIds.length === 0 || !root) return;
  void (async () => {
    for (const chatId of chatIds) await backfillChat(chatId, root).catch((error: unknown) => console.error(`[video-backfill] ${chatId} failed:`, error instanceof Error ? error.message : error));
    console.log('[video-backfill] done: remove VIDEO_BACKFILL_CHAT');
  })();
}
