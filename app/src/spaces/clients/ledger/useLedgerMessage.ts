import { useState } from 'react';
import { DICTATION_TEXT, type LedgerDesk, type LedgerTurn } from '@lilachat/shared';
import { useGrabadorDeVoz } from '../../../chat/useGrabadorDeVoz';
import { writeNote } from '../../../chat/voice/dictate';
import type { LedgerPhoto } from './useLedgerChat';

type Params = { jwt: string; chatId: string; desk: LedgerDesk<LedgerPhoto>; /** What Obrix answered, to be read aloud. */ onAnswer: (turn: LedgerTurn) => Promise<void>; /** Her voice stops before a note is recorded. */ onRecord: () => void };

/**
 * One message of the «Cuenta» chat, as any chat builds it (José 18/12): what is written, a note recorded, and the photo
 * that waits over the bar; «Enviar» sends them together and Obrix answers once. A note becomes words first; when that
 * fails, nothing is sent and the photo stays.
 */
export function useLedgerMessage({ jwt, chatId, desk, onAnswer, onRecord }: Params) {
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<LedgerPhoto | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const recorder = useGrabadorDeVoz();
  const recordingMs = recorder.estado.fase === 'grabando' ? recorder.estado.ms : null;

  /** The words of the note being recorded; `null` when there are none (and why is on screen). */
  const noteWords = async (): Promise<string | null> => {
    const note = await recorder.terminar();
    if (!note) return (setNotice(DICTATION_TEXT.noWords), null);
    setWriting(true);
    const written = await writeNote(jwt, chatId, note).finally(() => setWriting(false));
    return written.ok ? written.text : (setNotice(written.message), null);
  };

  const send = async () => {
    let words = text.trim();
    if (recordingMs !== null) {
      const said = await noteWords();
      if (said === null) return;
      words = [words, said].filter(Boolean).join(' ');
    }
    if (!words && !photo) return;
    const file = photo ?? undefined;
    setText('');
    setPhoto(null);
    setNotice(null);
    await onAnswer(await desk.send({ text: words, ...(file ? { file, ...(file.mime.startsWith('image/') ? { thumb: file.uri } : { doc: file.name ?? 'PDF' }) } : {}) }));
  };

  const record = async () => {
    setNotice(null);
    onRecord();
    await recorder.empezar();
  };
  const shown = recorder.estado.fase === 'sin-permiso' ? 'Permite el micrófono para grabar un audio.' : recorder.estado.fase === 'error' ? recorder.estado.motivo : notice;
  return {
    text, setText, photo, setPhoto, recordingMs, writing, send, record,
    notice: shown,
    setNotice,
    discard: () => void recorder.terminar({ cancelar: true }),
  };
}
