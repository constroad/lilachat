import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OutboxItem } from '@lilachat/shared';
import { sendQueuedByHttp } from './sendQueuedByHttp';

const item = (extra: Partial<OutboxItem>): OutboxItem => ({ clientKey: 'k1', chatId: 'c1', kind: 'sticker', queuedAt: '2026-12-18T15:00:00.000Z', attempts: 0, ...extra });
const answer = (status: number, body: unknown = {}) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('what the web queue sends over HTTP (José 18/12)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('each kind goes to its route with its clientKey and its reply and thread', async () => {
    const fetchMock = answer(201, { message: { seq: 12 }, duplicate: false });
    vi.stubGlobal('fetch', fetchMock);
    const sticker = await sendQueuedByHttp('jwt', item({ stickerId: 'st9', replyToSeq: 4, hiloDe: 2, enElChat: true }));
    expect(sticker).toEqual({ status: 'sent', seq: 12 });
    const [url, request] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/chats/c1/stickers');
    expect(JSON.parse(request.body)).toEqual({ stickerId: 'st9', clientKey: 'k1', replyToSeq: 4, hiloDe: 2, enElChat: true });
    await sendQueuedByHttp('jwt', item({ kind: 'gif', gifId: 'g1' }));
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/gifs/send');
    await sendQueuedByHttp('jwt', item({ kind: 'forward', forward: { from: 'c0', seq: 5 } }));
    expect(JSON.parse(fetchMock.mock.calls[2]![1].body)).toEqual({ desde: 'c0', seq: 5, clientKey: 'k1' });
    await sendQueuedByHttp('jwt', item({ kind: 'location', location: { lat: 1, lng: 2 } }));
    expect(fetchMock.mock.calls[3]![0]).toBe('/api/chats/c1/locations');
  });

  it('no network waits, a 409 or a duplicate confirm, a 400 fails, a 503 waits', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await sendQueuedByHttp('jwt', item({ stickerId: 's' }))).toEqual({ status: 'unreachable' });
    vi.stubGlobal('fetch', answer(409));
    expect((await sendQueuedByHttp('jwt', item({ stickerId: 's' }))).status).toBe('duplicate');
    vi.stubGlobal('fetch', answer(200, { message: { seq: 3 }, duplicate: true }));
    expect(await sendQueuedByHttp('jwt', item({ stickerId: 's' }))).toEqual({ status: 'duplicate', seq: 3 });
    vi.stubGlobal('fetch', answer(400, { message: 'No.' }));
    expect(await sendQueuedByHttp('jwt', item({ stickerId: 's' }))).toEqual({ status: 'rejected', httpStatus: 400, message: 'No.' });
    vi.stubGlobal('fetch', answer(503));
    expect((await sendQueuedByHttp('jwt', item({ stickerId: 's' }))).status).toBe('rejected');
  });
});
