import { describe, expect, it } from 'vitest';
import type { MediaLibraryItem } from './mediaLibrary.js';
import { albumFilesOf, appendSharedPage, isNearEnd, NEAR_END_PX, sharedItemAsMessage, sharedItemKey, sharedLinks, withSharedMessages } from './chatShared.js';

/**
 * José 12/12: the Media tab of a chat or channel showed only some photos and videos, not all of them like
 * WhatsApp or Telegram. The tab drew only what the conversation had loaded; now it pages from the server.
 */
const item = (seq: number, extra: Partial<MediaLibraryItem> = {}): MediaLibraryItem => ({
  chatId: '6b1d12c08ccaae54d8342ce1',
  seq,
  at: new Date(Date.UTC(2026, 11, 1, 12, seq)).toISOString(),
  senderId: '6b1d12c08ccaae54d8342ce2',
  kind: 'image',
  chat: { kind: 'group', name: 'planta' },
  media: { url: `https://lilachat.constroad.com/media/${seq}.jpg`, thumbUrl: `https://lilachat.constroad.com/media/${seq}-t.jpg`, mime: 'image/jpeg' },
  ...extra,
});

describe('sharedItemAsMessage', () => {
  it('keeps what the viewer and the PDF reader need: seq, author, time, kind and the file', () => {
    expect(sharedItemAsMessage(item(7))).toEqual({ seq: 7, chatId: '6b1d12c08ccaae54d8342ce1', senderId: '6b1d12c08ccaae54d8342ce2', at: item(7).at, kind: 'image', media: item(7).media });
  });
});

describe('appendSharedPage', () => {
  it('adds the next page after the ones already shown', () => {
    expect(appendSharedPage([item(9), item(8)], [item(7), item(6)]).map((one) => one.seq)).toEqual([9, 8, 7, 6]);
  });

  it('a photo that arrived twice (a page asked again) is drawn once', () => {
    expect(appendSharedPage([item(9), item(8)], [item(8), item(7)]).map((one) => one.seq)).toEqual([9, 8, 7]);
  });
});

describe('albums of an app (Inframaq, 12/12)', () => {
  it('each photo of an album is its own tile: same message, another file', () => {
    expect(appendSharedPage([item(9, { fileIndex: 0 })], [item(9, { fileIndex: 1 }), item(9, { fileIndex: 0 })]).map(sharedItemKey)).toEqual(['9:0', '9:1']);
  });

  it('opens in the file viewer, with the album photos of the tab around it; a person\'s photo stays for the chat viewer', () => {
    const video = item(9, { fileIndex: 1, kind: 'video', media: { url: 'https://lila.constroad.com/u3.mp4', mime: 'video/mp4', fileName: 'Carga' } });
    expect(albumFilesOf([item(10), item(9, { fileIndex: 0 }), video]).map((file) => file.url)).toEqual([item(9).media!.url, 'https://lila.constroad.com/u3.mp4']);
    expect(albumFilesOf([video])[0]).toMatchObject({ mime: 'video/mp4', name: 'Carga' });
  });
});

describe('withSharedMessages', () => {
  const loaded = [{ seq: 40, at: 'x', source: 'chat' }, { seq: 41, at: 'y', source: 'chat' }];

  it('nothing from the tab leaves the chat as it was (same list, so memos hold)', () => {
    expect(withSharedMessages(loaded, [])).toBe(loaded);
  });

  it('adds what the chat had not loaded, in the order of the conversation', () => {
    const merged = withSharedMessages(loaded, [{ seq: 41, at: 'y', source: 'tab' }, { seq: 3, at: 'z', source: 'tab' }]);
    expect(merged.map((one) => one.seq)).toEqual([3, 40, 41]);
  });

  it('a message both have keeps the chat copy: it is the live one (reactions, deleted)', () => {
    const merged = withSharedMessages(loaded, [{ seq: 41, at: 'y', source: 'tab' }]);
    expect(merged.find((one) => one.seq === 41)).toMatchObject({ source: 'chat' });
  });
});

describe('sharedLinks', () => {
  it('a link item becomes its row; a text without one is skipped', () => {
    expect(sharedLinks([item(5, { kind: 'text', link: 'https://constroad.com/obra', media: undefined }), item(4, { kind: 'text', media: undefined })])).toEqual([{ seq: 5, url: 'https://constroad.com/obra' }]);
  });
});

describe('isNearEnd', () => {
  it('asks the next page before the bottom is reached', () => {
    expect(isNearEnd({ offsetY: 1000, viewHeight: 800, contentHeight: 1800 + NEAR_END_PX - 1 })).toBe(true);
  });

  it('far from the bottom, it waits', () => {
    expect(isNearEnd({ offsetY: 0, viewHeight: 800, contentHeight: 4000 })).toBe(false);
  });
});
