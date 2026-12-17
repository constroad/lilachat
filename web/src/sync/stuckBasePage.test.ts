import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { baseDe, usableBase } from '../local/baseLocal';
import { useSincronizacion } from './useSincronizacion';

/** 16/12: reloading inside a chat, with a base the browser does not open, said «Todavía no hay mensajes». */
describe('the page of a chat asked before the base answers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is written in the base that takes its place, and so is the list asked right after', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const never = () => new Promise<never>(() => undefined);
    const own = baseDe('reloaded');
    vi.spyOn(own, 'open').mockImplementation(never as unknown as typeof own.open);
    vi.spyOn(own, 'transaction').mockImplementation(never as unknown as typeof own.transaction);
    const message = { chatId: 'c1', seq: 1, senderId: 'ana', clientKey: 'k', kind: 'text', body: 'hola', at: '2026-12-16T20:00:00.000Z' };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/messages') ? { messages: [message], lastSeq: 1 } : { chats: [{ id: 'c1', name: 'Ana', memberIds: [] }], seqs: [] }), { headers: { 'content-type': 'application/json' } })));
    const ready = usableBase(own, 30);
    const { result } = renderHook(() => useSincronizacion({ base: own, yo: 'me', jwt: 'jwt', socket: { current: null }, conectado: false, manejar401: async () => null }));
    await result.current.abrirChat('c1');
    expect((await (await ready).mensajes.toArray()).map((one) => one.body)).toEqual(['hola']);
    await vi.waitFor(async () => expect((await (await ready).chats.toArray()).map((one) => one.name)).toEqual(['Ana']));
  });
});
