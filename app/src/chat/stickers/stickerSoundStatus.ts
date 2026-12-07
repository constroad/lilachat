/** What the controller needs of expo-audio's status (a subset of `AudioStatus`). */
export type SoundStatus = { didJustFinish: boolean; playing: boolean; playbackState: string; error?: string | null };

export type SoundOutcome = { kind: 'finished' } | { kind: 'failed'; reason: string } | { kind: 'interrupted' };

/**
 * Reads the status updates of ONE player and says when the sound stopped
 * sounding (José 07/12: the speaker said «playing» and nothing came out).
 * Listening only to `didJustFinish` left two silent ways out: a file that
 * cannot be played, and expo-audio pausing every player on a lost audio focus.
 * The ends of a play and buffering are not interruptions: only a player that
 * was playing and is now `ready` and still.
 */
export function createSoundStatusReader() {
  let sounding = false;
  return {
    read(status: SoundStatus): SoundOutcome | null {
      if (status.error) return { kind: 'failed', reason: status.error };
      if (status.didJustFinish) {
        sounding = false;
        return { kind: 'finished' };
      }
      if (status.playing) {
        sounding = true;
        return null;
      }
      if (!sounding || status.playbackState !== 'ready') return null;
      sounding = false;
      return { kind: 'interrupted' };
    },
  };
}
