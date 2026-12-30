/**
 * The service worker's Drive caches (`public/sw.js`): PDF page 1 and lila's pictures. Their names live here too, so
 * logout deletes them with the person's base (José 30/12: what was seen offline is the person's, not the browser's).
 */
export const DRIVE_CACHES = ['obrix-drive-previews', 'obrix-drive-pictures'] as const;

/** Never throws: a browser without Cache Storage, or one that refuses, still signs out. */
export async function forgetDriveCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  await Promise.all(DRIVE_CACHES.map((name) => caches.delete(name).catch((error: unknown) => console.warn('[drive] a cache was not deleted:', name, error instanceof Error ? error.message : error))));
}
