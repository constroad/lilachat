/**
 * An upload the network left hanging (José 17/12: on site it stood still up to 5 minutes). After a cut the phone often
 * never hears that the connection died, and the request waits for its ceiling with the whole queue behind it. Here
 * each upload says when its bytes move: one that stands still is cut, and when the signal returns nobody waits for a
 * dead one. Whoever sent it tries again with its same key, so nothing goes twice. PURE.
 */
/** A piece resumes where it was, so it is cut soon; a whole file starts again, so it gets longer. */
export const PIECE_PATIENCE = { stallMs: 30_000, quietMs: 5_000 } as const;
export const WHOLE_PATIENCE = { stallMs: 60_000, quietMs: 20_000 } as const;
/** `stallMs`: without a byte moving while some are left. `quietMs`: the same, once the signal is back, sent or not. */
export type UploadPatience = { stallMs: number; quietMs: number };
export type WatchedUpload = { /** Bytes moved; `allSent`: what is left is the server's answer, which may take long. */ moved: (allSent: boolean) => void; done: () => void };

type Live = { movedAt: number; quietMs: number; cut: () => void };
const live = new Set<Live>();

export function watchUpload(patience: UploadPatience, abort: () => void, waitsOnlyAnswer = false): WatchedUpload {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const one: Live = { movedAt: Date.now(), quietMs: patience.quietMs, cut: () => {
    done();
    abort();
  } };
  const done = () => {
    clearTimeout(timer);
    live.delete(one);
  };
  const arm = (allSent: boolean) => {
    clearTimeout(timer);
    if (!allSent) timer = setTimeout(one.cut, patience.stallMs);
  };
  live.add(one);
  arm(waitsOnlyAnswer);
  return {
    moved(allSent) {
      if (!live.has(one)) return;
      one.movedAt = Date.now();
      arm(allSent);
    },
    done,
  };
}

/** The signal is back: what does not move shortly is dead, and is cut now instead of at its ceiling. */
export function rescueUploads(): void {
  for (const one of live) {
    const { movedAt } = one;
    const left = Math.max(0, one.quietMs - (Date.now() - movedAt));
    setTimeout(() => {
      if (live.has(one) && one.movedAt === movedAt) one.cut();
    }, left);
  }
}
