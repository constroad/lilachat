import { useEffect, useRef, useSyncExternalStore } from 'react';
import { DICTATION_WAIT_MS, dictatedOf, DictationDesk, RecordingKinds, TRANSCRIBE_PATH, VOICE_KINDS_PATH, type Dictated, type RecordingKind } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { jsonCall } from '../../api/jsonCall';
import { subirPorXhr } from '../subidaXhr';
import type { NotaGrabada } from '../useGrabadorDeVoz';

export const dictations = new DictationDesk<NotaGrabada>();
export const recordingKinds = new RecordingKinds();

const askKinds = async (jwt: string): Promise<unknown> => {
  const reply = await jsonCall<unknown>(`${BASE_URL}${VOICE_KINDS_PATH}`, jwt);
  return reply.ok ? reply.data : null;
};

/** By XHR, as every file of the app (`subidaXhr`). */
export async function writeNote(jwt: string, chatId: string, note: NotaGrabada): Promise<Dictated> {
  const form = new FormData();
  form.append('chatId', chatId);
  form.append('ms', String(Math.round(note.ms)));
  form.append('file', { uri: note.uri, name: 'nota.m4a', type: note.mime } as unknown as Blob);
  const reply = await subirPorXhr({ url: `${BASE_URL}${TRANSCRIBE_PATH}`, token: jwt, form, timeoutMs: DICTATION_WAIT_MS });
  return reply.tipo === 'fallo' ? dictatedOf(0, null) : dictatedOf(reply.status, reply.payload);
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
