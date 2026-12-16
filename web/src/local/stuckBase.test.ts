import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { baseDe, BaseLocal, usableBase } from './baseLocal';
import { useBaseLocal, useChatsLocales } from './useBaseLocal';
import type { ChatSummary } from '../chat/types';

/** José 16/12: on his phone the browser never opened the base, and his own chats stayed empty without a word. */
describe('a local base the browser does not open', () => {
  afterEach(() => vi.restoreAllMocks());
  const never = () => new Promise<never>(() => undefined);
  const chat = { id: 'c1', name: 'Ana', memberIds: [] } as unknown as ChatSummary;

  it('one that opens is the one used', async () => {
    const base = baseDe('opens');
    expect(await usableBase(base)).toBe(base);
  });

  it('one that never answers is replaced by one in memory, which the rest of the app gets too', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const base = baseDe('never');
    vi.spyOn(base, 'open').mockImplementation(never as unknown as typeof base.open);
    const other = await usableBase(base, 20);
    expect(other).not.toBe(base);
    await other.chats.put(chat);
    expect(await other.chats.count()).toBe(1);
    expect(baseDe('never')).toBe(other);
  });

  it('the list on screen fills from the one in memory', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(BaseLocal.prototype, 'open').mockImplementationOnce((() => Promise.reject(new Error('UnknownError'))) as unknown as BaseLocal['open']);
    const own = baseDe('refused');
    const { result } = renderHook(() => {
      const base = useBaseLocal('refused');
      return { base, chats: useChatsLocales(base) };
    });
    await waitFor(() => expect(result.current.base).not.toBe(own));
    await result.current.base!.chats.put(chat);
    await waitFor(() => expect(result.current.chats?.map((one) => one.name)).toEqual(['Ana']));
  });
});
