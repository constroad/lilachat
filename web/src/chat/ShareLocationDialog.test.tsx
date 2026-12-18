import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShareLocationDialog } from './ShareLocationDialog';

type Success = (position: { coords: { latitude: number; longitude: number; accuracy: number } }) => void;
type Failure = (error: { code: number; PERMISSION_DENIED: number }) => void;
const locate = (ask: (ok: Success, failed: Failure) => void) => vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { geolocation: { getCurrentPosition: vi.fn(ask) } }));
const found: Parameters<typeof locate>[0] = (ok) => ok({ coords: { latitude: -12.12, longitude: -77.03, accuracy: 8 } });

describe('sending my location from the web (José 17/12)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows where I am and hands it to the queue, closing at once (José 18/12: offline too)', async () => {
    locate(found);
    const onSend = vi.fn(async () => undefined);
    const onClose = vi.fn();
    render(<ShareLocationDialog onSend={onSend} onClose={onClose} />);
    expect(screen.getByTestId('estado-ubicacion').textContent).toContain('Precisión 8 m');
    fireEvent.click(screen.getByTestId('btn-enviar-ubicacion'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSend).toHaveBeenCalledWith({ lat: -12.12, lng: -77.03, accuracy: 8 });
  });

  it('without permission it says what to do, and asks again', () => {
    let allowed = false;
    locate((ok, failed) => (allowed ? found(ok, failed) : failed({ code: 1, PERMISSION_DENIED: 1 })));
    render(<ShareLocationDialog onSend={vi.fn(async () => undefined)} onClose={vi.fn()} />);
    expect(screen.getByTestId('estado-ubicacion').textContent).toContain('Permite la ubicación');
    allowed = true;
    fireEvent.click(screen.getByTestId('btn-reintentar-ubicacion'));
    expect(screen.getByTestId('btn-enviar-ubicacion')).toBeTruthy();
  });
});
