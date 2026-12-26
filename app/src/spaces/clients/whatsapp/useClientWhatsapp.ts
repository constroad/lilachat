import { createElement, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ToastAndroid } from 'react-native';
import { hasWhatsappGroup, WHATSAPP_LOG_EVENT, withThreadMessages, withWhatsappThumbs, type SpaceClient } from '@lilachat/shared';
import type { ChatMessage } from '../../../chat/useChat';
import { alConectar, getSocket } from '../../../chat/socketClient';
import { WhatsappSendSheet } from './WhatsappSendSheet';
import type { WhatsappMarkContextValue } from './WhatsappMark';
import { choiceOf, lastMediaSeqOf, loadClientWhatsapp, sheetCaptionFor, sheetSeqsFor, whatsappSheetSeqs, type BotFilePick, type ClientWhatsappView, type WhatsappTarget } from './clientWhatsappStore';

/**
 * What the client's WhatsApp group holds for this channel (José 23/12): read when the channel opens, again when the
 * server says `client.whatsapp` for it, when its newest photo or video changes, and after a reconnection (an event
 * missed without signal). No polling. `null` while it loads, without a target, or for who is not a space admin.
 */
export function useClientWhatsapp(target: WhatsappTarget | null, chatId: string, lastMediaSeq: number) {
  const [view, setView] = useState<ClientWhatsappView | null>(null);
  const jwt = target?.jwt;
  const spaceId = target?.spaceId;
  const clientId = target?.clientId;
  const load = useCallback(async () => {
    if (!jwt || !spaceId || !clientId) return;
    // A refusal (403: not an admin) is no view at all: nothing of this is drawn.
    setView(await loadClientWhatsapp({ jwt, spaceId, clientId }));
  }, [jwt, spaceId, clientId]);
  // Another client or space: nothing of the previous one stays on screen.
  useEffect(() => {
    setView(null);
  }, [spaceId, clientId]);
  useEffect(() => {
    void load();
  }, [load, lastMediaSeq]);
  useEffect(() => {
    if (!clientId) return undefined;
    const socket = getSocket();
    const onChange = (frame: { chatId?: string }) => {
      if (frame?.chatId === chatId) void load();
    };
    socket?.on(WHATSAPP_LOG_EVENT, onChange);
    const stop = alConectar(() => void load());
    return () => {
      socket?.off(WHATSAPP_LOG_EVENT, onChange);
      stop();
    };
  }, [chatId, clientId, load]);
  return { view, reload: load };
}

/**
 * The send sheet (José 23/12): open only on what an admin chose by hand (the message's «Enviar al grupo», the tab's
 * card); the server's offer and what waits never open it. «Cancelar» just closes it; a send closes it and reads again.
 */
function useWhatsappSheet(view: ClientWhatsappView | null, reload: () => Promise<void>) {
  const [opened, setOpened] = useState<number[] | null>(null);
  // A retry's message, already written in the box (José 26/12: the video went without it).
  const [message, setMessage] = useState<string | undefined>(undefined);
  // One bot photo or video with its message to edit (José 25/12); it replaces whatever the sheet held.
  const [botFile, setBotFile] = useState<BotFilePick | null>(null);
  const seqs = whatsappSheetSeqs(view, opened);
  const open = useCallback((next: readonly number[], caption?: string) => {
    setBotFile(null);
    setMessage(caption);
    setOpened([...next]);
  }, []);
  const openBotFile = useCallback((pick: BotFilePick) => {
    setOpened(null);
    setBotFile(pick);
  }, []);
  const close = useCallback(() => {
    setOpened(null);
    setBotFile(null);
  }, []);
  const onSent = useCallback(() => {
    close();
    void reload();
  }, [close, reload]);
  return { seqs, message, botFile: view?.choices.length ? botFile : null, open, openBotFile, close, onSent };
}

/** The thread open over the chat, if any: its root and the replies already sent. */
export type OpenThread = { root: ChatMessage | null; replies: readonly ChatMessage[] };

export type ChannelWhatsapp = {
  hasWhatsapp: boolean;
  whatsappTarget: WhatsappTarget | null;
  whatsapp: { view: ClientWhatsappView | null; reload: () => Promise<void> };
  /** The send sheet (a modal: it renders wherever it is put); nothing shows until an admin opens it. */
  sheet: ReactNode;
  /** The send sheet with these photos (the tab's card), and a retry's message. */
  openSheet: (seqs: readonly number[], message?: string) => void;
  /** The chips under the bubbles; null for who has no view. */
  marks: WhatsappMarkContextValue | null;
  /** «Enviar al grupo de WhatsApp» from the selection bar (admins only): the sheet with the whole album, less what went. */
  sendToGroup?: (seqs: number[]) => void;
  /** The chat's messages with the thumbnails the server sent for the tab. */
  messages: readonly ChatMessage[];
};

/** The channel's WhatsApp group (José 23/12): whether it has one, the send sheet, the marks and the bar's action. */
export function useChannelWhatsapp(enabled: boolean, client: SpaceClient | null, target: WhatsappTarget | null, chatId: string, messages: readonly ChatMessage[] | undefined, thread?: OpenThread): ChannelWhatsapp {
  const hasWhatsapp = Boolean(enabled && target && client && hasWhatsappGroup(client));
  const whatsappTarget: WhatsappTarget | null = hasWhatsapp ? target : null;
  const chatPage = useMemo(() => messages ?? [], [messages]);
  const lastMediaSeq = useMemo(() => lastMediaSeqOf(chatPage), [chatPage]);
  // An open thread's root and replies too (José 25/12): «Enviar al grupo» from the thread finds them and their thumbnails.
  const loaded = useMemo(() => withThreadMessages(chatPage, thread?.root, thread?.replies), [chatPage, thread?.root, thread?.replies]);
  const whatsapp = useClientWhatsapp(whatsappTarget, chatId, lastMediaSeq);
  const { view } = whatsapp;
  // The chat's page plus the photos of what waits and what went that it has not loaded (José 24/12: empty squares).
  const list = useMemo(() => withWhatsappThumbs(loaded, view?.thumbs), [loaded, view?.thumbs]);
  const sendSheet = useWhatsappSheet(view, whatsapp.reload);
  // Every way in opens with the photos' own texts (or a retry's message), for the admin to edit (José 26/12).
  const openWithCaption = sendSheet.open;
  const openSheet = useCallback((seqs: readonly number[], message?: string) => openWithCaption(seqs, sheetCaptionFor(seqs, message, list)), [openWithCaption, list]);
  const defaultGroup = view ? (choiceOf(view, null)?.group.name ?? '') : '';
  const canSend = Boolean(view && whatsappTarget && view.choices.length);
  const { openBotFile } = sendSheet;
  const marks = useMemo<WhatsappMarkContextValue | null>(() => (view && whatsappTarget ? { marks: new Map(view.marks.map((one) => [one.seq, one])), group: defaultGroup, ...(canSend ? { sendBotFile: openBotFile } : {}) } : null), [view, whatsappTarget, defaultGroup, canSend, openBotFile]);
  const viewMarks = view?.marks;
  const sendToGroup = useCallback(
    (seqs: number[]) => {
      const left = sheetSeqsFor(seqs, list, viewMarks ?? []);
      if (!left.length) return ToastAndroid.show('Ya están todas en el grupo', ToastAndroid.SHORT);
      openSheet(left);
    },
    [list, viewMarks, openSheet]
  );
  const sheet = whatsappTarget ? createElement(WhatsappSendSheet, { view, target: whatsappTarget, messages: list, seqs: sendSheet.seqs, ...(sendSheet.message ? { message: sendSheet.message } : {}), botFile: sendSheet.botFile, onClose: sendSheet.close, onSent: sendSheet.onSent }) : null;
  return { hasWhatsapp, whatsappTarget, whatsapp, sheet, openSheet, marks, sendToGroup: canSend ? sendToGroup : undefined, messages: list };
}
