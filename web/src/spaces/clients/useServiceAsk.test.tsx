import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { borrarBaseDe } from '../../local/baseLocal';
import { readKeptServiceAnswer } from './keptServiceAnswers';
import { useServiceAsk } from './useServiceAsk';

const askServer = vi.hoisted(() => vi.fn());
vi.mock('../../api', async (original) => ({ ...(await original<typeof import('../../api')>()), api: askServer }));

/** Portal E2E 22/12: the PWA opened cold without signal has no token yet, and the service must open as «sin señal». */
describe('a service opened before the session renews', () => {
  it('reads as no signal, so «Crear informe» opens the report kept on the phone, and asks nothing', async () => {
    // Act
    const { result } = renderHook(() => useServiceAsk('detail', { jwt: '', spaceId: 's', clientId: 'c' }, 'sv'));
    // Assert
    await waitFor(() => expect(result.current).toMatchObject({ ok: false, offline: true }));
    expect(askServer).not.toHaveBeenCalled();
  });
});

/** José 30/12: the PWA's Drive did not open without a connection, the APK's did. What was seen is kept per person. */
describe('a service seen before, opened again without a connection', () => {
  const PERSON = { userId: 'u-ask', phone: '', deviceId: 'd-1' };
  const target = { jwt: 'jwt', spaceId: 's1', clientId: 'cli-cvs' };
  const body = { files: [{ name: 't1.jpg', mime: 'image/jpeg', url: 'https://lila.constroad.com/files/companies/x/t1.jpg' }], drive_url: null };
  const noSignal = { ok: false, status: 0, message: 'Sin conexión' };
  beforeEach(() => {
    askServer.mockReset();
    localStorage.setItem('lilachat.perfil', JSON.stringify(PERSON));
  });
  afterEach(async () => {
    localStorage.removeItem('lilachat.perfil');
    await borrarBaseDe(PERSON.userId);
  });
  const seenOnce = async () => {
    askServer.mockResolvedValue({ ok: true, data: body });
    const first = renderHook(() => useServiceAsk('files', target, 'srv-318'));
    await waitFor(() => expect(first.result.current).toMatchObject({ ok: true }));
    await waitFor(async () => expect(await readKeptServiceAnswer(target, 'files', 'srv-318')).not.toBeNull());
    first.unmount();
  };

  it('opens the kept list, marked offline with when it was kept', async () => {
    // Arrange
    await seenOnce();
    askServer.mockResolvedValue(noSignal);
    // Act
    const { result } = renderHook(() => useServiceAsk('files', target, 'srv-318'));
    // Assert
    await waitFor(() => expect(result.current).toMatchObject({ ok: true, offline: true, value: { files: [{ name: 't1.jpg' }] } }));
    expect((result.current as { savedAt?: number }).savedAt).toEqual(expect.any(Number));
  });

  it('a cold PWA with no token yet opens the kept list and asks nothing', async () => {
    await seenOnce();
    askServer.mockClear();
    const { result } = renderHook(() => useServiceAsk('files', { ...target, jwt: '' }, 'srv-318'));
    await waitFor(() => expect(result.current).toMatchObject({ ok: true, offline: true }));
    expect(askServer).not.toHaveBeenCalled();
  });

  it('online the kept list shows first and the fresh one replaces it quietly', async () => {
    await seenOnce();
    let answer: (value: unknown) => void = () => undefined;
    askServer.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(() => useServiceAsk('files', target, 'srv-318'));
    await waitFor(() => expect(result.current).toMatchObject({ ok: true, value: { files: [{ name: 't1.jpg' }] } }));
    answer({ ok: true, data: { ...body, files: [...body.files, { name: 't2.jpg', mime: 'image/jpeg', url: 'https://lila.constroad.com/files/companies/x/t2.jpg' }] } });
    await waitFor(() => expect(result.current).toEqual({ ok: true, value: expect.objectContaining({ files: expect.arrayContaining([expect.objectContaining({ name: 't2.jpg' })]) }) }));
  });

  it('a refusal (access removed) wins and drops the copy', async () => {
    await seenOnce();
    askServer.mockResolvedValue({ ok: false, status: 404, message: 'No encontrado' });
    const { result } = renderHook(() => useServiceAsk('files', target, 'srv-318'));
    await waitFor(() => expect(result.current).toMatchObject({ ok: false, message: 'No encontrado' }));
    await waitFor(async () => expect(await readKeptServiceAnswer(target, 'files', 'srv-318')).toBeNull());
  });

  it('the connection coming back asks again by itself', async () => {
    await seenOnce();
    askServer.mockResolvedValue(noSignal);
    const { result } = renderHook(() => useServiceAsk('files', target, 'srv-318'));
    await waitFor(() => expect(result.current).toMatchObject({ offline: true }));
    askServer.mockResolvedValue({ ok: true, data: body });
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(result.current).toEqual({ ok: true, value: expect.objectContaining({ driveUrl: null }) }));
  });

  it('the money asks are never kept', async () => {
    askServer.mockResolvedValue({ ok: true, data: { detail: { service: { id: 'srv-318' } } } });
    const first = renderHook(() => useServiceAsk('billing', target, 'srv-318'));
    await waitFor(() => expect(first.result.current).toMatchObject({ ok: true }));
    askServer.mockResolvedValue(noSignal);
    const { result } = renderHook(() => useServiceAsk('billing', target, 'srv-318'));
    await waitFor(() => expect(result.current).toMatchObject({ ok: false, offline: true }));
  });
});
