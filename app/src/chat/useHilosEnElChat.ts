import { useCallback, useEffect, useMemo, useState } from 'react';
import { remoteThreadOf } from './remoteThread';
import { hayRespuestasNuevas, respuestasDelHilo, visibleEnElChat, type ResumenDeHiloEnCliente } from '@lilachat/shared';
import { threadsWithNewReplies } from '@lilachat/shared';
import { hiloCompleto, markThreadSeen } from '../api/client';
import { marcarHiloVisto, seenThreadsOf, suscribirHilosVistos, threadSummariesOf, vistoHasta } from './hilosVistos';
import type { ChatMessage, PendingMessage } from './useChat';
import { filaDeArchivoEnCola } from './filasDelChat';
import { pendingOfThread } from './threadReply';
import type { useArchivosDelChat } from './useArchivosDelChat';
import type { ThreadLane } from './threadLane';

/**
 * Los hilos dentro de la conversación (E3, 20/10): qué se ve en el chat (las
 * respuestas no, salvo «También enviar al chat»), cuál está abierto, si una
 * raíz tiene respuestas que no vi, y las respuestas del abierto —las de la
 * memoria más las que trae el server (historia que el teléfono no guardó)—.
 */
export function useHilosEnElChat(params: {
  chatId: string;
  yo: string;
  jwt: string;
  messages: readonly ChatMessage[];
  pending: readonly PendingMessage[];
  /** The chat's file queue: what was attached in a thread is drawn there while it goes up (José 06/12). */
  queued?: ReturnType<typeof useArchivosDelChat>;
  /** Open this thread (root) on arrival: tapping a reply's notice. `requestedAt` asks again with the chat already open. */
  openThread?: number;
  requestedAt?: number;
}) {
  const { chatId, yo, jwt, messages, pending, queued, openThread, requestedAt } = params;
  const [abierto, setAbierto] = useState<number | null>(null);
  /** Only one lane of a card's thread (José 23/12); `null`: the whole thread, as always. */
  const [carril, setCarril] = useState<ThreadLane | null>(null);
  /** Opened by «Responder» (pending 110): the reply field takes the keyboard. */
  const [typing, setTyping] = useState(false);
  const [remotas, setRemotas] = useState<ChatMessage[]>([]);
  /** The root as the server has it: a thread opened from a notice may be older than the window the chat loaded. */
  const [raizRemota, setRaizRemota] = useState<ChatMessage | null>(null);
  useEffect(() => {
    if (openThread === undefined) return;
    setAbierto(openThread);
    setCarril(null);
  }, [openThread, requestedAt]);
  const [, setVersion] = useState(0);
  /** The server answered for the open thread (José 12/12: its replies arrived after it showed and it jumped). */
  const [remoteLoaded, setRemoteLoaded] = useState(false);
  useEffect(() => suscribirHilosVistos(() => setVersion((v) => v + 1)), []);

  const delChat = useMemo(() => messages.filter(visibleEnElChat), [messages]);
  const pendientesDelChat = useMemo(() => pending.filter(visibleEnElChat), [pending]);
  // A new snapshot when a thread is read, so the chat redraws its dots (José 16/11: the dot never went out).
  const seenOfChat = seenThreadsOf(chatId);
  const threadHasNew = useCallback((seq: number, thread: ResumenDeHiloEnCliente) => hayRespuestasNuevas(thread, seenOfChat[String(seq)], yo), [seenOfChat, yo]);

  // Al abrir, lo que el server tiene del hilo (puede haber respuestas que este teléfono nunca bajó).
  useEffect(() => {
    setRemotas([]);
    setRaizRemota(null);
    setRemoteLoaded(false);
    if (abierto === null) return;
    let vivo = true;
    void hiloCompleto(jwt, chatId, abierto).then((respuesta) => {
      if (vivo) setRemoteLoaded(true);
      if (!vivo || !respuesta.ok) return;
      const remoto = remoteThreadOf<ChatMessage>(respuesta.data);
      setRemotas(remoto.respuestas);
      setRaizRemota(remoto.raiz);
    });
    return () => void (vivo = false);
  }, [abierto, chatId, jwt]);

  const respuestas = useMemo(() => {
    if (abierto === null) return [];
    const porSeq = new Map<number, ChatMessage>();
    for (const mensaje of [...remotas, ...respuestasDelHilo(messages, abierto)]) porSeq.set(mensaje.seq, mensaje);
    return [...porSeq.values()].sort((a, b) => a.seq - b.seq);
  }, [abierto, remotas, messages]);
  const confirmadas = useMemo(() => new Set(respuestas.map((mensaje) => mensaje.clientKey)), [respuestas]);
  const threadPending = useMemo(() => {
    const files: PendingMessage[] = (queued ?? []).map(({ archivo, progreso }) => filaDeArchivoEnCola(archivo, progreso));
    return pendingOfThread([...pending, ...files], abierto, confirmadas);
  }, [pending, queued, abierto, confirmadas]);

  // Lo que se ve, queda visto (el punto de «nuevas» se apaga).
  const ultima = respuestas[respuestas.length - 1]?.seq;
  useEffect(() => {
    if (abierto === null || !ultima) return;
    void marcarHiloVisto(chatId, abierto, ultima);
    void markThreadSeen(jwt, chatId, abierto, ultima);
  }, [abierto, ultima, chatId, jwt]);
  // The threads with replies I have not seen, for the band over the chat (José 16/11).
  const withNewReplies = threadsWithNewReplies(threadSummariesOf(chatId), (root) => vistoHasta(chatId, root), yo);

  return {
    delChat,
    pendientesDelChat,
    hiloConNuevas: threadHasNew,
    withNewReplies,
    abierto,
    carril,
    abrir: useCallback((seq: number, lane?: ThreadLane) => {
      setTyping(false);
      setAbierto(seq);
      // Only a real lane: a caller that hands over anything else opens the whole thread.
      setCarril(typeof lane?.lane === 'string' ? lane : null);
    }, []),
    escribirEn: useCallback((seq: number) => {
      setTyping(true);
      setAbierto(seq);
      setCarril(null);
    }, []),
    focusInput: typing,
    cerrar: useCallback(() => {
      setAbierto(null);
      setCarril(null);
    }, []),
    raiz: abierto === null ? null : (messages.find((mensaje) => mensaje.seq === abierto) ?? (raizRemota?.seq === abierto ? raizRemota : null)),
    respuestas,
    remoteLoaded,
    threadPending,
  };
}
