import { describe, expect, it } from 'vitest';
import { botFileCaption, botFileForwardable, botFileKind, whatsappBotFileRetry, whatsappRetryOf, whatsappRetrySeqs, whatsappSendRequestOf, WHATSAPP_CAPTION_MAX } from './index.js';

/** José 25/12: «cuando toque una foto que salga en opciones el CTA de enviar a WhatsApp con mensaje para editar por foto». */
const GROUP = '120363000000000001@g.us';
const PHOTO = { url: 'https://lila.constroad.com/files/c/drive/foto-1.jpg', thumbUrl: 'https://lila.constroad.com/files/c/drive/foto-1-t.jpg', mime: 'image/jpeg', name: 'foto-1.jpg' };
const VIDEO = { url: 'https://lila.constroad.com/files/c/drive/video-2.mp4', thumbUrl: 'https://lila.constroad.com/files/c/drive/video-2.jpg', mime: 'video/mp4', name: 'video-2.mp4' };

describe('a bot photo or video in the send request', () => {
  it('names one photo of one bot message by its place', () => {
    // Act
    const parsed = whatsappSendRequestOf({ seqs: [7], answer: 'send', groupKey: GROUP, file: 1, message: 'Fisura' });
    // Assert
    expect(parsed).toEqual({ seqs: [7], answer: 'send', groupKey: GROUP, file: 1, message: 'Fisura' });
  });

  it('refuses a place with several messages, without a send, or that is not a place', () => {
    // Assert
    expect(whatsappSendRequestOf({ seqs: [7, 8], answer: 'send', groupKey: GROUP, file: 0 })).toBeNull();
    expect(whatsappSendRequestOf({ seqs: [7], answer: 'later', file: 0 })).toBeNull();
    expect(whatsappSendRequestOf({ seqs: [7], answer: 'send', groupKey: GROUP, file: -1 })).toBeNull();
    expect(whatsappSendRequestOf({ seqs: [7], answer: 'send', groupKey: GROUP, file: 1.5 })).toBeNull();
    expect(whatsappSendRequestOf({ seqs: [7], answer: 'send', groupKey: GROUP, file: '0' })).toBeNull();
    expect(whatsappSendRequestOf({ seqs: [7], answer: 'send', groupKey: GROUP, file: 20 })).toBeNull();
  });

  it('without a place it is the send of people photos it always was', () => {
    // Assert
    expect(whatsappSendRequestOf({ seqs: [7, 8], answer: 'send', groupKey: GROUP })).toEqual({ seqs: [7, 8], answer: 'send', groupKey: GROUP });
  });
});

describe('which bot file can go', () => {
  it('a photo or a video at that place', () => {
    // Assert
    expect(botFileForwardable([PHOTO, VIDEO], 0)).toEqual(PHOTO);
    expect(botFileForwardable([PHOTO, VIDEO], 1)).toEqual(VIDEO);
  });

  it('nothing past the end, without files, or another kind of file', () => {
    // Assert
    expect(botFileForwardable([PHOTO], 1)).toBeNull();
    expect(botFileForwardable(undefined, 0)).toBeNull();
    expect(botFileForwardable([{ ...PHOTO, mime: 'image/svg+xml' }], 0)).toBeNull();
    expect(botFileForwardable([{ ...PHOTO, mime: 'application/pdf' }], 0)).toBeNull();
  });

  it('says whether it is a photo or a video', () => {
    // Assert
    expect(botFileKind(PHOTO)).toBe('image');
    expect(botFileKind(VIDEO)).toBe('video');
  });
});

describe('the message a bot photo starts with', () => {
  it('the observation and its place, to edit per photo', () => {
    // Arrange
    const card = { kicker: 'OBSERVACIÓN', title: 'Fisura en la losa', fields: [{ label: 'Servicio', value: 'Recapeo' }, { label: 'Ubicación', value: 'Eje 3, tramo 2' }] };
    // Act
    const caption = botFileCaption(card);
    // Assert
    expect(caption).toBe('Fisura en la losa\nUbicación: Eje 3, tramo 2');
  });

  it('only the title without a place; nothing without a card', () => {
    // Assert
    expect(botFileCaption({ title: 'Fisura', fields: [] })).toBe('Fisura');
    expect(botFileCaption(null)).toBe('');
    expect(botFileCaption(undefined)).toBe('');
  });

  it('never longer than WhatsApp takes', () => {
    // Act
    const caption = botFileCaption({ title: 'x'.repeat(2000), fields: [] });
    // Assert
    expect(caption).toHaveLength(WHATSAPP_CAPTION_MAX);
  });
});

describe('«Enviar de nuevo» of a bot photo or video that failed (José 25/12: seq 431 stayed failed)', () => {
  const OWN = { key: '120363000000000002@g.us', group: { id: '120363000000000002@g.us', name: 'Aucallama · cliente' }, serviceId: 'srv-320', label: 'Aucallama' };
  const CLIENT = { key: GROUP, group: { id: GROUP, name: 'Recapeo · Constroad' }, label: 'Grupo del cliente' };
  const choices = [OWN, CLIENT];
  const failed = { kind: 'files', status: 'failed', text: 'Material suelto\nUbicación: Eje 3', files: [{ seq: 431, file: 1 }], group: OWN.group.name, groupKey: OWN.key, at: '2026-12-25T21:28:00.000Z' };

  it('resends that place of that message, with its message, to the same group and service', () => {
    // Act
    const body = whatsappBotFileRetry(failed, [failed], choices);
    // Assert
    expect(body).toEqual({ seqs: [431], answer: 'send', groupKey: OWN.key, serviceId: 'srv-320', message: 'Material suelto\nUbicación: Eje 3', file: 1 });
    expect(whatsappSendRequestOf(body)).toEqual(body);
  });

  it('finds the group by its name when the server sends no key', () => {
    // Arrange
    const { groupKey: _key, ...old } = failed;
    // Act
    const body = whatsappBotFileRetry({ ...old, group: CLIENT.group.name, text: '' }, [], choices);
    // Assert
    expect(body).toEqual({ seqs: [431], answer: 'send', groupKey: GROUP, file: 1 });
  });

  it('nothing once that place went or is going (its `whatsappFiles` mark is a later line of the log)', () => {
    // Arrange
    const again = (status: string, file = 1) => ({ ...failed, status, files: [{ seq: 431, file }], at: '2026-12-25T21:40:00.000Z' });
    // Act + Assert
    expect(whatsappBotFileRetry(failed, [failed, again('sent')], choices)).toBeNull();
    expect(whatsappBotFileRetry(failed, [failed, again('sending')], choices)).toBeNull();
    expect(whatsappBotFileRetry(failed, [failed, again('failed')], choices)).not.toBeNull();
    expect(whatsappBotFileRetry(failed, [failed, again('sent', 0)], choices)).not.toBeNull();
  });

  it('nothing for a send that went, a person\'s photos, a text or a group no longer the client\'s', () => {
    expect(whatsappBotFileRetry({ ...failed, status: 'sent' }, [], choices)).toBeNull();
    expect(whatsappBotFileRetry({ ...failed, files: [{ seq: 431 }] }, [], choices)).toBeNull();
    expect(whatsappBotFileRetry({ ...failed, kind: 'text', files: [] }, [], choices)).toBeNull();
    expect(whatsappBotFileRetry({ ...failed, groupKey: '120363000000000099@g.us' }, [], choices)).toBeNull();
    expect(whatsappBotFileRetry({ ...failed, groupKey: undefined, group: 'Otro grupo' }, [], choices)).toBeNull();
  });

  it('the person path never offers a bot file: it has no photo of its own in the chat', () => {
    expect(whatsappRetrySeqs(failed, [])).toEqual([]);
  });
});

describe('whatsappRetryOf: the one rule of «Enviar de nuevo» for web and APK', () => {
  const CLIENT = { key: GROUP, group: { id: GROUP, name: 'Recapeo · Constroad' }, label: 'Grupo del cliente' };
  const bot = { kind: 'files', status: 'failed', files: [{ seq: 431, file: 0 }], group: CLIENT.group.name, groupKey: GROUP };
  const person = { kind: 'files', status: 'failed', files: [{ seq: 3 }, { seq: 4 }], group: CLIENT.group.name, groupKey: GROUP };

  it('a bot photo posts its send again; a person\'s photos open the sheet with what did not go', () => {
    // Act
    const view = { log: [bot, person], choices: [CLIENT], marks: [{ seq: 4, status: 'sent' as const }] };
    // Assert
    expect(whatsappRetryOf(bot, view)).toEqual({ kind: 'post', body: { seqs: [431], answer: 'send', groupKey: GROUP, file: 0 } });
    expect(whatsappRetryOf(person, view)).toEqual({ kind: 'sheet', seqs: [3] });
  });

  it('nothing when all of it went', () => {
    // Arrange
    const went = { ...bot, status: 'sent' };
    // Act + Assert
    expect(whatsappRetryOf(bot, { log: [bot, went], choices: [CLIENT], marks: [] })).toBeNull();
    expect(whatsappRetryOf(person, { log: [], choices: [CLIENT], marks: [3, 4].map((seq) => ({ seq, status: 'sent' as const })) })).toBeNull();
  });
});
