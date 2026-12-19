import type { BurstReceipt, TemperatureDraft, ThermometerShot, Timemark, TimemarkStampAsked } from '@lilachat/shared';

/** What the camera took, or a recent one picked from its strip. */
export type TakenMedia = {
  uri: string;
  mime: string;
  fileName: string;
  width?: number;
  height?: number;
  takenAt: string;
  /** A video's length, for a ticket's limit. */
  seconds?: number;
  /** What the server burns in; a photo picked from the gallery has none. */
  stamp?: TimemarkStampAsked;
  /** The stamp as the camera showed it, frozen at the shot (José 13/11). */
  seen?: { stamp: Timemark; logoUrl: string | null };
};
/** The camera stays open and gives each shot at once (José 17/12); `max`: how many more fit. */
export type Burst<Shot> = { max?: number; onShot: (shot: Shot) => BurstReceipt };
/** A number the photo shows, read and corrected over it (a thermometer). `save`: why not, or null once saved. */
export type CameraMeasure<Shot> = { saved: number | null; /** Its photo, already kept: it opens over it. */ picture?: string; /** A photo of the gallery, already being read: it opens over it (José 18/12). */ given?: ThermometerShot; read: (shot: Shot) => ThermometerShot; save: (draft: TemperatureDraft, shot: ThermometerShot | null) => Promise<string | null> };
export const isVideo = (taken: Pick<TakenMedia, 'mime'>): boolean => taken.mime.startsWith('video/');
