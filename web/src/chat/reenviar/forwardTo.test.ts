import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccionesDeSync } from '../useAccionesSobreMensajes';
import type { MensajeEnPantalla } from '../types';

const apiMock = vi.hoisted(() => vi.fn());
vi.mock('../../api', () => ({ api: apiMock }));
const queueMock = vi.hoisted(() => vi.fn());
vi.mock('../../local/queueDoor', () => ({ queueOutbox: queueMock }));
const { forwardedNotice, forwardTo } = await import('./forwardTo');

const message = (seq: number) => ({ chatId: 'origen', seq, clientKey: `k${seq}` }) as MensajeEnPantalla;
const syncWith = () => ({ enviarTexto: vi.fn(async () => undefined) }) as unknown as AccionesDeSync;
// José 18/12: a forward goes into the send queue (by reference), so it waits without signal.
const forwarded = () => queueMock.mock.calls.map(([item]) => `/chats/${item.chatId}/reenviar#${item.forward.seq}`);

describe('forwardTo', () => {
  beforeEach(() => {
    apiMock.mockReset();
    queueMock.mockReset();
    queueMock.mockResolvedValue(true);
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

  it('stops when the queue is not open yet and says so', async () => {
    queueMock.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const sync = syncWith();
    const reason = await forwardTo({ jwt: 'j', targets: ['a'], originals: [message(1), message(2), message(3)], note: 'nota', sync });
    expect(reason).toBe('Todavía se está abriendo el chat. Inténtalo de nuevo.');
    expect(forwarded()).toHaveLength(2);
    expect(sync.enviarTexto).not.toHaveBeenCalled();
  });

  it('says how many went where', () => {
    expect(forwardedNotice(1, 1)).toBe('Reenviado');
    expect(forwardedNotice(3, 1)).toBe('3 mensajes reenviados');
    expect(forwardedNotice(1, 2)).toBe('Reenviado a 2 chats');
  });
});
