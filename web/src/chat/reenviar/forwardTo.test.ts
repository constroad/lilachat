import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccionesDeSync } from '../useAccionesSobreMensajes';
import type { MensajeEnPantalla } from '../types';

const apiMock = vi.hoisted(() => vi.fn());
vi.mock('../../api', () => ({ api: apiMock }));
const { forwardedNotice, forwardTo } = await import('./forwardTo');

const message = (seq: number) => ({ chatId: 'origen', seq, clientKey: `k${seq}` }) as MensajeEnPantalla;
const syncWith = () => ({ enviarTexto: vi.fn(async () => undefined) }) as unknown as AccionesDeSync;
const forwarded = () => apiMock.mock.calls.filter(([path]) => String(path).endsWith('/reenviar')).map(([path, options]) => `${path}#${options.body.seq}`);

describe('forwardTo', () => {
  beforeEach(() => {
    apiMock.mockReset();
    apiMock.mockResolvedValue({ ok: true, data: { chatId: 'mio' } });
  });

  it('sends every message to each target in order, then the note', async () => {
    // Arrange
    const sync = syncWith();
    // Act
    const reason = await forwardTo({ jwt: 'j', targets: ['a', 'b'], originals: [message(2), message(5), message(9)], note: 'mira', sync });
    // Assert
    expect(reason).toBeNull();
    expect(forwarded()).toEqual(['/chats/a/reenviar#2', '/chats/a/reenviar#5', '/chats/a/reenviar#9', '/chats/b/reenviar#2', '/chats/b/reenviar#5', '/chats/b/reenviar#9']);
    expect(sync.enviarTexto).toHaveBeenCalledTimes(2);
  });

  it('creates the missing «Tú» first and forwards there', async () => {
    await forwardTo({ jwt: 'j', targets: ['tu-nuevo'], originals: [message(3)], note: '', sync: syncWith() });
    expect(apiMock.mock.calls[0]?.[0]).toBe('/chats');
    expect(forwarded()).toEqual(['/chats/mio/reenviar#3']);
  });

  it('stops at the first refusal and says why', async () => {
    // Arrange
    apiMock.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, message: 'Sin permiso' });
    const sync = syncWith();
    // Act
    const reason = await forwardTo({ jwt: 'j', targets: ['a'], originals: [message(1), message(2), message(3)], note: 'nota', sync });
    // Assert
    expect(reason).toBe('Sin permiso');
    expect(forwarded()).toHaveLength(2);
    expect(sync.enviarTexto).not.toHaveBeenCalled();
  });

  it('says how many went where', () => {
    expect(forwardedNotice(1, 1)).toBe('Reenviado');
    expect(forwardedNotice(3, 1)).toBe('3 mensajes reenviados');
    expect(forwardedNotice(1, 2)).toBe('Reenviado a 2 chats');
  });
});
