import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { BOT_MARKS_EVENT, REPORT_COPY_EVENT, reportCopiesOf, type Reaccion } from '@lilachat/shared';
import { marcarBorradoGuardado, marcarReaccionesGuardadas, saveEditedMessage } from './mensajesGuardados';
import { onLocalDriveCopy } from './driveSave/driveSaveStore';
import { onLocalReportCopies } from './reportPhotoSave/reportPhotoStore';
import { editedMessageOf, type BotMarksChange, type DriveCopyChange, type LinkChange, type MessageEdit, type ReportCopiesChange } from './editedMessage';
import { getSocket } from './socketClient';
import type { ChatMessage } from './useChat';

type Fijar = Dispatch<SetStateAction<ChatMessage[]>>;
export type RespuestaDeReaccion = { ok: boolean; motivo?: string };

/** Las reacciones de un `seq`, en la lista y en el disco. */
function ponerReacciones(setMessages: Fijar, chatId: string, seq: number, reacciones: Reaccion[]) {
  setMessages((actuales) => actuales.map((m) => (m.seq === seq ? { ...m, reacciones } : m)));
  void marcarReaccionesGuardadas(chatId, seq, reacciones);
}

/**
 * What happens to a message ALREADY sent (it left `useChat`, which grew past 600 lines): deleted for everyone,
 * edited and reactions (20/10). All of it arrives through the server's echo; what the person does without
 * signal is painted by the queue (`applyQueuedActions`, José 18/12). The list in `msg.reacciones` always wins:
 * it is the server's truth.
 */
export function useCambiosDeMensajes(params: { chatId: string; token: string; setMessages: Fijar }) {
  const { chatId, token, setMessages } = params;

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    let vivo = true;
    // La lápida: no se saca de la lista (el `seq` sostiene el orden y la sincronización).
    const onDeleted = (frame: { chatId: string; seq: number }) => {
      if (!vivo || frame.chatId !== chatId) return;
      setMessages((actuales) =>
        actuales.map((m) => (m.seq === frame.seq ? { ...m, deletedAt: new Date().toISOString(), body: undefined, media: undefined, envelope: undefined, reacciones: undefined } : m))
      );
      void marcarBorradoGuardado(chatId, frame.seq);
    };
    // A bot closing its card (PATCH) comes the same way: the new card, and no «editado».
    const onEdited = (frame: MessageEdit & { chatId: string; seq: number }) => {
      if (!vivo || frame.chatId !== chatId) return;
      setMessages((actuales) => actuales.map((m) => (m.seq === frame.seq ? editedMessageOf(m, frame) : m)));
      void saveEditedMessage(chatId, frame.seq, frame);
    };
    // A notes chat's link card, read or moved (José 18/11): the bubble shows it at once.
    const onLink = (frame: LinkChange & { chatId: string; seq: number }) => {
      if (!vivo || frame.chatId !== chatId || !frame.link) return;
      setMessages((current) => current.map((m) => (m.seq === frame.seq ? editedMessageOf(m, { link: frame.link }) : m)));
      void saveEditedMessage(chatId, frame.seq, { link: frame.link });
    };
    // Where a photo went in a service's Drive (José 22/12): every member's bubble says it.
    const onDriveCopy = (frame: DriveCopyChange & { chatId: string; seq: number }) => {
      if (!vivo || frame.chatId !== chatId) return;
      setMessages((current) => current.map((m) => (m.seq === frame.seq ? editedMessageOf(m, { driveCopy: frame.driveCopy }) : m)));
      void saveEditedMessage(chatId, frame.seq, { driveCopy: frame.driveCopy });
    };
    // The draft reports a photo went to (José 23/12): every member's bubble says it.
    const onReportCopy = (frame: ReportCopiesChange & { chatId: string; seq: number }) => {
      if (!vivo || frame.chatId !== chatId) return;
      const change = { reportCopies: reportCopiesOf(frame.reportCopies) };
      setMessages((current) => current.map((m) => (m.seq === frame.seq ? editedMessageOf(m, change) : m)));
      void saveEditedMessage(chatId, frame.seq, change);
    };
    // A bot's status marks (José 25/12): «Registrado en Portal» under the voucher, for every member.
    const onBotMarks = (frame: BotMarksChange & { chatId: string; seq: number }) => {
      if (!vivo || frame.chatId !== chatId || typeof frame.seq !== 'number') return;
      const change = { botMarks: frame.botMarks && typeof frame.botMarks === 'object' ? frame.botMarks : null };
      setMessages((current) => current.map((m) => (m.seq === frame.seq ? editedMessageOf(m, change) : m)));
      void saveEditedMessage(chatId, frame.seq, change);
    };
    const onReacciones = (frame: { chatId: string; seq: number; reacciones: Reaccion[] }) => {
      if (vivo && frame.chatId === chatId && Array.isArray(frame.reacciones)) ponerReacciones(setMessages, chatId, frame.seq, frame.reacciones);
    };
    socket.on('msg.deleted', onDeleted);
    socket.on('msg.edited', onEdited);
    socket.on('msg.reacciones', onReacciones);
    socket.on('msg.link', onLink);
    socket.on('msg.driveCopy', onDriveCopy);
    socket.on(REPORT_COPY_EVENT, onReportCopy);
    socket.on(BOT_MARKS_EVENT, onBotMarks);
    return () => {
      vivo = false;
      socket.off('msg.deleted', onDeleted);
      socket.off('msg.edited', onEdited);
      socket.off('msg.reacciones', onReacciones);
      socket.off('msg.link', onLink);
      socket.off('msg.driveCopy', onDriveCopy);
      socket.off(REPORT_COPY_EVENT, onReportCopy);
      socket.off(BOT_MARKS_EVENT, onBotMarks);
    };
  }, [chatId, token, setMessages]);

  // What the phone itself wrote of a Drive copy (queued without signal, or put back after a refusal).
  useEffect(() => {
    const stop = onLocalDriveCopy((copyChatId, seq, driveCopy) => {
      if (copyChatId === chatId) setMessages((current) => current.map((m) => (m.seq === seq ? editedMessageOf(m, { driveCopy }) : m)));
    });
    return stop;
  }, [chatId, setMessages]);

  // What the phone itself wrote of the reports a photo is in (queued, undone, or put back after a refusal).
  useEffect(() => {
    const stop = onLocalReportCopies((copyChatId, seq, reportCopies) => {
      if (copyChatId === chatId) setMessages((current) => current.map((m) => (m.seq === seq ? editedMessageOf(m, { reportCopies }) : m)));
    });
    return stop;
  }, [chatId, setMessages]);
}
