import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpaceClient } from '@lilachat/shared';
import { forgetKeptClients, useClientOfChat, useClientsOfChannelSpace, useSpaceClients } from './useSpaceClients';

const askServer = vi.hoisted(() => vi.fn());
vi.mock('../../api', async (original) => ({ ...(await original<typeof import('../../api')>()), api: askServer }));

const clientChannel: SpaceClient = { id: 'c-1', chat_id: '6aecc7a454a328c01722f25a', name: 'Constructora Los Andes SAC', live: true, archived_since: null, last_activity_at: null, last_order_at: null, orders_total: 0, archived_group: 'recent' as SpaceClient['archived_group'], services: [] };

beforeEach(() => {
  askServer.mockReset();
  forgetKeptClients();
});

/**
 * E2E 12/11 at 430 px: reloading a client's channel showed a plain group, no «Cuenta» nor «Servicios».
 * On the phone the space's list is not on screen, and only the list asked for the clients.
 */
describe('a client channel opened with no space list on screen', () => {
  it('asks its space\'s clients once, and the channel knows its client', async () => {
    // Arrange
    askServer.mockResolvedValue({ ok: true, data: { clients: [clientChannel] } });
    // Act
    renderHook(() => useClientsOfChannelSpace('jwt', 'space-test', true, 'u-1'));
    const { result } = renderHook(() => useClientOfChat(clientChannel.chat_id));
    // Assert
    await waitFor(() => expect(result.current?.name).toBe('Constructora Los Andes SAC'));
    expect(askServer).toHaveBeenCalledTimes(1);
    expect(askServer.mock.calls[0]![0]).toBe('/workspaces/space-test/clients');
  });

  it('not a channel, or no session yet: nothing is asked', async () => {
    askServer.mockResolvedValue({ ok: true, data: { clients: [clientChannel] } });
    renderHook(() => useClientsOfChannelSpace('jwt', 'space-other', false, 'u-1'));
    renderHook(() => useClientsOfChannelSpace(undefined, 'space-other', true, 'u-1'));
    expect(askServer).not.toHaveBeenCalled();
  });
});

/**
 * Portal E2E 22/12 (PWA reopened without signal): the client channel drew as a plain private group, padlock and no
 * «Servicios», so the report draft could not be reached. The clients are kept in the person's own base.
 */
describe('a client channel opened again without signal', () => {
  it('knows its client from what was kept the last time, with no answer from the server', async () => {
    // Arrange: one visit with signal keeps the space's clients.
    askServer.mockResolvedValue({ ok: true, data: { clients: [clientChannel] } });
    renderHook(() => useClientsOfChannelSpace('jwt', 'space-kept', true, 'u-kept'));
    await waitFor(() => expect(askServer).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Act: the page opens again (nothing in memory) and the server does not answer.
    forgetKeptClients();
    askServer.mockResolvedValue({ ok: false, status: 0, message: 'Sin conexión' });
    renderHook(() => useClientsOfChannelSpace('jwt', 'space-kept', true, 'u-kept'));
    const { result } = renderHook(() => useClientOfChat(clientChannel.chat_id));
    // Assert
    await waitFor(() => expect(result.current?.name).toBe('Constructora Los Andes SAC'));
  });

  it('the space list keeps its clients section when the server does not answer', async () => {
    askServer.mockResolvedValue({ ok: true, data: { clients: [clientChannel] } });
    const first = renderHook(() => useSpaceClients('jwt', 'space-list', 'a,b', 'u-list'));
    await waitFor(() => expect(first.result.current).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    forgetKeptClients();
    askServer.mockResolvedValue({ ok: false, status: 0, message: 'Sin conexión' });
    const again = renderHook(() => useSpaceClients('jwt', 'space-list', 'a,b', 'u-list'));
    await waitFor(() => expect(again.result.current?.[0]?.name).toBe('Constructora Los Andes SAC'));
  });

  it('opened cold with no connection there is no session token at all, and the list still shows its kept clients (E2E 31/12)', async () => {
    // The web's jwt comes from the server: with no connection it is empty, and the list dropped «Clientes».
    askServer.mockResolvedValue({ ok: true, data: { clients: [clientChannel] } });
    const first = renderHook(() => useSpaceClients('jwt', 'space-cold', 'a,b', 'u-cold'));
    await waitFor(() => expect(first.result.current).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    forgetKeptClients();
    askServer.mockClear();
    const cold = renderHook(() => useSpaceClients('', 'space-cold', 'a,b', 'u-cold'));
    await waitFor(() => expect(cold.result.current?.[0]?.name).toBe('Constructora Los Andes SAC'));
    expect(askServer).not.toHaveBeenCalled();
  });

  it('the list asking twice in a row (its chats arrive) still gets the kept clients: the second read waits for the first (E2E 31/12)', async () => {
    askServer.mockResolvedValue({ ok: true, data: { clients: [clientChannel] } });
    const first = renderHook(() => useSpaceClients('jwt', 'space-twice', 'a', 'u-twice'));
    await waitFor(() => expect(first.result.current).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    forgetKeptClients();
    // Cold and offline: the list mounts, and a moment later its chats come from the base and change its key.
    const cold = renderHook(({ chats }) => useSpaceClients('', 'space-twice', chats, 'u-twice'), { initialProps: { chats: 'a' } });
    cold.rerender({ chats: 'a,b' });
    await waitFor(() => expect(cold.result.current?.[0]?.name).toBe('Constructora Los Andes SAC'));
  });

  it('signed out (no token and nobody): an empty list, nothing asked', async () => {
    const { result } = renderHook(() => useSpaceClients(undefined, 'space-none', 'a', undefined));
    await waitFor(() => expect(result.current).toEqual([]));
    expect(askServer).not.toHaveBeenCalled();
  });

  it('another person in the same browser never sees them', async () => {
    askServer.mockResolvedValue({ ok: true, data: { clients: [clientChannel] } });
    renderHook(() => useClientsOfChannelSpace('jwt', 'space-mine', true, 'u-mine'));
    await waitFor(() => expect(askServer).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    forgetKeptClients();
    askServer.mockResolvedValue({ ok: false, status: 0, message: 'Sin conexión' });
    renderHook(() => useClientsOfChannelSpace('jwt', 'space-mine', true, 'u-other'));
    const { result } = renderHook(() => useClientOfChat(clientChannel.chat_id));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(result.current).toBeNull();
  });
});
