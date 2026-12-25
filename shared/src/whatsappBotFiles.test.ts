import { describe, expect, it } from 'vitest';
import { botFileCaption, botFileForwardable, botFileKind, whatsappSendRequestOf, WHATSAPP_CAPTION_MAX } from './index.js';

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
