import { useState, type FormEvent } from 'react';
import { withDictated, type LedgerDesk, type LedgerTurn } from '@lilachat/shared';
import type { VoiceNote } from './useVoiceNote';

/** The voucher waiting to go with the next message; `thumb` draws a picture (a PDF has none). */
export type PendingFile = { file: File; thumb?: string };

const pendingOf = (file: File): PendingFile => (file.type.startsWith('image/') ? { file, thumb: URL.createObjectURL(file) } : { file });
const release = (pending: PendingFile | null) => {
  if (pending?.thumb) URL.revokeObjectURL(pending.thumb);
};

export type LedgerMessageParams = { desk: LedgerDesk<File>; note: VoiceNote; speak: (turn: LedgerTurn) => Promise<void> };

/**
 * What the person is putting together, as in a chat (José 18/12: attach the picture, record or type, send both): the
 * words, typed or recorded, and the voucher wait together and go as one message; Obrix answers once.
 */
export function useLedgerMessage({ desk, note, speak }: LedgerMessageParams) {
  const [text, setText] = useState('');
  const [pending, setPending] = useState<PendingFile | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);

  const pick = (file: File | undefined) => {
    if (!file) return;
    release(pending);
    setPending(pendingOf(file));
    setNotice(null);
  };
  const drop = () => {
    release(pending);
    setPending(null);
  };
  /** One message: the words and the voucher; the bar is cleared before Obrix answers. */
  const deliver = async (words: string) => {
    const photo = pending;
    setText('');
    setPending(null);
    setNotice(null);
    await speak(await desk.send({ text: words, file: photo?.file, thumb: photo?.thumb, ...(photo && !photo.thumb ? { doc: photo.file.name } : {}) }));
  };
  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (writing || (!text.trim() && !pending)) return;
    await deliver(text);
  };
  /** The note stops, becomes words and goes with the voucher; if it could not be written, the voucher stays. */
  const sendNote = async () => {
    setWriting(true);
    const said = await note.finish();
    setWriting(false);
    if (!said.ok) return setNotice(said.message);
    await deliver(withDictated(text, said.text));
  };

  return { text, setText, pending, pick, drop, send, sendNote, writing, notice: notice ?? note.failed };
}

export type LedgerMessage = ReturnType<typeof useLedgerMessage>;
