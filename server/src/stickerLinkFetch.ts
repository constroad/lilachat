import { squareCropOf, type LinkFetchPlan, type StickerLinkClip, type StickerLinkErrorCode } from '@lilachat/shared';

/**
 * The commands of a sticker from a link (José 06/12, spec `STICKER-DESDE-ENLACE`
 * §3.1): yt-dlp reads and fetches a light preview, ffmpeg cuts the filmstrip
 * and the clip. PURE: argument arrays (never a shell string) and parsers of
 * what the tools print. The link that reaches these already passed the closed
 * list of sites (`stickerLinkSourceOf`).
 */

/** yt-dlp only uses the extractors of the five sites: a link that slips through never falls to its generic fetcher. */
export const STICKER_LINK_EXTRACTORS = 'youtube,TikTok,vm.tiktok,Instagram,facebook,facebook:reel,FacebookRedirectURL,twitter';
/** Each connection waits this long (s) before giving up. */
const SOCKET_TIMEOUT_S = '15';
/** The preview file's ceiling (spec §3.1). */
export const STICKER_LINK_MAX_BYTES = 40 * 1024 * 1024;
/**
 * 360p with its sound. The mini has no muxed format 18 (only video-only 134/230 and audio apart, 06/12), so video and
 * audio are merged; H.264 first, because every phone plays it.
 */
const PREVIEW_FORMAT = 'bv*[height<=360][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=360][ext=mp4]+ba[ext=m4a]/bv*[height<=360]+ba/b[height<=360]/b';
/** Each progress line starts with this, so nothing else yt-dlp prints is read as progress. */
const PROGRESS_TAG = 'LILA-PROGRESS';
/** The filmstrip's pictures are this tall (px): the strip on the phone is 56 dp. */
const FRAME_HEIGHT = 96;
const STICKER_SIDE = 512;
const AUDIO_BITRATE = '96k';

const COMMON = ['--use-extractors', STICKER_LINK_EXTRACTORS, '--no-playlist', '--no-warnings', '--socket-timeout', SOCKET_TIMEOUT_S, '--no-cache-dir', '--ignore-config'];

/** Reads the video (length, live, id) without fetching it. */
export function probeArgs(url: string): string[] {
  return [...COMMON, '--dump-single-json', '--', url];
}

const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

/** Fetches the light preview: the whole video, or only the minute of a long one (`--download-sections`). */
export function previewArgs(url: string, target: string, plan: Exclude<LinkFetchPlan, { kind: 'refuse' }>): string[] {
  const section = plan.kind === 'section' ? ['--download-sections', `*${clock(plan.startMs)}-${clock(plan.endMs)}`] : [];
  return [
    ...COMMON,
    '-f', PREVIEW_FORMAT,
    '--merge-output-format', 'mp4',
    '--remux-video', 'mp4',
    '--max-filesize', String(STICKER_LINK_MAX_BYTES),
    '--no-part', '--no-mtime',
    '--newline', '--progress-template', `download:${PROGRESS_TAG} %(progress._percent_str)s %(info.format_id)s`,
    ...section,
    '-o', target,
    '--', url,
  ];
}

export type ProbedVideo = { key: string; title: string | null; author: string | null; durationMs: number | null; isLive: boolean; thumbnail: string | null };

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : null);
const SAFE_KEY = /[^A-Za-z0-9_-]/g;

/** What `--dump-single-json` says, or null when it is not a single video. */
export function parseProbe(json: string): ProbedVideo | null {
  let info: Record<string, unknown>;
  try {
    info = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!info || typeof info !== 'object' || info._type === 'playlist' || typeof info.id !== 'string') return null;
  const extractor = String(info.extractor_key ?? info.extractor ?? 'video').replace(SAFE_KEY, '');
  const seconds = typeof info.duration === 'number' && info.duration > 0 ? info.duration : null;
  const thumbnail = text(info.thumbnail);
  return {
    key: `${extractor}-${info.id.replace(SAFE_KEY, '')}`.slice(0, 120),
    title: text(info.title),
    author: text(info.uploader ?? info.channel),
    durationMs: seconds === null ? null : Math.round(seconds * 1000),
    isLive: info.is_live === true || info.live_status === 'is_live' || info.live_status === 'is_upcoming',
    thumbnail: thumbnail?.startsWith('https://') ? thumbnail : null,
  };
}

/** One progress line → which file (format) and how far, or null for any other line. */
export function progressOf(line: string): { format: string; percent: number } | null {
  const match = new RegExp(`^${PROGRESS_TAG}\\s+([\\d.]+)%\\s*(\\S*)`).exec(line.trim());
  if (!match) return null;
  const percent = Number(match[1]);
  return Number.isFinite(percent) ? { format: match[2] ?? '', percent: Math.min(100, Math.max(0, percent)) } : null;
}

/** Ordered: the first that matches wins («Private video. Sign in if…» is private, not a login). */
const STDERR_RULES: readonly [RegExp, StickerLinkErrorCode][] = [
  [/private video|this video is private|video is private/i, 'private'],
  [/sign in to confirm your age|age[- ]restricted|inappropriate for some users/i, 'login'],
  [/sign in to confirm you.?re not a bot|http error 403|http error 429|too many requests|forbidden/i, 'blocked'],
  [/not available in your country|geo.?restrict|in your country/i, 'geo'],
  [/this live event|is live now|premieres in|live stream/i, 'live'],
  [/unsupported url|no suitable extractor/i, 'unsupported'],
  [/larger than max-filesize/i, 'too-heavy'],
  [/no video (could be )?found|no video formats found|there's no video|requested format is not available/i, 'no-video'],
  [/login required|log in|logged-in|requires? (a )?login|use --cookies|cookies for the authentication|registered users/i, 'login'],
  [/video unavailable|has been removed|no longer available|account .* terminated|does not exist|http error 404/i, 'private'],
];

/** Why yt-dlp gave no video, from what it printed. */
export function classifyYtDlpError(output: string): StickerLinkErrorCode {
  return STDERR_RULES.find(([pattern]) => pattern.test(output))?.[1] ?? 'failed';
}

/** Length, size and sound of the preview (ffprobe). */
export function previewInfoArgs(source: string): string[] {
  return ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', source];
}

export type PreviewInfo = { durationMs: number; width: number; height: number; hasAudio: boolean };

export function parsePreviewInfo(json: string): PreviewInfo | null {
  try {
    const info = JSON.parse(json) as { streams?: { codec_type?: string; width?: number; height?: number }[]; format?: { duration?: string } };
    const video = info.streams?.find((stream) => stream.codec_type === 'video');
    const seconds = Number(info.format?.duration);
    if (!video?.width || !video.height || !Number.isFinite(seconds) || seconds <= 0) return null;
    return { durationMs: Math.round(seconds * 1000), width: video.width, height: video.height, hasAudio: Boolean(info.streams?.some((stream) => stream.codec_type === 'audio')) };
  } catch {
    return null;
  }
}

/** One picture per second of the preview, numbered from 1 (`1.jpg`, `2.jpg`…), for the filmstrip. */
export function framesArgs(source: string, folder: string): string[] {
  return ['-y', '-loglevel', 'error', '-threads', '2', '-i', source, '-vf', `fps=1,scale=-2:${FRAME_HEIGHT}`, '-q:v', '7', `${folder}/%d.jpg`];
}

const seconds = (ms: number) => (ms / 1000).toFixed(3);

/** The clip, cut exactly (re-encoded), with its own sound when it has one; «Cuadrado» crops before scaling to 512. */
export function linkClipArgs(source: string, target: string, clip: StickerLinkClip, size: { width: number; height: number }): string[] {
  const crop = squareCropOf(clip.cropX, size.width, size.height);
  const picture = clip.frame === 'square' ? ['-vf', `crop=${crop.side}:${crop.side}:${crop.x}:${crop.y},scale=${STICKER_SIDE}:${STICKER_SIDE}`] : [];
  return [
    '-y', '-loglevel', 'error', '-threads', '2',
    '-ss', seconds(clip.startMs), '-t', seconds(clip.endMs - clip.startMs), '-i', source,
    '-map', '0:v:0', '-map', '0:a:0?',
    ...picture,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', AUDIO_BITRATE,
    '-movflags', '+faststart', target,
  ];
}
