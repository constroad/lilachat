import { describe, expect, it, vi } from 'vitest';
import { failedReplyOf, isThreadMediaReply, threadCanPaste, threadSendToGroup, pendingOfThread, replyRowOf, threadBotContentOf, threadPhotoMessages, threadUploadTarget } from './threadReply';
import type { ChatMessage } from './useChat';

const sent = (seq: number) => ({ seq });
const pending = { seq: 7, pending: true };

describe('replyRowOf', () => {
  it('finds the reply in the rows as they are now', () => {
    expect(replyRowOf([sent(1), sent(2), sent(3)], 3)).toBe(2);
  });

  it('a reply that left the list has no row: the late scroll asks for nothing (index 6 of 0 to 5, 06/11)', () => {
    // Arrange: seven rows when the thread opened, six when the second pass runs.
    const rows = [1, 2, 3, 4, 5, 6].map(sent);
    // Act and assert
    expect(replyRowOf(rows, 7)).toBe(-1);
  });

  it('a reply still sending is not the one a notice points to', () => {
    expect(replyRowOf([sent(1), pending], 7)).toBe(-1);
  });

  it('with no reply asked there is nothing to find', () => {
    expect(replyRowOf([sent(1)], undefined)).toBe(-1);
  });
});

/** José 13/11: a photo sent as a reply in the thread was drawn as text, and a tap opened nothing. */
describe('threadPhotoMessages', () => {
  const root = { seq: 10, pending: false as const };

  it('the viewer swipes through the root and then the replies, in order', () => {
    // Arrange
    const replies = [{ seq: 11, pending: false as const }, { seq: 12, pending: false as const }];
    // Act
    const messages = threadPhotoMessages(root, replies);
    // Assert
    expect(messages.map((message) => message.seq)).toEqual([10, 11, 12]);
  });

  it('a reply still sending is not in the viewer: it has no seq to open', () => {
    expect(threadPhotoMessages(root, [{ clientKey: 'k1', pending: true as const }]).map((message) => message.seq)).toEqual([10]);
  });

  it('with the root not loaded yet, only the replies', () => {
    expect(threadPhotoMessages(null, [{ seq: 11, pending: false as const }]).map((message) => message.seq)).toEqual([11]);
  });
});

describe('isThreadMediaReply', () => {
  const reply = (fields: Partial<ChatMessage>) => ({ seq: 11, chatId: 'c1', senderId: 'u1', clientKey: 'k11', at: '2026-11-13T21:00:00Z', kind: 'text', ...fields }) as ChatMessage;
  const photo = { mediaId: '6af7b7a5fd904a3272db4eb3', url: 'https://lila.constroad.com/m/1.jpg', thumbUrl: 'https://lila.constroad.com/m/1.thumb.jpg', mime: 'image/jpeg' };

  it('a photo sent as a reply draws as media, not as text', () => {
    expect(isThreadMediaReply(reply({ kind: 'image', media: photo }))).toBe(true);
  });

  it('a voice note or a file also draws as media', () => {
    expect(isThreadMediaReply(reply({ kind: 'audio', media: { mediaId: '6af7b7a5fd904a3272db4eb4', url: 'https://lila.constroad.com/m/2.m4a', mime: 'audio/mp4' } }))).toBe(true);
  });

  it('a sticker keeps its own drawing', () => {
    expect(isThreadMediaReply(reply({ kind: 'sticker', media: photo }))).toBe(false);
  });

  it('a deleted photo reads as a deleted message', () => {
    expect(isThreadMediaReply(reply({ kind: 'image', media: photo, deletedAt: '2026-11-13T21:05:00Z' }))).toBe(false);
  });

  it('a text reply and one still sending stay in the text bubble', () => {
    expect(isThreadMediaReply(reply({ body: 'Listo' }))).toBe(false);
    expect(isThreadMediaReply({ clientKey: 'k12', queuedAt: '2026-11-13T21:00:00Z', pending: true } as never)).toBe(false);
  });
});

/**
 * José 28/11 (APK, «Hilo · # planta»): a bot's album and progress card in a thread read «4 fotos y 1 video» and
 * «Avance del pedido». 3d0af72a (25/11) moved space threads from the flat rows (which drew the card) to the
 * bubble, which only drew `body`. The payload is the one Inframaq stored on 28/11 09:01Z.
 */
describe('threadBotContentOf', () => {
  const photo = (index: number) => ({ url: `https://media.test/${index}.jpg`, thumbUrl: `https://media.test/${index}-t.jpg`, mime: 'image/jpeg' });
  const albumReply = {
    seq: 41, kind: 'text', hiloDe: 40, body: '4 fotos y 1 video',
    files: [photo(1), photo(2), photo(3), photo(4), { url: 'https://media.test/5.mp4', mime: 'video/mp4' }],
  } as unknown as ChatMessage;
  const progressReply = {
    seq: 42, kind: 'text', hiloDe: 40, body: 'Avance del pedido',
    card: { kicker: 'DESPACHO', title: 'Avance del pedido', fields: [], blocks: [{ type: 'progress', value: 15, max: 60, label: 'm³ despachados', tone: 'ok' }] },
  } as unknown as ChatMessage;

  it('a bot album in a thread is its album, not the summary text', () => {
    expect(threadBotContentOf(albumReply)).toEqual({ files: (albumReply as { files: unknown }).files });
  });

  it('a bot progress card in a thread is its card, even with no fields', () => {
    expect(threadBotContentOf(progressReply)).toEqual({ card: (progressReply as { card: unknown }).card });
  });

  it('a field observation draws its card and then the photos and videos it carries (José 25/12)', () => {
    // Arrange
    const observation = { ...progressReply, card: { kicker: 'OBSERVACIÓN', title: 'Fisura en la losa', fields: [] }, files: (albumReply as { files: unknown }).files } as unknown as ChatMessage;
    // Act
    const content = threadBotContentOf(observation);
    // Assert
    expect(content).toEqual({ card: (observation as { card: unknown }).card, files: (albumReply as { files: unknown }).files });
  });

  it('plain text, a pending reply or a deleted card stay a text bubble', () => {
    expect(threadBotContentOf({ seq: 43, kind: 'text', body: 'hola' } as unknown as ChatMessage)).toBeNull();
    expect(threadBotContentOf({ ...progressReply, deletedAt: '2026-11-28T09:02:00Z' } as unknown as ChatMessage)).toBeNull();
    expect(threadBotContentOf({ clientKey: 'k', pending: true, body: 'x' } as unknown as ChatMessage)).toBeNull();
  });
});

/** José 25/12: «desde un hilo también podemos enviar al grupo de WhatsApp como lo hacemos desde el chat principal?» */
describe('threadSendToGroup', () => {
  const photoReply = { seq: 41, kind: 'image', hiloDe: 40, media: { mediaId: 'm41', mime: 'image/jpeg', url: 'https://media.test/41.jpg' } } as unknown as ChatMessage;

  it('a photo, video or document of the thread offers it, with its own seq', () => {
    // Arrange
    const send = vi.fn();
    // Act
    const action = threadSendToGroup(photoReply, send);
    action?.();
    // Assert
    expect(send).toHaveBeenCalledWith([41]);
  });

  it('not without the channel\'s action (not an admin, no group), nor on a text, a bot\'s file or a pending reply', () => {
    const send = vi.fn();
    expect(threadSendToGroup(photoReply, undefined)).toBeUndefined();
    expect(threadSendToGroup({ seq: 42, kind: 'text', body: 'hola' } as unknown as ChatMessage, send)).toBeUndefined();
    expect(threadSendToGroup({ ...photoReply, bot: true } as unknown as ChatMessage, send)).toBeUndefined();
    expect(threadSendToGroup({ clientKey: 'k', pending: true, kind: 'image' } as never, send)).toBeUndefined();
    expect(threadSendToGroup(null, send)).toBeUndefined();
  });
});

/** José 06/12: «en un hilo no puedo adjuntar fotos, videos ni archivos». A file from the thread answers the thread. */
describe('threadUploadTarget', () => {
  it('a file attached in a thread goes to that thread only', () => {
    expect(threadUploadTarget(40, false)).toEqual({ hiloDe: 40 });
  });

  it('with «También enviar al chat» it also shows in the chat', () => {
    expect(threadUploadTarget(40, true)).toEqual({ hiloDe: 40, enElChat: true });
  });
});

describe('pendingOfThread', () => {
  const text = { clientKey: 'text-1', hiloDe: 40 };
  const photo = { clientKey: 'photo-1', hiloDe: 40, mediaUri: 'file:///cola/a.jpg' };
  const otherThread = { clientKey: 'photo-2', hiloDe: 41, mediaUri: 'file:///cola/b.jpg' };
  const chatOnly = { clientKey: 'photo-3', mediaUri: 'file:///cola/c.jpg' };

  it('the open thread shows its pending text and its files on their way, nothing from the chat or other threads', () => {
    // Act
    const rows = pendingOfThread([text, photo, otherThread, chatOnly], 40, new Set());
    // Assert
    expect(rows.map((row) => row.clientKey)).toEqual(['text-1', 'photo-1']);
  });

  it('a file the server already confirmed is not drawn twice', () => {
    expect(pendingOfThread([text, photo], 40, new Set(['photo-1'])).map((row) => row.clientKey)).toEqual(['text-1']);
  });

  it('with no thread open there is nothing pending to show', () => {
    expect(pendingOfThread([text, photo], null, new Set())).toEqual([]);
  });
});

/** José 06/12: a file that failed for good in a thread showed the mark and offered nothing. */
describe('failedReplyOf', () => {
  it('a reply the server refused for good offers the chat\'s retry or discard, with its reason', () => {
    expect(failedReplyOf({ clientKey: 'photo-1', pending: true, fallo: 'Ese archivo pesa 1.2 GB.' })).toEqual({ clientKey: 'photo-1', reason: 'Ese archivo pesa 1.2 GB.' });
  });

  it('a reply still on its way, or one already sent, offers nothing', () => {
    expect(failedReplyOf({ clientKey: 'photo-1', pending: true })).toBeNull();
    const sentReply = { clientKey: 'photo-1', pending: false, seq: 30 };
    expect(failedReplyOf(sentReply)).toBeNull();
  });
});

/** José 06/12: the thread could not paste a copied image; the chat's field offers «Pegar la imagen copiada». */
describe('threadCanPaste', () => {
  it('the reply field of an open thread, with the keyboard, offers the paste', () => {
    expect(threadCanPaste({ focused: true, editing: false, open: true })).toBe(true);
  });

  it('not while editing a reply (an edit is text only), without the keyboard, or with the thread closed', () => {
    expect(threadCanPaste({ focused: true, editing: true, open: true })).toBe(false);
    expect(threadCanPaste({ focused: false, editing: false, open: true })).toBe(false);
    expect(threadCanPaste({ focused: true, editing: false, open: false })).toBe(false);
  });
});
