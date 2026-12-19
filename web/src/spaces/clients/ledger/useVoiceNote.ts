import { DICTATION_TEXT, dictationRefusal, type Dictated } from '@lilachat/shared';
import { useGrabadoraDeVoz } from '../../../chat/useGrabadoraDeVoz';
import { writeNote } from '../../../chat/voice/dictate';

/**
 * A voice note for Obrix, as in WhatsApp (José 18/12): a tap records, the send button stops it and it becomes words, the X
 * discards it. The microphone is open only while recording.
 */
export function useVoiceNote(jwt: string, chatId: string) {
  const { estado, empezar, terminar, limpiarError } = useGrabadoraDeVoz();

  /** Stops and writes what was said; a note too short or too long says why. */
  const finish = async (): Promise<Dictated> => {
    const note = await terminar(false);
    if (!note) return { ok: false, message: DICTATION_TEXT.noWords };
    const sized = { ...note, bytes: note.file.size };
    const refusal = dictationRefusal(sized);
    return refusal ? { ok: false, message: refusal } : writeNote(jwt, chatId, sized);
  };

  return {
    recording: estado.fase === 'grabando',
    ms: estado.fase === 'grabando' ? estado.ms : 0,
    failed: estado.fase === 'error' ? estado.motivo : null,
    start: () => void empezar(),
    discard: () => void terminar(true),
    finish,
    clearError: limpiarError,
  };
}

export type VoiceNote = ReturnType<typeof useVoiceNote>;
