import { useEffect, useRef, useSyncExternalStore } from 'react';
import { DICTATION_WAIT_MS, dictatedOf, DictationDesk, RecordingKinds, TRANSCRIBE_PATH, VOICE_KINDS_PATH, type Dictated, type RecordingKind } from '@lilachat/shared';
import { api } from '../../api';
import type { NotaDeVozGrabada } from '../useGrabadoraDeVoz';

export type DictatedNote = NotaDeVozGrabada & { bytes: number };
export const dictations = new DictationDesk<DictatedNote>();
export const recordingKinds = new RecordingKinds();

const askKinds = async (jwt: string): Promise<unknown> => {
  const reply = await api<unknown>(VOICE_KINDS_PATH.replace(/^\/api/, ''), { jwt });
  return reply.ok ? reply.data : null;
};

export async function writeNote(jwt: string, chatId: string, note: DictatedNote): Promise<Dictated> {
  const body = new FormData();
  body.append('chatId', chatId);
  body.append('ms', String(Math.round(note.ms)));
  body.append('file', note.file, note.file.name);
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), DICTATION_WAIT_MS);
  try {
    const response = await fetch(TRANSCRIBE_PATH, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body, signal: limit.signal });
    return dictatedOf(response.status, await response.json().catch(() => null));
  } catch {
    return limit.signal.aborted ? dictatedOf(504, null) : dictatedOf(0, null);
  } finally {
    clearTimeout(timer);
  }
}

/** This chat's note on its way to words. */
export function useDictation(chatId: string, onWords: (text: string) => void) {
  const give = useRef(onWords);
  give.current = onWords;
  useEffect(() => dictations.deliver(chatId, (words) => give.current(words)), [chatId]);
  return useSyncExternalStore(dictations.subscribe, () => dictations.pending(chatId));
}

/** What a recording may become for this person; asked at most every ten minutes. */
export function useRecordingKinds(jwt: string | undefined): readonly RecordingKind[] {
  const kinds = useSyncExternalStore(recordingKinds.subscribe, recordingKinds.now);
  useEffect(() => {
    if (jwt) void recordingKinds.refresh(() => askKinds(jwt));
  }, [jwt]);
  return jwt ? kinds : [];
}
