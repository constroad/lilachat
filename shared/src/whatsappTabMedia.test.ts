import { describe, expect, it } from 'vitest';
import { whatsappEntryMedia, whatsappGroupPicture, whatsappTabGallery, whatsappViewableOf, type WhatsappMediaSource } from './whatsappTabMedia.js';
import type { WhatsappGroupMessage } from './clientWhatsapp.js';

const at = '2026-12-29T15:00:00.000Z';
const photo = (seq: number, extra: Partial<NonNullable<WhatsappMediaSource['media']>> = {}): WhatsappMediaSource => ({ seq, media: { url: `https://lilachat.constroad.com/media/${seq}.jpg`, thumbUrl: `https://lilachat.constroad.com/media/${seq}-t.jpg`, mime: 'image/jpeg', width: 1200, height: 1600, ...extra } });
const lookupOf = (...sources: WhatsappMediaSource[]) => new Map(sources.map((one) => [one.seq, one]));
const entry = (files: { seq: number; kind: string; file?: number; thumbUrl?: string }[], id = 'w1') => ({ id, by: 'J zamora', at, files });

describe('whatsappEntryMedia (José 29/12: the photos Obrix sent showed as 110 px thumbnails that did not open)', () => {
  it('a sent photo comes out whole, from the chat’s own message, with its shape', () => {
    // Act
    const media = whatsappEntryMedia(entry([{ seq: 7, kind: 'image' }]), lookupOf(photo(7)));
    // Assert
    expect(media.pictures).toEqual([{ key: 'w1-0', kind: 'image', url: 'https://lilachat.constroad.com/media/7.jpg', thumbUrl: 'https://lilachat.constroad.com/media/7-t.jpg', mime: 'image/jpeg', width: 1200, height: 1600, name: 'J zamora', when: at }]);
    expect(media.others).toEqual([]);
  });

  it('a bot’s photo opens its own file, and keeps the picture the log saved', () => {
    // Arrange
    const bot: WhatsappMediaSource = { seq: 9, files: [{ url: 'https://x/a.jpg', mime: 'image/jpeg' }, { url: 'https://x/b.mp4', mime: 'video/mp4', thumbUrl: 'https://x/b.jpg' }] };
    // Act
    const media = whatsappEntryMedia(entry([{ seq: 9, kind: 'video', file: 1, thumbUrl: 'https://x/b-log.jpg' }]), lookupOf(bot));
    // Assert
    expect(media.pictures[0]).toMatchObject({ kind: 'video', url: 'https://x/b.mp4', thumbUrl: 'https://x/b-log.jpg', mime: 'video/mp4' });
  });

  it('a bot’s photo whose message is not loaded still shows and opens its saved picture', () => {
    // Act
    const media = whatsappEntryMedia(entry([{ seq: 9, kind: 'image', file: 0, thumbUrl: 'https://x/a-log.jpg' }]), lookupOf());
    // Assert
    expect(media.pictures[0]).toMatchObject({ url: 'https://x/a-log.jpg', mime: 'image/jpeg' });
  });

  it('a document, or a photo the tab has nothing of, stays as a small tile', () => {
    // Arrange
    const pdf: WhatsappMediaSource = { seq: 3, media: { url: 'https://x/a.pdf', mime: 'application/pdf' } };
    // Act
    const media = whatsappEntryMedia(entry([{ seq: 3, kind: 'file' }, { seq: 4, kind: 'image' }, { seq: 7, kind: 'image' }]), lookupOf(pdf, photo(7)));
    // Assert
    expect(media.pictures.map((one) => one.key)).toEqual(['w1-2']);
    expect(media.others.map((one) => one.seq)).toEqual([3, 4]);
  });
});

describe('whatsappGroupPicture', () => {
  const message = (extra: Partial<WhatsappGroupMessage>): WhatsappGroupMessage => ({ id: 'g1', group: 'Obra', at, author: 'Ana', kind: 'image', media: { url: 'https://x/g.jpg', mime: 'image/jpeg', width: 800, height: 600 }, ...extra });

  it('a photo or video of the group comes out whole, a missing mime taken from its kind', () => {
    // Act / Assert
    expect(whatsappGroupPicture(message({}))).toMatchObject({ key: 'g1', url: 'https://x/g.jpg', width: 800, height: 600, name: 'Ana' });
    expect(whatsappGroupPicture(message({ kind: 'video', media: { url: 'https://x/v', mime: 'application/octet-stream' } }))).toMatchObject({ kind: 'video', mime: 'video/mp4' });
  });

  it('a document, a voice note or a photo without its file is no picture', () => {
    // Act / Assert
    expect(whatsappGroupPicture(message({ kind: 'file', media: { url: 'https://x/a.pdf', mime: 'application/pdf' } }))).toBeNull();
    expect(whatsappGroupPicture(message({ kind: 'audio' }))).toBeNull();
    expect(whatsappGroupPicture(message({ media: { mime: 'image/jpeg' } }))).toBeNull();
  });
});

describe('whatsappTabGallery', () => {
  it('lists every photo and video of the tab in its order, so the viewer swipes across all of them', () => {
    // Arrange
    const group: WhatsappGroupMessage = { id: 'g1', group: 'Obra', at, author: 'Ana', kind: 'image', media: { url: 'https://x/g.jpg', mime: 'image/jpeg' } };
    const timeline = [{ side: 'mine' as const, at, entry: entry([{ seq: 7, kind: 'image' }, { seq: 8, kind: 'image' }]) }, { side: 'group' as const, at, message: group }];
    // Act
    const gallery = whatsappTabGallery(timeline, lookupOf(photo(7), photo(8)));
    // Assert
    expect(gallery.map((one) => one.key)).toEqual(['w1-0', 'w1-1', 'g1']);
    expect(whatsappViewableOf(gallery[2]!)).toEqual({ url: 'https://x/g.jpg', name: 'Ana', mime: 'image/jpeg', when: at });
  });
});
