import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShareLocationDialog } from './ShareLocationDialog';

const CHAT = '6720f0a1b2c3d4e5f6a7b8c9';
type Success = (position: { coords: { latitude: number; longitude: number; accuracy: number } }) => void;
type Failure = (error: { code: number; PERMISSION_DENIED: number }) => void;
const locate = (ask: (ok: Success, failed: Failure) => void) => vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { geolocation: { getCurrentPosition: vi.fn(ask) } }));
const found: Parameters<typeof locate>[0] = (ok) => ok({ coords: { latitude: -12.12, longitude: -77.03, accuracy: 8 } });

describe('sending my location from the web (José 17/12)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows where I am and sends it to the chat', async () => {
    locate(found);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: {} }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    render(<ShareLocationDialog jwt="jwt-de-prueba" chatId={CHAT} onClose={onClose} />);
    expect(screen.getByTestId('estado-ubicacion').textContent).toContain('Precisión 8 m');
    fireEvent.click(screen.getByTestId('btn-enviar-ubicacion'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [url, request] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`/api/chats/${CHAT}/locations`);
    expect(JSON.parse(request.body)).toMatchObject({ lat: -12.12, lng: -77.03, accuracy: 8, clientKey: expect.any(String) });
  });

  it('without permission it says what to do, and asks again', () => {
    let allowed = false;
    locate((ok, failed) => (allowed ? found(ok, failed) : failed({ code: 1, PERMISSION_DENIED: 1 })));
    render(<ShareLocationDialog jwt="jwt-de-prueba" chatId={CHAT} onClose={vi.fn()} />);
    expect(screen.getByTestId('estado-ubicacion').textContent).toContain('Permite la ubicación');
    allowed = true;
    fireEvent.click(screen.getByTestId('btn-reintentar-ubicacion'));
    expect(screen.getByTestId('btn-enviar-ubicacion')).toBeTruthy();
  });

  it('if the server refuses it, it stays open and says why', async () => {
    locate(found);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Ese chat no existe.' }), { status: 404 })));
    const onClose = vi.fn();
    render(<ShareLocationDialog jwt="jwt-de-prueba" chatId={CHAT} onClose={onClose} />);
    fireEvent.click(screen.getByTestId('btn-enviar-ubicacion'));
    await waitFor(() => expect(screen.getByText('Ese chat no existe.')).toBeTruthy());
    expect(onClose).not.toHaveBeenCalled();
  });
});
