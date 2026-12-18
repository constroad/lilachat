import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OutboxItem } from '@lilachat/shared';

const client = vi.hoisted(() => ({
  sendQueuedSticker: vi.fn(),
  sendQueuedGif: vi.fn(),
  shareContact: vi.fn(),
  reenviarMensajeA: vi.fn(),
}));
vi.mock('../api/client', () => client);
vi.mock('../auth/credentialStore', () => ({ loadCredential: vi.fn(async () => ({ jwt: 'jwt' })) }));
vi.mock('./location/sendQueuedLocation', () => ({ sendQueuedLocation: vi.fn(async () => ({ status: 'sent', seq: 1 })) }));
const { sendQueuedHttp } = await import('./sendQueuedHttp');

const item = (extra: Partial<OutboxItem>): OutboxItem => ({ clientKey: 'k1', chatId: 'c1', kind: 'sticker', queuedAt: '2026-12-18T15:00:00.000Z', attempts: 0, ...extra });

describe('the messages the APK queue sends over HTTP (José 18/12)', () => {
  beforeEach(() => Object.values(client).forEach((mock) => mock.mockReset()));

  it('a sticker and a GIF carry their key, reply and thread', async () => {
    client.sendQueuedSticker.mockResolvedValue({ ok: true, data: { message: { seq: 5 }, duplicate: false } });
    expect(await sendQueuedHttp(item({ stickerId: 's9', replyToSeq: 3, hiloDe: 2, enElChat: false }))).toEqual({ status: 'sent', seq: 5 });
    expect(client.sendQueuedSticker).toHaveBeenCalledWith('jwt', 'c1', { stickerId: 's9', clientKey: 'k1', replyToSeq: 3, hiloDe: 2, enElChat: false });
    client.sendQueuedGif.mockResolvedValue({ ok: true, data: { message: { seq: 6 }, duplicate: true } });
    expect(await sendQueuedHttp(item({ kind: 'gif', gifId: 'g1' }))).toEqual({ status: 'duplicate', seq: 6 });
    expect(client.sendQueuedGif).toHaveBeenCalledWith('jwt', 'c1', { gifId: 'g1', clientKey: 'k1' });
  });

  it('a contact and a forward confirm with no seq: the card comes through msg.new', async () => {
    client.shareContact.mockResolvedValue({ ok: true, data: { duplicate: false } });
    expect(await sendQueuedHttp(item({ kind: 'contact', contact: { name: 'Carla', phone: '+51999' } }))).toEqual({ status: 'sent', seq: 0 });
    expect(client.shareContact).toHaveBeenCalledWith('jwt', 'c1', { name: 'Carla', phone: '+51999', clientKey: 'k1' });
    client.reenviarMensajeA.mockResolvedValue({ ok: true, data: { message: {}, duplicate: false } });
    await sendQueuedHttp(item({ kind: 'forward', forward: { from: 'c0', seq: 4 } }));
    expect(client.reenviarMensajeA).toHaveBeenCalledWith('jwt', 'c1', { desde: 'c0', seq: 4, clientKey: 'k1' });
  });

  it('no network waits, a 409 confirms and a refusal fails', async () => {
    client.shareContact.mockResolvedValue({ ok: false, status: 'network' });
    expect(await sendQueuedHttp(item({ kind: 'contact', contact: { name: 'C', phone: '1' } }))).toEqual({ status: 'unreachable' });
    client.shareContact.mockResolvedValue({ ok: false, status: 409 });
    expect((await sendQueuedHttp(item({ kind: 'contact', contact: { name: 'C', phone: '1' } }))).status).toBe('duplicate');
    client.shareContact.mockResolvedValue({ ok: false, status: 400, message: 'No.' });
    expect(await sendQueuedHttp(item({ kind: 'contact', contact: { name: 'C', phone: '1' } }))).toEqual({ status: 'rejected', httpStatus: 400, message: 'No.' });
  });
});
