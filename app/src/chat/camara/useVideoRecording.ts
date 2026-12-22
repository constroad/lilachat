import { useEffect, useRef, useState, type RefObject } from 'react';
import { Camera } from 'expo-camera';
import { reportarError } from '../../ui/reportarError';
import { MAX_VIDEO_SECONDS } from '@lilachat/shared';
import type { LensHandle } from './Lens';
import { stopWaitMs, videoFailureOf } from './videoTake';

const TICK_MS = 1000;
/** How long the reason of a failed recording stays over the shutter. */
const PROBLEM_MS = 5000;
export type RecordedVideo = { uri: string; startedAt: string };

/**
 * The camera's recording (José 12/11, design cam-05): starts, counts the time and stops by itself
 * at its ceiling (three minutes in the chat, less where a ticket says so). With «Sonido» on it asks for the microphone first; refused, it records mute.
 * A stop right after the start waits for the shortest video (`videoTake.ts`), and a failure is said in words (`problem`).
 */
export function useVideoRecording(lens: RefObject<LensHandle | null>, sound: boolean, maxSeconds = MAX_VIDEO_SECONDS) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [problem, setProblem] = useState<string | null>(null);
  /** Two taps in the same instant start one: the state is not there yet for the second. */
  const began = useRef<number | null>(null);
  const stopping = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [startedAt]);
  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setProblem(null), PROBLEM_MS);
    return () => clearTimeout(timer);
  }, [problem]);
  useEffect(() => () => void (stopping.current && clearTimeout(stopping.current)), []);

  const start = async (): Promise<RecordedVideo | null> => {
    if (!lens.current || began.current !== null) return null;
    const at = Date.now();
    began.current = at;
    setProblem(null);
    if (sound) await Camera.requestMicrophonePermissionsAsync().catch(() => null);
    setStartedAt(at);
    setNow(at);
    try {
      const uri = await lens.current?.record(maxSeconds);
      return uri ? { uri, startedAt: new Date(at).toISOString() } : null;
    } catch (error) {
      const failure = videoFailureOf(error);
      if (failure.report) reportarError('useVideoRecording.start', error);
      setProblem(failure.message);
      return null;
    } finally {
      began.current = null;
      if (stopping.current) clearTimeout(stopping.current);
      stopping.current = null;
      setStartedAt(null);
    }
  };
  const stop = () => {
    if (began.current === null || stopping.current) return;
    const wait = stopWaitMs(began.current, Date.now());
    if (!wait) return lens.current?.stopRecording();
    stopping.current = setTimeout(() => {
      stopping.current = null;
      lens.current?.stopRecording();
    }, wait);
  };
  /** From the first tap, before the state is drawn: a second tap then stops instead of starting again. */
  const busy = () => began.current !== null;
  return { recording: startedAt !== null, elapsedMs: startedAt === null ? 0 : now - startedAt, problem, busy, start, stop };
}
