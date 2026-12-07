type Disposable = { pause: () => void; remove: () => void; release: () => void };

/**
 * Lets go of a short sound's player for good. On Android `release()` frees
 * ExoPlayer but leaves it in expo-audio's list of players (only `remove()`
 * takes it out), and without a `pause()` first the audio focus stays taken.
 * Each step runs even if an earlier one failed.
 */
export function disposeSoundPlayer(player: Disposable, report: (error: unknown) => void): void {
  for (const step of [() => player.pause(), () => player.remove(), () => player.release()]) {
    try {
      step();
    } catch (error) {
      report(error);
    }
  }
}
