import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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
