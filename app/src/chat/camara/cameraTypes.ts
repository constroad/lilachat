import type { BurstReceipt, Timemark, TimemarkStampAsked } from '@lilachat/shared';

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
export const isVideo = (taken: Pick<TakenMedia, 'mime'>): boolean => taken.mime.startsWith('video/');
