import type { FormSection, RepeatItem } from './fieldDocument.js';
import type { ViewableFile } from './fileViewer.js';
import { sectionPhotos } from './reportSaves.js';
import { EXTRA_PHOTO_KIND, placementOf, unitStateOf, unitTitleOf } from './reportUnits.js';
import { UNIT_VIDEO_MIME, unitVideosOf, type UnitVideo } from './unitVideos.js';

/**
 * «Terminar unidad» of a control de pista (José 19/11, spec INFORMES-DESDE-LILACHAT §24): the
 * unit's photos go to the client's group only through this button, after the person reviews
 * them. Portal's tool `enviar_fotos_de_unidad` takes the photo urls as the document gives them.
 * PURE: the APK and the web draw from here.
 */
/** `video`: one of the unit's optional videos (José 30/11): it goes in the same send, unchecked until the person checks it. */
export type AlbumPhoto = { url: string; thumbUrl: string; label: string; hour: string; video?: true };
/** What the selection holds, said apart: «2 fotos y 1 video». */
export type AlbumCount = { photos: number; videos: number };
export type AlbumCta = { label: string; sentNote?: string };
/** What the review sends: the album in its order, without what the person unchecked or what did not open. */
export type AlbumMarks = { unchecked: ReadonlySet<string>; broken: ReadonlySet<string> };

export const ALBUM_TOOL = 'enviar_fotos_de_unidad';
/** The capture order of a unit's fixed photos; any other kind goes after them, then the extras. */
const CAPTURE_ORDER = ['ingreso', 'temperatura', 'escantillon', 'vacia'];
const EXTRA_LABEL = 'Adicional';
const PHOTO_PREFIX = /^foto de\s+/i;
const TITLE_SEPARATOR = ' · ';
const TIME_ZONE = 'America/Lima';
const PHOTO_MIME = 'image/jpeg';

export const ALBUM_CTA = { finish: 'Terminar unidad', send: 'Enviar fotos al grupo', resend: 'Reenviar fotos' } as const;
export const ALBUM_CLOSES_UNIT = 'La unidad se dará por terminada.';
export const ALBUM_BROKEN_PHOTO = 'No se pudo abrir';
export const ALBUM_CANCEL = 'Cancelar';
export const ALBUM_SENDING = 'Enviando…';
export const ALBUM_SENT = 'Fotos enviadas al grupo.';
export const ALBUM_SEND_FAILED = 'No se pudieron enviar las fotos. Revisa tu señal y vuelve a intentarlo.';

/** «Foto de ingreso» → «Ingreso»; «Unidad vacía · cierra la unidad» → «Unidad vacía». */
function labelOf(section: FormSection): string {
  const bare = section.title.replace(PHOTO_PREFIX, '').split(TITLE_SEPARATOR)[0]!.trim();
  return bare ? bare.charAt(0).toUpperCase() + bare.slice(1) : section.title;
}

/** The caption Portal writes by itself («… · llegada n.º 2 a descarga · F2K-908»): the unit already says it. */
const AUTO_CAPTION = /llegada n\.º/i;
const extraLabelOf = (caption: string): string => (!caption || AUTO_CAPTION.test(caption) ? EXTRA_LABEL : caption);

const rankOf = (section: FormSection): number => {
  if (section.photoKind === EXTRA_PHOTO_KIND) return CAPTURE_ORDER.length + 1;
  const at = CAPTURE_ORDER.indexOf(section.photoKind ?? '');
  return at < 0 ? CAPTURE_ORDER.length : at;
};

/** An optional shot and the moment it was taken, to place videos among the extra photos. */
type Timed = { photo: AlbumPhoto; at: string };
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
/** «2026-11-30T08:20»: Portal's date and hour of a shot, comparable as text. */
const momentOf = (date: string, hour: string): string => `${date}T${hour}`;

/** The day of each photo by its url, as Portal lists it (`fecha`). */
function datesOf(section: FormSection): Map<string, string> {
  const raw = section.values.fotos;
  const entries = (Array.isArray(raw) ? raw : []).map((one) => (one && typeof one === 'object' ? (one as Record<string, unknown>) : {}));
  return new Map(entries.map((one) => [textOf(one.url), textOf(one.fecha)]));
}

/** «Video adicional · Rodillo» → «Rodillo»; Portal's bare prefix says nothing the badge does not. */
const VIDEO_PREFIX = /^video adicional(\s*·\s*)?/i;
const VIDEO_LABEL = 'Video';
const videoLabelOf = (caption: string): string => caption.replace(VIDEO_PREFIX, '').trim() || VIDEO_LABEL;
const videoPhotoOf = (video: UnitVideo): Timed => ({ photo: { url: video.url, thumbUrl: video.thumbUrl, label: videoLabelOf(video.caption), hour: video.hour, video: true }, at: momentOf(video.date, video.hour) });

/** The extras and the videos in capture order; a shot without its moment keeps its place (a stable sort). */
const byMoment = (first: Timed, second: Timed): number => (first.at < second.at ? -1 : first.at > second.at ? 1 : 0);

/** The unit's photos Portal already has, in capture order; one still on the phone has no url Portal knows. Videos go among the extras. */
export function unitAlbumOf(item: RepeatItem): AlbumPhoto[] {
  const sections = item.sections.filter((one) => one.photoKind).sort((first, second) => rankOf(first) - rankOf(second));
  const seen = new Set<string>();
  const fixed: AlbumPhoto[] = [];
  const optional: Timed[] = [];
  for (const section of sections) {
    const extra = section.photoKind === EXTRA_PHOTO_KIND;
    const dates = extra ? datesOf(section) : null;
    for (const photo of sectionPhotos(section)) {
      if (photo.pending || seen.has(photo.url)) continue;
      seen.add(photo.url);
      const shot = { url: photo.url, thumbUrl: photo.thumbUrl, label: extra ? extraLabelOf(photo.caption) : labelOf(section), hour: photo.hour };
      if (dates) optional.push({ photo: shot, at: momentOf(dates.get(photo.url) ?? '', photo.hour) });
      else fixed.push(shot);
    }
  }
  const videos = (unitVideosOf(item)?.videos ?? []).filter((one) => !seen.has(one.url)).map(videoPhotoOf);
  return [...fixed, ...[...optional, ...videos].sort(byMoment).map((one) => one.photo)];
}

let sentFormat: Intl.DateTimeFormat | null = null;

/** «Enviadas al grupo el 19/11 a las 10:42 · 3 fotos», in Lima; the count only when Portal gave it. */
export function albumSentNote(iso: string, count?: number): string {
  const parts = (sentFormat ??= new Intl.DateTimeFormat('es-PE', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((one) => one.type === type)?.value ?? '';
  const when = `Enviadas al grupo el ${part('day')}/${part('month')} a las ${part('hour')}:${part('minute')}`;
  return count ? `${when}${TITLE_SEPARATOR}${photosWord(count)}` : when;
}

/** The button of a unit, for every member (José 19/11: «que sea para todos»); only a unit with a photo has something to send. */
export function unitAlbumCta(item: RepeatItem): AlbumCta | null {
  if (unitAlbumOf(item).length === 0) return null;
  if (item.albumSentAt) return { label: ALBUM_CTA.resend, sentNote: albumSentNote(item.albumSentAt, item.albumPhotoCount) };
  return { label: unitStateOf(item) === 'finished' ? ALBUM_CTA.send : ALBUM_CTA.finish };
}

/** An open unit is closed by the send: the review says so. */
export const albumClosesUnit = (item: RepeatItem): boolean => unitStateOf(item) !== 'finished';

/** «Revisa las fotos de la Unidad 3», or of its plate when Portal gave no number. */
export function albumReviewTitle(item: Pick<RepeatItem, 'title'>): string {
  const { kicker, plate } = unitTitleOf(item);
  return kicker ? `Revisa las fotos de la ${kicker}` : `Revisa las fotos de ${plate}`;
}

const photosWord = (count: number): string => (count === 1 ? '1 foto' : `${count} fotos`);
const videosWord = (count: number): string => (count === 1 ? '1 video' : `${count} videos`);
/** A bare number is photos only (the album before the videos, José 30/11). */
const countOf = (count: number | AlbumCount): AlbumCount => (typeof count === 'number' ? { photos: count, videos: 0 } : count);
const totalOf = ({ photos, videos }: AlbumCount): number => photos + videos;

/** «2 fotos y 1 video», «1 video», «3 fotos»; nothing at all is «0 fotos». */
function mediaWords({ photos, videos }: AlbumCount): string {
  if (!videos) return photosWord(photos);
  return photos ? `${photosWord(photos)} y ${videosWord(videos)}` : videosWord(videos);
}

/** How many photos and videos of the album are in the selection. */
export function albumCountOf(album: readonly AlbumPhoto[], selected: readonly string[]): AlbumCount {
  const chosen = album.filter((one) => selected.includes(one.url));
  const videos = chosen.filter((one) => one.video).length;
  return { photos: chosen.length - videos, videos };
}

/** The counter over the button: «Se enviarán 2 fotos y 1 video». */
export function albumCountLine(count: number | AlbumCount): string {
  const counted = countOf(count);
  return `${totalOf(counted) === 1 ? 'Se enviará' : 'Se enviarán'} ${mediaWords(counted)}`;
}

/** The button: off at zero, so its words never promise nothing. */
export function albumSendLabel(count: number | AlbumCount): string {
  const counted = countOf(count);
  return totalOf(counted) ? `Enviar ${mediaWords(counted)} al grupo` : ALBUM_CTA.send;
}

/** The urls to send, in the album's order. */
export const albumSelection = (album: readonly AlbumPhoto[], marks: AlbumMarks): string[] => album.filter((one) => !marks.unchecked.has(one.url) && !marks.broken.has(one.url)).map((one) => one.url);

/** A tap on a thumbnail: checks or unchecks it. One that did not open stays out. */
export function toggleAlbumPhoto(marks: AlbumMarks, url: string): AlbumMarks {
  if (marks.broken.has(url)) return marks;
  const unchecked = new Set(marks.unchecked);
  if (unchecked.has(url)) unchecked.delete(url);
  else unchecked.add(url);
  return { ...marks, unchecked };
}

/** A thumbnail that failed to load: shown broken and never sent. */
export const markAlbumPhotoBroken = (marks: AlbumMarks, url: string): AlbumMarks => (marks.broken.has(url) ? marks : { ...marks, broken: new Set([...marks.broken, url]) });

/** When the review opens: every photo checked, every video unchecked (José 30/11: the engineer picks them). */
export const freshAlbumMarks = (album: readonly AlbumPhoto[] = []): AlbumMarks => ({ unchecked: new Set(album.filter((one) => one.video).map((one) => one.url)), broken: new Set() });

/** The magnifier of a thumbnail: the viewer opens on it, and a swipe goes through the rest of the album. */
export function albumViewOf(album: readonly AlbumPhoto[], url: string): { file: ViewableFile; siblings: ViewableFile[] } | null {
  const siblings = album.map((one) => ({ url: one.url, name: [one.label, one.hour].filter(Boolean).join(TITLE_SEPARATOR), mime: one.video ? UNIT_VIDEO_MIME : PHOTO_MIME, thumbUrl: one.thumbUrl }));
  const file = siblings.find((one) => one.url === url);
  return file ? { file, siblings } : null;
}

/**
 * The text that heads the photos in the client's group (José 28/11: «un mensaje consolidado» the person
 * can edit). Portal's `mensaje` takes up to 200 characters; empty, Portal writes its own header.
 */
export const ALBUM_MESSAGE_MAX = 200;
/** The counter shows from here: far from the limit it is noise. */
export const ALBUM_MESSAGE_COUNTER_FROM = 160;
export const ALBUM_MESSAGE_LABEL = 'Mensaje para el grupo';

/** What the field keeps: never past Portal's limit. */
export const capAlbumMessage = (text: string): string => text.slice(0, ALBUM_MESSAGE_MAX);

/** «Unidad 1 · BBE 942 · Colocación N° 1 · 2 fotos y 1 video»: the unit, its plate, its placement once closed, and the count. */
export function albumMessageOf(item: Pick<RepeatItem, 'title' | 'summary'>, count: number | AlbumCount): string {
  const { kicker, plate } = unitTitleOf(item);
  const placement = placementOf(item)?.split(TITLE_SEPARATOR)[0];
  return capAlbumMessage([kicker, plate, placement, mediaWords(countOf(count))].filter(Boolean).join(TITLE_SEPARATOR));
}

/** The field shows the prefill until the person writes; then their text stays, whatever the selection. */
export const albumMessageShown = (edited: string | null, item: Pick<RepeatItem, 'title' | 'summary'>, count: number | AlbumCount): string => edited ?? albumMessageOf(item, count);

/** «182/200» near the limit; nothing before. */
export const albumMessageCounter = (text: string): string | null => (text.length >= ALBUM_MESSAGE_COUNTER_FROM ? `${text.length}/${ALBUM_MESSAGE_MAX}` : null);
