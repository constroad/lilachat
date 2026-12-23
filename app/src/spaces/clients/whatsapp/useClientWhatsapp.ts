import { createElement, Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ToastAndroid } from 'react-native';
import { hasWhatsappGroup, withAlbumMates, WHATSAPP_LOG_EVENT, type SpaceClient } from '@lilachat/shared';
import type { ChatMessage } from '../../../chat/useChat';
import { alConectar, getSocket } from '../../../chat/socketClient';
import { WhatsappBannerFrame, WhatsappPendingPill } from './WhatsappBanner';
import type { WhatsappMarkContextValue } from './WhatsappMark';
import { askSetOf, choiceOf, lastMediaSeqOf, loadClientWhatsapp, pillShows, seqsKey, unsentSeqs, type ClientWhatsappView, type WhatsappTarget } from './clientWhatsappStore';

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

/** An answered set stays hidden until the view says something new about it (another set, or a failure). */
type Answered = { key: string; failed: string | undefined };

/**
 * The banner's set and the pill (José 23/12): the server's offer, or what was opened by hand from the pill, the tab's
 * card or the message's menu; what was answered hides until the view catches up; the pill's × lasts this session.
 */
function useWhatsappAsk(view: ClientWhatsappView | null, reload: () => Promise<void>) {
  const [opened, setOpened] = useState<number[] | null>(null);
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [pillHidden, setPillHidden] = useState<string | null>(null);
  const offer = view?.offer ?? null;
  const seqs = askSetOf(opened, offer);
  const key = seqsKey(seqs);
  const isOffer = !opened;
  const failed = isOffer ? offer?.failed : undefined;
  const hidden = answered !== null && answered.key === key && answered.failed === failed;
  const bannerOpen = Boolean(view && seqs.length && !hidden);
  const openAsk = useCallback((next: number[]) => {
    setAnswered(null);
    setOpened(next);
  }, []);
  const onAnswered = useCallback(() => {
    setAnswered({ key, failed });
    setOpened(null);
    void reload();
  }, [key, failed, reload]);
  return { seqs, isOffer, bannerOpen, openAsk, onAnswered, pillHidden, setPillHidden };
}

/** Over the composer: the pill with what waits (unless hidden or the banner is open), and the banner's frame. */
function composerNote(view: ClientWhatsappView, target: WhatsappTarget, messages: readonly ChatMessage[], ask: ReturnType<typeof useWhatsappAsk>): ReactNode {
  const pending = view.pending;
  const hidePill = (seqs: number[]) => {
    ask.setPillHidden(seqsKey(seqs));
    ToastAndroid.show('Siguen en la pestaña WhatsApp', ToastAndroid.SHORT);
  };
  const pill = pending && pillShows(pending, ask.bannerOpen, ask.pillHidden) ? createElement(WhatsappPendingPill, { pending, messages, onOpen: () => ask.openAsk(pending.seqs), onHide: () => hidePill(pending.seqs) }) : null;
  const banner = ask.bannerOpen ? { view, target, messages, seqs: ask.seqs, isOffer: ask.isOffer, onAnswered: ask.onAnswered } : null;
  return createElement(Fragment, null, pill, createElement(WhatsappBannerFrame, { banner }));
}

export type ChannelWhatsapp = {
  hasWhatsapp: boolean;
  whatsappTarget: WhatsappTarget | null;
  whatsapp: { view: ClientWhatsappView | null; reload: () => Promise<void> };
  /** Over the composer: the banner, else the pill. */
  note: ReactNode;
  /** The banner with these photos (the tab's card, the message's menu). */
  openAsk: (seqs: number[]) => void;
  /** The chips under the bubbles; null for who has no view. */
  marks: WhatsappMarkContextValue | null;
  /** «Enviar al grupo de WhatsApp» from the selection bar: the whole album, what has not gone yet. */
  sendToGroup?: (seqs: number[]) => void;
};

/** The channel's WhatsApp group (José 23/12): whether it has one, the banner and pill, the marks and the bar's action. */
export function useChannelWhatsapp(enabled: boolean, client: SpaceClient | null, target: WhatsappTarget | null, chatId: string, messages: readonly ChatMessage[] | undefined): ChannelWhatsapp {
  const hasWhatsapp = Boolean(enabled && target && client && hasWhatsappGroup(client));
  const whatsappTarget: WhatsappTarget | null = hasWhatsapp ? target : null;
  const list = useMemo(() => messages ?? [], [messages]);
  const lastMediaSeq = useMemo(() => lastMediaSeqOf(list), [list]);
  const whatsapp = useClientWhatsapp(whatsappTarget, chatId, lastMediaSeq);
  const { view } = whatsapp;
  const ask = useWhatsappAsk(view, whatsapp.reload);
  const { openAsk } = ask;
  const defaultGroup = view ? (choiceOf(view, null)?.group.name ?? '') : '';
  const marks = useMemo<WhatsappMarkContextValue | null>(() => (view && whatsappTarget ? { marks: new Map(view.marks.map((one) => [one.seq, one])), group: defaultGroup } : null), [view, whatsappTarget, defaultGroup]);
  const viewMarks = view?.marks;
  const sendToGroup = useCallback(
    (seqs: number[]) => {
      const left = unsentSeqs(withAlbumMates(seqs, list), viewMarks ?? []);
      if (!left.length) return ToastAndroid.show('Ya están todas en el grupo', ToastAndroid.SHORT);
      openAsk(left);
    },
    [list, viewMarks, openAsk]
  );
  const note = view && whatsappTarget ? composerNote(view, whatsappTarget, list, ask) : null;
  const canSend = Boolean(view && whatsappTarget && view.choices.length);
  return { hasWhatsapp, whatsappTarget, whatsapp, note, openAsk, marks, sendToGroup: canSend ? sendToGroup : undefined };
}
