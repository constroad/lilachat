import type { GalleryItem } from './botBlocks.js';
import { WHATSAPP_SOMEONE, type WhatsappGroupMessage, type WhatsappTimelineItem } from './clientWhatsapp.js';
import type { ViewableFile } from './fileViewer.js';

/**
 * The photos and videos of the client's «WhatsApp» tab as the chat draws them (José 29/12, CORPORACION COPSAC · OBRA
 * AUCALLAMA: the lines Obrix sent showed a 110 px thumbnail under a caption bigger than the picture, and a tap did
 * nothing). Each line or group message gives its pictures whole, with their shape, for the chat's own photo bubble and
 * album; every picture of the tab, in order, is the viewer's gallery. PURE: app and web.
 */
export type WhatsappTabPicture = { key: string; kind: 'image' | 'video'; url: string; thumbUrl?: string; mime: string; width?: number; height?: number; durationMs?: number; name: string; when: string };

/** What the tab knows of a chat message: its photo (`media`) or, for a bot, its files. */
export type WhatsappMediaSource = { seq: number; media?: { url?: string; thumbUrl?: string; mime?: string; width?: number; height?: number; durationMs?: number } | null; files?: readonly GalleryItem[] | null };
type LogFile = { seq: number; kind: string; file?: number; thumbUrl?: string };
type LogEntry = { id: string; by: string; at: string; files: readonly LogFile[] };

const PICTURE_MIMES: Record<string, string> = { image: 'image/jpeg', video: 'video/mp4' };
const UNKNOWN_MIME = 'application/octet-stream';

/** The real mime, else the one its kind implies (WhatsApp's mirror sometimes brings none). */
function mimeOf(kind: string, mime: string | undefined): string | null {
  if (mime && mime !== UNKNOWN_MIME && /^(image|video)\//.test(mime)) return mime;
  return mime && mime !== UNKNOWN_MIME ? null : (PICTURE_MIMES[kind] ?? null);
}

type Found = Omit<WhatsappTabPicture, 'key' | 'name' | 'when'>;

/** A bot's file of the line: its own address, the picture the log saved first. */
function botPicture(one: LogFile, source: WhatsappMediaSource | undefined): Found | null {
  const file = source?.files?.[one.file!];
  const url = file?.url ?? one.thumbUrl;
  const mime = mimeOf(one.kind, file?.mime);
  if (!url || !mime) return null;
  const thumbUrl = one.thumbUrl ?? file?.thumbUrl;
  return { kind: mime.startsWith('video/') ? 'video' : 'image', url, mime, ...(thumbUrl ? { thumbUrl } : {}) };
}

/** A person's photo or video of the line: the chat's own message, with its shape. */
function personPicture(one: LogFile, source: WhatsappMediaSource | undefined): Found | null {
  const media = source?.media;
  const mime = mimeOf(one.kind, media?.mime);
  if (!media?.url || !mime) return null;
  const { url, thumbUrl, width, height, durationMs } = media;
  return { kind: mime.startsWith('video/') ? 'video' : 'image', url, mime, ...(thumbUrl ? { thumbUrl } : {}), ...(width && height ? { width, height } : {}), ...(durationMs ? { durationMs } : {}) };
}

/**
 * A line's files: its photos and videos whole (`pictures`), and what stays a small tile (`others`): a document, or a
 * photo of a chat the tab has not loaded and whose picture the log does not keep.
 */
export function whatsappEntryMedia(entry: LogEntry, lookup: ReadonlyMap<number, WhatsappMediaSource>): { pictures: WhatsappTabPicture[]; others: LogFile[] } {
  const pictures: WhatsappTabPicture[] = [];
  const others: LogFile[] = [];
  entry.files.forEach((one, index) => {
    const source = lookup.get(one.seq);
    const found = one.kind === 'file' ? null : one.file !== undefined ? botPicture(one, source) : personPicture(one, source);
    if (found) pictures.push({ key: `${entry.id}-${index}`, ...found, name: entry.by, when: entry.at });
    else others.push(one);
  });
  return { pictures, others };
}

/** A photo or video the group wrote, whole; null for anything else or one without its file. */
export function whatsappGroupPicture(message: WhatsappGroupMessage): WhatsappTabPicture | null {
  const media = message.media;
  if (!media?.url || !(message.kind in PICTURE_MIMES)) return null;
  const mime = mimeOf(message.kind, media.mime);
  if (!mime) return null;
  const { url, thumbUrl, width, height, durationMs } = media;
  return { key: message.id, kind: mime.startsWith('video/') ? 'video' : 'image', url, mime, ...(thumbUrl ? { thumbUrl } : {}), ...(width && height ? { width, height } : {}), ...(durationMs ? { durationMs } : {}), name: message.author ?? WHATSAPP_SOMEONE, when: message.at };
}

/** Every photo and video of the tab, in the timeline's order: the viewer swipes across all of them. */
export function whatsappTabGallery<E extends LogEntry>(timeline: readonly WhatsappTimelineItem<E>[], lookup: ReadonlyMap<number, WhatsappMediaSource>): WhatsappTabPicture[] {
  return timeline.flatMap((item) => {
    if (item.side === 'mine') return whatsappEntryMedia(item.entry, lookup).pictures;
    const picture = whatsappGroupPicture(item.message);
    return picture ? [picture] : [];
  });
}

/** A picture as the chat's viewer opens it. */
export function whatsappViewableOf(picture: WhatsappTabPicture): ViewableFile {
  return { url: picture.url, name: picture.name, mime: picture.mime, ...(picture.thumbUrl ? { thumbUrl: picture.thumbUrl } : {}), when: picture.when };
}
