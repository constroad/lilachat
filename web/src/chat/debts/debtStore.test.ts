import { act, renderHook, waitFor } from '@testing-library/react';
import { avisarTarjeta } from '@lilachat/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetDebts, loadDebt, receiveDebt, useDebt } from './debtStore';
import { debtOf, jsonResponse } from './debtsTestKit';

afterEach(() => {
  forgetDebts();
  vi.unstubAllGlobals();
});

const serve = (body: unknown = { debt: debtOf() }, status = 200) => {
  const fetchMock = vi.fn(async () => jsonResponse(body, status));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('a debt in memory', () => {
  it('asks once for the summary and every card of the chat', async () => {
    const fetchMock = serve();
    const summary = renderHook(() => useDebt('t', 'd1'));
    renderHook(() => useDebt('t', 'd1'));
    renderHook(() => useDebt('t', 'd1'));
    await waitFor(() => expect(summary.result.current.state.status).toBe('ready'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/debts/d1', expect.anything());
  });

  it('a chat that is not a debt asks nothing', () => {
    const fetchMock = serve();
    renderHook(() => useDebt('t', undefined));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ref.changed of this debt reads it again once, whatever the number of cards', async () => {
    const fetchMock = serve();
    const summary = renderHook(() => useDebt('t', 'd1'));
    renderHook(() => useDebt('t', 'd1'));
    await waitFor(() => expect(summary.result.current.state.status).toBe('ready'));
    act(() => avisarTarjeta({ tipo: 'deuda', id: 'd2' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => avisarTarjeta({ tipo: 'deuda', id: 'd1' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('a change while a read is on its way is read after it', async () => {
    let release: (value: Response) => void = () => undefined;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useDebt('t', 'd1'));
    act(() => avisarTarjeta({ tipo: 'deuda', id: 'd1' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => release(jsonResponse({ debt: debtOf() })));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await act(async () => release(jsonResponse({ debt: debtOf({ person: 'Lucho' }) })));
    await waitFor(() => expect(result.current.state.debt?.person).toBe('Lucho'));
  });

  it('a read that started before a write does not cover it', async () => {
    let release: (value: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (release = resolve))));
    const { result } = renderHook(() => useDebt('t', 'd1'));
    act(() => receiveDebt(debtOf({ person: 'After the write' })));
    await act(async () => release(jsonResponse({ debt: debtOf({ person: 'Before the write' }) })));
    expect(result.current.state.debt?.person).toBe('After the write');
  });

  it('a failed read says why and retries; a debt that is gone is gone', async () => {
    const fetchMock = serve({ message: 'Se cayó.' }, 500);
    const { result } = renderHook(() => useDebt('t', 'd1'));
    await waitFor(() => expect(result.current.state).toMatchObject({ status: 'error', message: 'Se cayó.' }));
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'Esa deuda ya no está.' }, 404));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.state.status).toBe('gone'));
  });

  it('a failed refresh keeps what was on screen', async () => {
    const fetchMock = serve();
    const { result } = renderHook(() => useDebt('t', 'd1'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'x' }, 500));
    await act(() => loadDebt('t', 'd1'));
    expect(result.current.state).toMatchObject({ status: 'ready', debt: { id: 'd1' } });
  });
});
