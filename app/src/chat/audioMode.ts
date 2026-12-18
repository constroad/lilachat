import type { AudioMode } from 'expo-audio';

/**
 * expo-audio pauses every player and recorder when the activity goes to the
 * background, and locking the screen counts (José, 20/10: «un audio se corta
 * cuando la pantalla se bloquea»). These modes ask it not to, as WhatsApp does.
 * The mode is global, so both paths set the background flags.
 */
export const playbackAudioMode = (): Partial<AudioMode> => ({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });

export const recordingAudioMode = (recording: boolean, background = true): Partial<AudioMode> => ({
  allowsRecording: recording,
  playsInSilentMode: true,
  shouldPlayInBackground: true,
  allowsBackgroundRecording: recording && background,
});

/**
 * Recording in the background needs the notifications permission on Android 13+ (its notice shows while it records):
 * someone who denied it still records, in the foreground (17/12: the microphone did nothing at all).
 */
export const needsForegroundRecording = (error: unknown): boolean => error instanceof Error && error.message.includes('POST_NOTIFICATIONS');
