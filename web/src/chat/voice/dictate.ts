import { useEffect, useRef, useSyncExternalStore } from 'react';
import { DICTATION_WAIT_MS, dictatedOf, DictationDesk, dictationHooks, LilaChats, lilaChatHooks, lilaChatPath, RecordingKinds, TRANSCRIBE_PATH, VOICE_KINDS_PATH, type Dictated } from '@lilachat/shared';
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

export const { useDictation, useRecordingKinds, useTalks } = dictationHooks({ useEffect, useRef, useSyncExternalStore }, dictations, recordingKinds, askKinds);

/** Each person's own chat with the Agentes Lila of the space (José 17/12). */
export const lilaChats = new LilaChats();
const askLilaChat = async (jwt: string, spaceId: string): Promise<unknown> => {
  const reply = await api<unknown>(lilaChatPath(spaceId).replace(/^\/api/, ''), { jwt });
  if (reply.ok) return reply.data;
  if (reply.status === 404) return null;
  throw new Error('lila chat not reached');
};
export const { useLilaChat } = lilaChatHooks({ useEffect, useSyncExternalStore }, lilaChats, askLilaChat);
