import { useEffect, useState } from 'react';
import type { GifResult, MessageTarget } from '@lilachat/shared';
import { api } from '../../api';

/** GIPHY through Lilachat's server (backlog 37; `server/src/gifRoutes.ts`): the key never reaches the browser. */
export const searchGifs = (jwt: string, q: string, offset: number) => api<{ gifs: GifResult[] }>(`/gifs/search?${new URLSearchParams({ q, offset: String(offset) })}`, { jwt });

/** A new key per click: the same click retried by the network is one message on the server. */
export const newGifKey = () => `gif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
export const sendGif = (jwt: string, chatId: string, gifId: string, clientKey: string, target: MessageTarget = {}) => api<{ message: unknown }>('/gifs/send', { jwt, body: { chatId, gifId, clientKey, ...target } });

let known: boolean | null = null;
let asking: Promise<boolean | null> | null = null;

/** One question per page load; asked ahead (`Composer`), the GIF tab is there when the panel opens instead of coming in later (José 16/12). */
export function askGifsAvailable(jwt: string): Promise<boolean | null> {
  if (known !== null) return Promise.resolve(known);
  asking ??= api<{ available: boolean }>('/gifs', { jwt }).then((result) => {
    asking = null;
    if (result.ok) known = result.data.available === true;
    return known;
  });
  return asking;
}

/** Whether the server has GIPHY's key: without it the panel has no «GIF» tab. */
export function useGifsAvailable(jwt: string | undefined): boolean {
  const [available, setAvailable] = useState(known === true);
  useEffect(() => {
    if (known !== null || !jwt) return;
    let alive = true;
    void askGifsAvailable(jwt).then((answer) => {
      if (alive && answer !== null) setAvailable(answer);
    });
    return () => {
      alive = false;
    };
  }, [jwt]);
  return available;
}
