import { createElement, useCallback, useEffect, useMemo, useState } from 'react';
import { WhatsappOfferBanner } from './ClientWhatsapp';
import { hasWhatsappGroup, WHATSAPP_LOG_EVENT, type SpaceClient } from '@lilachat/shared';
import type { ChatMessage } from '../../../chat/useChat';
import { alConectar, getSocket } from '../../../chat/socketClient';
import { lastMediaSeqOf, loadClientWhatsapp, type ClientWhatsappView, type WhatsappTarget } from './clientWhatsappStore';

/**
 * What the client's WhatsApp group holds for this channel (José 23/12): read when the channel opens, again when the
 * server says `client.whatsapp` for it, when its newest photo or video changes, and after a reconnection (an event
 * missed without signal). No polling. `null` while it loads, or without a target.
 */
export function useClientWhatsapp(target: WhatsappTarget | null, chatId: string, lastMediaSeq: number) {
  const [view, setView] = useState<ClientWhatsappView | null>(null);
  const jwt = target?.jwt;
  const spaceId = target?.spaceId;
  const clientId = target?.clientId;
  const load = useCallback(async () => {
    if (!jwt || !spaceId || !clientId) return;
    const fresh = await loadClientWhatsapp({ jwt, spaceId, clientId });
    if (fresh) setView(fresh);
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

/** The channel's WhatsApp group (José 23/12): whether it has one, where to ask, and what the server says. */
export function useChannelWhatsapp(enabled: boolean, client: SpaceClient | null, target: WhatsappTarget | null, chatId: string, messages: readonly ChatMessage[] | undefined) {
  const hasWhatsapp = Boolean(enabled && target && client && hasWhatsappGroup(client));
  const whatsappTarget: WhatsappTarget | null = hasWhatsapp ? target : null;
  const lastMediaSeq = useMemo(() => lastMediaSeqOf(messages ?? []), [messages]);
  const whatsapp = useClientWhatsapp(whatsappTarget, chatId, lastMediaSeq);
  const banner = whatsappTarget ? createElement(WhatsappOfferBanner, { view: whatsapp.view, target: whatsappTarget }) : null;
  return { hasWhatsapp, whatsappTarget, whatsapp, banner };
}
