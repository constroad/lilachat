import { HOUR_STAMP, type FormPhotoStamp, type GalleryStamp } from './appActions.js';
import type { GeoPoint } from './appForms.js';
import { shotLabelsField, shotPanelField } from './arArea.js';
import { zoneLayerFields, type ZonePhotoLayer } from './zonePhotoLayer.js';

/**
 * What a form's photo asks the server to burn into it (José 06/11: the tank and the materials carry
 * their date and hour). A camera shot takes the server's clock and the place read right now; a photo
 * of the gallery keeps only the date it was taken, never the moment it is uploaded, and no place
 * (José 07/11). PURE: the app, the web and the server.
 */
export type ExifData = Record<string, unknown>;

const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/;
/** A camera writes its local time with no zone; these phones are in Peru. */
const PERU_OFFSET = '-05:00';
/** Older than this is a broken clock, not a photo of the job. */
const OLDEST_PHOTO = Date.UTC(2000, 0, 1);
/** A phone's clock can run a little ahead of the server's. */
const CLOCK_SLACK_MS = 5 * 60_000;

/** What the upload says for the report camera's stamp. */
export const TIMEMARK_STAMP = 'timemark';
/** The largest form photo the server takes. */
export const FORM_PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/**
 * José 12/11: a photo is encoded once. A stamped one goes up whole and the server shrinks it while it
 * burns the stamp; shrinking it on the phone first was a second JPEG encode. The phone still shrinks
 * an unstamped photo, and anything the server would refuse or whose size it cannot read.
 */
export function phoneShrinksPhoto(stamp: FormPhotoStamp | undefined, sizeBytes: number | null, maxBytes: number): boolean {
  if (!stamp) return true;
  return sizeBytes === null || sizeBytes > maxBytes;
}

export function exifTakenAtOf(exif: ExifData | null | undefined): string | null {
  const raw = exif?.DateTimeOriginal ?? exif?.DateTimeDigitized ?? exif?.DateTime;
  const parts = typeof raw === 'string' ? EXIF_DATE.exec(raw) : null;
  if (!parts) return null;
  const [, year, month, day, hour, minute, second] = parts;
  const time = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}${PERU_OFFSET}`);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/** Only the date (José 07/11): the place of a photo comes only from the camera, read right now. */
export function galleryStampOf(exif: ExifData | null | undefined, fallback: Date): GalleryStamp {
  return { takenAt: exifTakenAtOf(exif) ?? fallback.toISOString() };
}

const pointFields = (point: GeoPoint) => ({ lat: String(point.lat), lng: String(point.lng), precision: String(point.precision) });

const labelsFieldOf = (labels: Parameters<typeof shotLabelsField>[0] | undefined): Record<string, string> => {
  const field = labels ? shotLabelsField(labels) : undefined;
  return field ? { labels: field } : {};
};

const panelFieldOf = (panel: readonly string[] | undefined): Record<string, string> => {
  const field = panel ? shotPanelField(panel) : undefined;
  return field ? { panel: field } : {};
};

const placeFieldOf = (place: string | undefined): Record<string, string> => (place ? { place } : {});

const zoneFieldOf = (zone: ZonePhotoLayer | undefined): Record<string, string> => (zone ? { zone: JSON.stringify(zoneLayerFields(zone)) } : {});

/** The fields of the upload that ask for the stamp. */
export function stampFieldsOf(stamp: FormPhotoStamp | undefined): Record<string, string> {
  if (!stamp) return {};
  if (stamp === HOUR_STAMP) return { stamp: HOUR_STAMP };
  if ('timemark' in stamp) return { stamp: TIMEMARK_STAMP, logo: stamp.logo ? '1' : '0', ...(stamp.point ? pointFields(stamp.point) : {}), ...(stamp.takenAt ? { takenAt: stamp.takenAt } : {}), ...labelsFieldOf(stamp.labels), ...panelFieldOf(stamp.panel), ...zoneFieldOf(stamp.zone), ...placeFieldOf(stamp.place ?? stamp.point?.place) };
  if ('takenAt' in stamp) return { stamp: 'taken', takenAt: stamp.takenAt };
  return { stamp: '1', ...pointFields(stamp) };
}

/** The date a photo says it has, when it can be true. */
export function takenAtFrom(value: unknown, now: Date): Date | null {
  const time = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(time) || time < OLDEST_PHOTO || time > now.getTime() + CLOCK_SLACK_MS) return null;
  return new Date(time);
}

/** What a browser file carries: its own date, no place. A file marked plain goes unstamped; a camera-only field burns the hour. */
export function fileStampOf(field: { gallery?: boolean; plainGallery?: true }, lastModified: number): FormPhotoStamp | undefined {
  if (field.plainGallery) return undefined;
  return field.gallery ? { takenAt: new Date(lastModified).toISOString() } : HOUR_STAMP;
}
