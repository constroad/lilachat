/**
 * A sticker from a video link (José 06/12, spec `STICKER-DESDE-ENLACE`): a
 * YouTube, Shorts, TikTok, Instagram, Facebook or X link is fetched by the
 * server as a light preview, the person trims 0.5–6 s of it, and the clip goes
 * to the sticker editor that already exists. PURE: the closed list of sites
 * (the server never fetches anything else, against SSRF), the fetch plan of a
 * long video, the trim steps, the square crop and the inline error texts.
 */
import { VIDEO_STICKER_MAX_MS, VIDEO_STICKER_MIN_MS } from './soundStickers.js';

export type StickerLinkSite = 'youtube' | 'tiktok' | 'instagram' | 'facebook' | 'x';
/** A link the server may fetch: rebuilt from its parts (always https, no credentials, no port). */
export type StickerLinkSource = { site: StickerLinkSite; label: string; url: string; startHintMs: number | null };

/** The ONLY hosts the server hands to the downloader. Anything else is refused before it runs. */
const SITE_OF_HOST: Readonly<Record<string, StickerLinkSite>> = {
  'youtube.com': 'youtube',
  'www.youtube.com': 'youtube',
  'm.youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'tiktok.com': 'tiktok',
  'www.tiktok.com': 'tiktok',
  'm.tiktok.com': 'tiktok',
  'vm.tiktok.com': 'tiktok',
  'vt.tiktok.com': 'tiktok',
  'instagram.com': 'instagram',
  'www.instagram.com': 'instagram',
  'facebook.com': 'facebook',
  'www.facebook.com': 'facebook',
  'm.facebook.com': 'facebook',
  'web.facebook.com': 'facebook',
  'fb.watch': 'facebook',
  'x.com': 'x',
  'www.x.com': 'x',
  'mobile.x.com': 'x',
  'twitter.com': 'x',
  'www.twitter.com': 'x',
  'mobile.twitter.com': 'x',
};

const LABEL: Record<StickerLinkSite, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', x: 'X' };
/** A real link is a few hundred characters; more is not a video link. */
const MAX_LINK_LENGTH = 2_048;
const MS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3_600;
const DURATION_PARTS = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/;

/** «750», «1m2s» or «1h0m5s» → ms; anything else (or zero) → null. */
function startHintOf(raw: string | null): number | null {
  if (!raw) return null;
  const match = DURATION_PARTS.exec(raw);
  if (!match || !match[0]) return null;
  const seconds = Number(match[1] ?? 0) * SECONDS_PER_HOUR + Number(match[2] ?? 0) * SECONDS_PER_MINUTE + Number(match[3] ?? 0);
  return seconds > 0 ? seconds * MS_PER_SECOND : null;
}

const hashParam = (hash: string, name: string): string | null => new URLSearchParams(hash.replace(/^#/, '')).get(name);

type PathCheck = (path: string[], host: string, url: URL) => boolean;

/** The path of a video on each site (not a channel, a profile or the home page). */
const VIDEO_PATH: Record<StickerLinkSite, PathCheck> = {
  youtube: (path, host, url) => (host === 'youtu.be' ? path.length >= 1 : (path[0] === 'watch' && url.searchParams.has('v')) || (['shorts', 'live', 'embed'].includes(path[0] ?? '') && path.length >= 2)),
  tiktok: (path, host) => (host.startsWith('vm.') || host.startsWith('vt.') ? path.length >= 1 : path.includes('video')),
  instagram: (path) => ['p', 'reel', 'reels', 'tv'].includes(path[0] ?? '') && path.length >= 2,
  facebook: (path, host) => (host === 'fb.watch' ? path.length >= 1 : ['watch', 'reel', 'share'].includes(path[0] ?? '') || path.includes('videos')),
  x: (path) => path.includes('status'),
};

const isVideoPath = (site: StickerLinkSite, host: string, url: URL): boolean => VIDEO_PATH[site](url.pathname.split('/').filter(Boolean), host, url);

/** The site, the canonical link and the `t=` of a video link; null for anything the server must not fetch. */
export function stickerLinkSourceOf(link: string): StickerLinkSource | null {
  if (typeof link !== 'string' || link.length > MAX_LINK_LENGTH) return null;
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  const site = SITE_OF_HOST[host];
  if (!site || !isVideoPath(site, host, url)) return null;
  const startHintMs = startHintOf(url.searchParams.get('t') ?? url.searchParams.get('start') ?? hashParam(url.hash, 't'));
  return { site, label: LABEL[site], url: `https://${host}${url.pathname}${url.search}`, startHintMs };
}

/** Up to 10 minutes the whole video comes (~23 MB at 360p). */
export const STICKER_LINK_WHOLE_MAX_MS = 10 * SECONDS_PER_MINUTE * MS_PER_SECOND;
/** Up to 3 hours only one minute of it comes. */
export const STICKER_LINK_LONG_MAX_MS = 3 * SECONDS_PER_HOUR * MS_PER_SECOND;
/** The minute fetched from a long video. */
export const STICKER_LINK_SECTION_MS = SECONDS_PER_MINUTE * MS_PER_SECOND;

export type LinkFetchPlan = { kind: 'whole' } | { kind: 'section'; startMs: number; endMs: number } | { kind: 'refuse'; code: 'live' | 'too-long' };

/** What to fetch: the whole video, the minute from the link's `t=` (José 06/12), or nothing. */
export function linkFetchPlanOf(input: { durationMs: number | null; isLive: boolean; startHintMs: number | null }): LinkFetchPlan {
  if (input.isLive) return { kind: 'refuse', code: 'live' };
  const total = input.durationMs;
  if (total === null || !Number.isFinite(total) || total <= STICKER_LINK_WHOLE_MAX_MS) return { kind: 'whole' };
  if (total > STICKER_LINK_LONG_MAX_MS) return { kind: 'refuse', code: 'too-long' };
  const startMs = Math.max(0, Math.min(input.startHintMs ?? 0, total - STICKER_LINK_SECTION_MS));
  return { kind: 'section', startMs, endMs: startMs + STICKER_LINK_SECTION_MS };
}

export type LinkTrim = { startMs: number; endMs: number };
/** The ±0,1 s buttons of «Inicio» and «Fin» (design sl-07). */
export const STICKER_LINK_NUDGE_MS = 100;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** One edge moved by `deltaMs`: the clip stays between 0.5 and 6 s, inside the video. */
export function nudgeTrim(trim: LinkTrim, edge: 'start' | 'end', deltaMs: number, videoMs: number): LinkTrim {
  if (edge === 'start') {
    const earliest = Math.max(0, trim.endMs - VIDEO_STICKER_MAX_MS);
    return { startMs: Math.round(clamp(trim.startMs + deltaMs, earliest, trim.endMs - VIDEO_STICKER_MIN_MS)), endMs: trim.endMs };
  }
  const latest = Math.min(videoMs, trim.startMs + VIDEO_STICKER_MAX_MS);
  return { startMs: trim.startMs, endMs: Math.round(clamp(trim.endMs + deltaMs, trim.startMs + VIDEO_STICKER_MIN_MS, latest)) };
}

/** How much video the filmstrip shows under the full-video bar (design sl-07: 0:08 … 0:24). */
export const STICKER_LINK_ZOOM_MS = 20_000;

/** The part of the video the filmstrip shows: ~20 s around the trim, never outside the video. */
export function zoomWindowOf(trim: LinkTrim, videoMs: number, spanMs = STICKER_LINK_ZOOM_MS): LinkTrim {
  if (videoMs <= spanMs) return { startMs: 0, endMs: Math.max(0, videoMs) };
  const center = (trim.startMs + trim.endMs) / 2;
  const startMs = Math.round(clamp(center - spanMs / 2, 0, videoMs - spanMs));
  return { startMs, endMs: startMs + spanMs };
}

/** «0:12,4»: minutes, seconds and the tenth, with a comma (design sl-07). */
export function formatClipTenths(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / (MS_PER_SECOND / 10));
  const seconds = Math.floor(tenths / 10);
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')},${tenths % 10}`;
}

const even = (value: number) => Math.max(0, Math.floor(value / 2) * 2);

/** «Cuadrado»: the biggest square of the picture, its center at `cropX` (0 left … 1 right). Even numbers for H.264. */
export function squareCropOf(cropX: number, width: number, height: number): { x: number; y: number; side: number } {
  const side = even(Math.min(width, height));
  const center = Number.isFinite(cropX) ? clamp(cropX, 0, 1) : 0.5;
  const x = even(clamp(center * width - side / 2, 0, width - side));
  return { x, y: even((height - side) / 2), side };
}

export type StickerLinkFrame = 'square' | 'full';
export type StickerLinkClip = LinkTrim & { frame: StickerLinkFrame; cropX: number };

const msOf = (value: unknown): number | null => {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
};

/** The clip asked of a preview `previewMs` long, or null when it is not 0.5–6 s inside it. */
export function stickerLinkClipOf(body: unknown, previewMs: number): StickerLinkClip | null {
  if (!body || typeof body !== 'object') return null;
  const fields = body as Record<string, unknown>;
  const startMs = msOf(fields.startMs);
  const endMs = msOf(fields.endMs);
  const frame = fields.frame === undefined ? 'square' : fields.frame;
  if (startMs === null || endMs === null || startMs < 0 || endMs > previewMs) return null;
  if (frame !== 'square' && frame !== 'full') return null;
  const length = endMs - startMs;
  if (length < VIDEO_STICKER_MIN_MS || length > VIDEO_STICKER_MAX_MS) return null;
  const cropX = typeof fields.cropX === 'number' && Number.isFinite(fields.cropX) ? clamp(fields.cropX, 0, 1) : 0.5;
  return { startMs, endMs, frame, cropX };
}

/** Why a link gave no video; each one is ONE inline line in the «Preparando» sheet (design sl-04). */
export type StickerLinkErrorCode = 'private' | 'login' | 'live' | 'geo' | 'unsupported' | 'too-long' | 'no-video' | 'blocked' | 'too-heavy' | 'busy' | 'rate' | 'tool-missing' | 'failed' | 'expired';

const REFUSAL_TEXT: Record<StickerLinkErrorCode, string> = {
  private: 'Este video no es público.',
  login: 'Esta red pide iniciar sesión para ver el video.',
  live: 'Es una transmisión en vivo.',
  geo: 'Este video no se puede ver desde nuestro país.',
  unsupported: 'Esta red no está soportada.',
  'too-long': 'El video dura más de 3 horas.',
  'no-video': 'Ese enlace no tiene un video.',
  blocked: 'La red no dejó traer el video ahora. Prueba más tarde.',
  'too-heavy': 'El video pesa demasiado para la vista previa.',
  busy: 'Hay muchos pedidos. Prueba en un minuto.',
  rate: 'Ya hiciste muchos stickers desde enlaces. Prueba más tarde.',
  'tool-missing': 'El servidor todavía no puede bajar videos.',
  failed: 'No se pudo traer el video. Prueba de nuevo.',
  expired: 'La vista previa venció. Pega el enlace de nuevo.',
};

export function stickerLinkRefusalText(code: StickerLinkErrorCode): string {
  return REFUSAL_TEXT[code];
}

/** The three steps of the «Preparando» sheet, and the two ends. */
export type StickerLinkStage = 'probing' | 'fetching' | 'thumbs' | 'ready' | 'failed';

/** The light preview the trim screen plays (its times start at 0; `offsetMs` is where it sits in the video). */
export type StickerLinkPreview = { videoUrl: string; framesUrl: string; durationMs: number; width: number; height: number; offsetMs: number; totalMs: number; hasAudio: boolean };

/** What the server says of a link job, by `GET` and by the socket (`sticker-link:progress`). */
export type StickerLinkJobView = {
  id: string;
  stage: StickerLinkStage;
  /** Of the download, 0–100. */
  percent: number;
  site: StickerLinkSite;
  title: string | null;
  author: string | null;
  thumbnail: string | null;
  totalMs: number | null;
  error: { code: StickerLinkErrorCode; message: string } | null;
  preview: StickerLinkPreview | null;
};

/** The socket event of a job's progress, to the person's own room. */
export const STICKER_LINK_PROGRESS_EVENT = 'sticker-link:progress';
/** The filmstrip has one picture per second of the preview; `framesUrl` ends in `{n}.jpg` (1-based). */
export const STICKER_LINK_FRAME_EVERY_MS = 1_000;

/** The frame picture of second `atMs` of the preview (the server numbers them from 1). */
export function stickerLinkFrameUrl(framesUrl: string, atMs: number, durationMs: number): string {
  const last = Math.max(1, Math.ceil(durationMs / STICKER_LINK_FRAME_EVERY_MS));
  const index = clamp(Math.floor(atMs / STICKER_LINK_FRAME_EVERY_MS) + 1, 1, last);
  return framesUrl.replace('{n}', String(index));
}

/** «4,5 s · máx. 6 s» (design sl-07). */
export function clipLengthChip(trim: LinkTrim): string {
  const tenths = Math.round((trim.endMs - trim.startMs) / (MS_PER_SECOND / 10)) / 10;
  return `${String(tenths).replace('.', ',')} s · máx. ${VIDEO_STICKER_MAX_MS / MS_PER_SECOND} s`;
}

/** The first trim of a preview: from the link's `t=` when it falls inside, as long as allowed. */
export function initialLinkTrim(preview: { durationMs: number; offsetMs: number }, startHintMs: number | null): LinkTrim | null {
  if (preview.durationMs < VIDEO_STICKER_MIN_MS) return null;
  const hinted = startHintMs === null ? 0 : startHintMs - preview.offsetMs;
  const startMs = Math.round(clamp(hinted, 0, Math.max(0, preview.durationMs - VIDEO_STICKER_MIN_MS)));
  return { startMs, endMs: Math.min(preview.durationMs, startMs + VIDEO_STICKER_MAX_MS) };
}
