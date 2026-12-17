import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { promisify } from 'node:util';
import { buildMediaPath, buildStorageName, isLightVideo, type VideoFacts } from '@lilachat/shared';
import type { Disco } from './disco.js';
import { buildLilaUploader, type MediaUploader, type UploadOutcome, type UploadTarget, type UploadedMedia } from './mediaClient.js';
import { MEDIA_PREFIX, mediaDisk } from './mediaDisk.js';
import { pdfThumbnail as pdfFirstPage, type PdfThumbnail } from './pdfThumbnail.js';
import { ffmpegCompactor, ffmpegIndexFirst, keepCompacted, shouldCompact, type VideoCompactor } from './videoCompact.js';
import { indexComesFirst, videoFactsOf } from './videoFacts.js';

const run = promisify(execFile);
const THUMB_SIDE = 640;
const THUMB_QUALITY = 72;
const HASH_IN_NAME = 16;
const VIDEO_THUMB_TIMEOUT_MS = 20_000;
const THUMBS_FOLDER = 'thumbs';

export type VideoThumbnailMaker = (video: string, thumb: string) => Promise<boolean>;
export type PdfThumbnailMaker = (pdf: string, thumb: string) => Promise<PdfThumbnail>;
const isPdf = (mimeType: string, fileName: string): boolean => mimeType === 'application/pdf' || /\.pdf$/i.test(fileName);

/** The first frame with the ffmpeg of the machine (`FFMPEG_BIN` or the one on PATH); false when there is none. */
const ffmpegThumbnail: VideoThumbnailMaker = async (video, thumb) => {
  try {
    await run(process.env.FFMPEG_BIN || 'ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-frames:v', '1', '-vf', `scale='min(${THUMB_SIDE},iw)':-2`, '-q:v', '4', thumb], { timeout: VIDEO_THUMB_TIMEOUT_MS });
    return true;
  } catch {
    return false;
  }
};

async function imageThumbnail(image: string, thumb: string): Promise<boolean> {
  const { default: sharp } = await import('sharp');
  return sharp(image).rotate().resize(THUMB_SIDE, THUMB_SIDE, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: THUMB_QUALITY, mozjpeg: true }).toFile(thumb).then(() => true, () => false);
}

/**
 * The original's own aspect ratio, read from the thumbnail frame already drawn (a resize that keeps
 * proportion, or ffmpeg's first frame): no ffprobe needed, and it works the same for a photo or a video.
 */
async function shapeOf(thumb: string): Promise<{ width: number; height: number } | null> {
  const { default: sharp } = await import('sharp');
  const { width, height } = await sharp(thumb).metadata().catch(() => ({ width: undefined, height: undefined }));
  return width && height ? { width, height } : null;
}

/** `image-<stamp>.png` → `image-<stamp>_<hash16>.png`: our URLs are public, so they must not be guessable. */
const nameWithHash = (storageName: string, hash: string): string => {
  const dot = storageName.lastIndexOf('.');
  const base = dot === -1 ? storageName : storageName.slice(0, dot);
  return `${base}_${hash.slice(0, HASH_IN_NAME)}${dot === -1 ? '' : storageName.slice(dot)}`;
};

/**
 * Uploads to our own disk (pending 82) with the same answer lila gave: URL,
 * thumbnail, its status and the stream URL. While the root has no marker
 * (before `medios:init` runs on the mini) uploads keep going to lila, so nobody
 * loses a photo during the move.
 */
type LocalDeps = { disk: () => Disco | null; fallback: MediaUploader; videoThumbnail?: VideoThumbnailMaker; pdfThumbnail?: PdfThumbnailMaker; videoCompactor?: VideoCompactor; videoFacts?: (file: string) => Promise<VideoFacts | null>; videoIndexer?: VideoCompactor; now?: () => Date };

/** Its picture, if it has one: a photo, a video's first frame, a PDF's first page (José 17/11) with its page count. */
async function thumbnailOf(deps: LocalDeps, params: UploadTarget, source: string, target: string): Promise<{ made: boolean; pages?: number }> {
  if (params.kind === 'image') return { made: await imageThumbnail(source, target) };
  if (params.kind === 'video') return { made: await (deps.videoThumbnail ?? ffmpegThumbnail)(source, target) };
  if (params.kind === 'file' && isPdf(params.mimeType, params.fileName)) return (deps.pdfThumbnail ?? pdfFirstPage)(source, target);
  return { made: false };
}

const asMp4 = (name: string): string => `${name.replace(/\.[^./]+$/, '')}.mp4`;

type Kept = { file: string; bytes: number; name: string };

const sizeOf = async (file: string): Promise<number> => (await stat(file).catch(() => ({ size: 0 }))).size;

/** One the phone already made light (José 17/12) is never encoded again: at most its index moves to the front, so it starts while it downloads. */
async function alreadyLight(deps: LocalDeps, received: { temporal: string; bytes: number }, name: string): Promise<Kept | null> {
  if (!isLightVideo(await (deps.videoFacts ?? videoFactsOf)(received.temporal))) return null;
  const original = { file: received.temporal, bytes: received.bytes, name };
  if (await indexComesFirst(received.temporal)) return original;
  const copy = `${received.temporal}.mp4`;
  const bytes = (await (deps.videoIndexer ?? ffmpegIndexFirst)(received.temporal, copy)) ? await sizeOf(copy) : 0;
  await rm(bytes ? received.temporal : copy, { force: true });
  return bytes ? { file: copy, bytes, name: asMp4(name) } : original;
}

/** A heavy video becomes its light mp4 copy (`videoCompact.ts`, José 12/12); anything else, or a copy not worth it, stays as received. */
async function lightVersion(deps: LocalDeps, kind: string, received: { temporal: string; bytes: number }, name: string): Promise<Kept> {
  const original = { file: received.temporal, bytes: received.bytes, name };
  if (!shouldCompact(kind, received.bytes)) return original;
  const light = await alreadyLight(deps, received, name);
  if (light) return light;
  const copy = `${received.temporal}.mp4`;
  const copyBytes = (await (deps.videoCompactor ?? ffmpegCompactor)(received.temporal, copy)) ? await sizeOf(copy) : 0;
  if (!keepCompacted(received.bytes, copyBytes)) {
    await rm(copy, { force: true });
    return original;
  }
  await rm(received.temporal, { force: true });
  return { file: copy, bytes: copyBytes, name: asMp4(name) };
}

/** The bytes into the disk (hashed on the way), its thumbnail and the answer lila gave. */
async function storeOnDisk(deps: LocalDeps, disk: Disco, params: UploadTarget, bytes: Readable): Promise<UploadOutcome> {
  const received = await disk.recibir(bytes);
  const kept = await lightVersion(deps, params.kind, received, nameWithHash(buildStorageName(params.fileName, params.kind, (deps.now ?? (() => new Date()))()), received.huella));
  const name = kept.name;
  const relative = `${buildMediaPath(params.chatId)}/${name}`;
  await disk.mover(kept.file, relative);
  const thumbRelative = `${THUMBS_FOLDER}/${received.huella}.jpg`;
  await mkdir(path.join(disk.raiz, THUMBS_FOLDER), { recursive: true });
  const thumbnail = await thumbnailOf(deps, params, path.join(disk.raiz, relative), path.join(disk.raiz, thumbRelative));
  const shape = thumbnail.made ? await shapeOf(path.join(disk.raiz, thumbRelative)) : null;
  return { ok: true, media: diskMedia({ url: `${MEDIA_PREFIX}${relative}`, thumbRelative, made: thumbnail.made, pages: thumbnail.pages, kind: params.kind, shape, sizeBytes: kept.bytes, storageName: name }) };
}

/** Our disk when it answers; lila while it does not. */
async function mountedDisk(deps: LocalDeps): Promise<Disco | null> {
  const disk = deps.disk();
  return disk && (await disk.estado()) === 'montado' ? disk : null;
}

export function buildLocalUploader(deps: LocalDeps): MediaUploader {
  return {
    async upload(params) {
      const disk = await mountedDisk(deps);
      return disk ? storeOnDisk(deps, disk, params, Readable.from(params.bytes)) : deps.fallback.upload(params);
    },
    async uploadFile(params) {
      const disk = await mountedDisk(deps);
      if (disk) return storeOnDisk(deps, disk, params, createReadStream(params.filePath));
      return deps.fallback.uploadFile ? deps.fallback.uploadFile(params) : deps.fallback.upload({ ...params, bytes: await readFile(params.filePath) });
    },
  };
}

type DiskMediaFacts = { url: string; thumbRelative: string; made: boolean; pages?: number; kind: string; shape: { width: number; height: number } | null; sizeBytes: number; storageName: string };

function diskMedia(facts: DiskMediaFacts): UploadedMedia {
  return {
    url: facts.url,
    ...(facts.made ? { thumbnailUrl: `${MEDIA_PREFIX}${facts.thumbRelative}` } : {}),
    thumbnailStatus: facts.made ? 'ready' : 'unsupported',
    ...(facts.kind === 'video' ? { streamUrl: facts.url } : {}),
    ...(facts.pages ? { pages: facts.pages } : {}),
    ...(facts.shape ?? {}),
    sizeBytes: facts.sizeBytes,
    storageName: facts.storageName,
  };
}

/** What every route uploads with: our disk when `CHAT_STORAGE_ROOT` is set, lila while it is not. */
export function defaultMediaUploader(): MediaUploader {
  const lila = buildLilaUploader();
  return process.env.CHAT_STORAGE_ROOT ? buildLocalUploader({ disk: mediaDisk, fallback: lila }) : lila;
}
