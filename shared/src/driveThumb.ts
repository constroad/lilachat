import { mimeOf } from './fileViewer.js';

/**
 * The pictures a Drive tile tries (José 30/12, Aucallama and Pachacamac: PDFs as black boxes with a broken-image
 * icon). Portal stores the file itself as `thumbnailUrl` while it has no preview (`registerLilaMedia`:
 * `thumbnailUrl || url`), so a PDF or an MP4 landed in an <img>. Only real pictures are tried, in order; when every
 * one fails the tile shows its file-type placeholder. PURE: app and web.
 */
export type ThumbSource = { url: string; mime?: string; thumbUrl?: string };

/** Extensions that are never a picture, whatever field they came in. */
const NOT_PICTURE = /\.(pdf|mp4|mov|m4v|webm|3gp|mkv|avi|docx?|xlsx?|pptx?|csv|txt|zip|rar|kmz|kml|dwg|dxf)$/i;
/** The placeholder: no picture left to try. */
export const NO_THUMB = -1;

const addressOf = (url: string) => url.split(/[?#]/)[0] ?? '';
/** A web address (our dev server is http); never `javascript:`, `data:` or a bare path. */
const isWebAddress = (url: string) => /^https?:\/\//i.test(url);

/** False for a link whose path ends in a document or video extension; a route without extension may be a picture. */
export const isPictureAddress = (url: string): boolean => !NOT_PICTURE.test(addressOf(url));

/** The real thumbnail first; a photo then tries itself. Empty = the file-type placeholder at once. */
export function thumbCandidates(file: ThumbSource): string[] {
  const isPhoto = mimeOf({ url: file.url, name: '', ...(file.mime ? { mime: file.mime } : {}) }).startsWith('image/');
  const thumb = file.thumbUrl && isWebAddress(file.thumbUrl) && isPictureAddress(file.thumbUrl) && (isPhoto || file.thumbUrl !== file.url) ? file.thumbUrl : null;
  const candidates = [thumb, isPhoto && isWebAddress(file.url) ? file.url : null].filter((one): one is string => Boolean(one));
  return [...new Set(candidates)];
}

/** After the picture at `index` failed: the next one, or `NO_THUMB` when none is left. */
export const nextThumbIndex = (index: number, count: number): number => (index >= 0 && index + 1 < count ? index + 1 : NO_THUMB);
