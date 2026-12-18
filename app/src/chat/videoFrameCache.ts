/** Reads one frame of a local video and answers its JPEG address; null when the phone cannot. */
export type FrameReader = ((uri: string) => Promise<string>) | null;

/** A local file or gallery item that is a video: never given to an image as it is. */
export const isLocalVideo = (uri: string | undefined, mime: string | undefined): boolean =>
  Boolean(uri && /^(file|content):/.test(uri) && mime?.startsWith('video/'));

/** One frame per video, read once even when several ask at once, and kept for the rest of the session. */
export function createFrameCache(read: FrameReader) {
  const done = new Map<string, string | null>();
  const asked = new Map<string, Promise<string | null>>();
  const frameOf = (uri: string): Promise<string | null> => {
    if (done.has(uri)) return Promise.resolve(done.get(uri) ?? null);
    const running = asked.get(uri);
    if (running) return running;
    const next = (read ? read(uri) : Promise.reject(new Error('no frame reader')))
      .then((frame) => frame as string | null)
      .catch(() => null)
      .then((frame) => {
        done.set(uri, frame);
        asked.delete(uri);
        return frame;
      });
    asked.set(uri, next);
    return next;
  };
  return { frameOf, known: (uri: string): string | null | undefined => done.get(uri) };
}
