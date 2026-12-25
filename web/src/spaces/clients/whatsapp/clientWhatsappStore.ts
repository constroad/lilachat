import { useCallback, useEffect, useState } from 'react';
import { WHATSAPP_SEND_FAILED, type GalleryItem, type WhatsappAnswer, type WhatsappChoice, type WhatsappMark, type WhatsappOffer, type WhatsappGroupView, type WhatsappPending } from '@lilachat/shared';
import { api } from '../../../api';
import type { ChatMessage } from '../../../chat/types';

/**
 * The client's WhatsApp group on the web (José 23/12): what `GET …/clients/:clientId/whatsapp` says — the groups,
 * the banner for an admin, what «Ahora no» left, each recent photo's mark, what went — read again when the server
 * says `client.whatsapp` or a photo lands. Only a space's admin gets it: any other answer (403) is no view at all.
 */
/** A bot's photo or video picked for the group (José 25/12): its message, its place in `files`, and the message it starts with. */
export type BotFilePick = { seq: number; place: number; file: GalleryItem; caption: string };
/** `file` and `thumbUrl`: a bot's photo or video that went (José 25/12). */
export type WhatsappLogEntry = { id: string; kind: 'text' | 'files'; text?: string; files: { seq: number; kind: string; file?: number; thumbUrl?: string }[]; group: string; /** Its group's key; a server before 25/12 does not send it. */ groupKey?: string; by: string; status: 'sending' | 'sent' | 'failed'; message?: string; at: string };
export type ClientWhatsappView = { choices: WhatsappChoice[]; default_key: string | null; can_write: boolean; offer: WhatsappOffer | null; pending: WhatsappPending | null; marks: WhatsappMark[]; log: WhatsappLogEntry[]; /** The photos of what waits and what went, for chats that have not loaded them (José 24/12). */ thumbs?: ChatMessage[]; /** What the client's group wrote, from its mirror (José 24/12); null when it is not read. */ group?: WhatsappGroupView | null };
export type WhatsappTarget = { jwt: string; spaceId: string; clientId: string };

const TIME = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
/** «24 dic., 9:12 a. m.»: when a line went or the group wrote it. */
export const whatsappTimeOf = (at: string): string => TIME.format(new Date(at));

const listeners = new Set<(chatId: string) => void>();

/** `client.whatsapp` from the socket: whoever shows that channel reads it again. */
export function receiveClientWhatsapp(frame: { chatId?: string }): void {
  if (typeof frame?.chatId === 'string') listeners.forEach((listener) => listener(frame.chatId!));
}

const pathOf = (target: WhatsappTarget) => `/workspaces/${target.spaceId}/clients/${target.clientId}/whatsapp`;

export function useClientWhatsapp(target: WhatsappTarget | null, chatId: string, lastMediaSeq: number | undefined) {
  const [view, setView] = useState<ClientWhatsappView | null>(null);
  const path = target ? pathOf(target) : null;
  const jwt = target?.jwt;
  const load = useCallback(async () => {
    if (!path || !jwt) return;
    const reply = await api<ClientWhatsappView>(path, { jwt });
    setView(reply.ok ? { ...reply.data, pending: reply.data.pending ?? null, marks: reply.data.marks ?? [], thumbs: reply.data.thumbs ?? [] } : null);
  }, [path, jwt]);
  useEffect(() => {
    setView(null);
  }, [path]);
  useEffect(() => {
    void load();
  }, [load, lastMediaSeq]);
  useEffect(() => {
    const listener = (changed: string) => {
      if (changed === chatId) void load();
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [chatId, load]);
  return { view, reload: load };
}

/** The banner's answer (`later`: «Ahora no», it waits a week); the server says the rest by the socket. Null when it went, else what to show. */
export async function answerWhatsappOffer(target: WhatsappTarget, body: { seqs: number[]; answer: WhatsappAnswer; groupKey?: string; serviceId?: string; message?: string; file?: number }): Promise<string | null> {
  const reply = await api(`${pathOf(target)}/forward`, { method: 'POST', body, jwt: target.jwt });
  return reply.ok ? null : (reply.message ?? WHATSAPP_SEND_FAILED);
}

/** A message for the group, written by an admin; null when Portal sent it. */
export async function writeToWhatsapp(target: WhatsappTarget, body: { text: string; groupKey: string; serviceId?: string }): Promise<string | null> {
  const reply = await api(`${pathOf(target)}/messages`, { method: 'POST', body, jwt: target.jwt });
  return reply.ok ? null : (reply.message ?? WHATSAPP_SEND_FAILED);
}
