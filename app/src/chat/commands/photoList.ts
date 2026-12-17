import type { BurstReceipt } from '@lilachat/shared';

export type ListedPhoto = { key: string; uri: string; fileId: string | null };
export type PhotoReply = { ok: true; fileId: string } | { ok: false; message: string };
const UPLOAD_FAILED = 'No se pudo subir la foto.';

/** What the form carries: the ones already up, in the order taken. */
export function photoIdsOf(photos: readonly ListedPhoto[]): string[] | undefined {
  const ids = photos.flatMap((photo) => (photo.fileId === null ? [] : [photo.fileId]));
  return ids.length ? ids : undefined;
}

/** The photos of a field, outside React: several taken in a row land in any order and none steps on another. PURE. */
export class PhotoList {
  private taken = 0;
  constructor(public photos: readonly ListedPhoto[], private readonly changed: (photos: readonly ListedPhoto[]) => void) {}

  private set(photos: readonly ListedPhoto[]): void {
    this.photos = photos;
    this.changed(photos);
  }
  remove = (key: string): void => this.set(this.photos.filter((photo) => photo.key !== key));

  /** Drawn at once; it leaves the field if it could not go up. */
  add(uri: string, upload: () => Promise<PhotoReply>, refused: (message: string) => void): Required<BurstReceipt> {
    const key = `foto-${(this.taken += 1)}`;
    this.set([...this.photos, { key, uri, fileId: null }]);
    const settle = (reply: PhotoReply): boolean => {
      if (reply.ok) this.set(this.photos.map((photo) => (photo.key === key ? { ...photo, fileId: reply.fileId } : photo)));
      else {
        this.remove(key);
        refused(reply.message);
      }
      return reply.ok;
    };
    return { sent: upload().catch((): PhotoReply => ({ ok: false, message: UPLOAD_FAILED })).then(settle), remove: () => this.remove(key) };
  }
}
