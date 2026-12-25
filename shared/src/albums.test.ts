import { describe, expect, it } from 'vitest';
import { albumGrid, botAlbumGrid, albumLayout, isAlbumId, newAlbumId, withAlbumMates } from './albums.js';

const photo = (seq: number, album?: string, extra: Record<string, unknown> = {}) => ({ seq, senderId: 'ana', kind: 'image', media: { album }, ...extra });

describe('albumLayout (pending 12)', () => {
  it('photos in a row with the same album become one card: the first draws it, the rest draw nothing', () => {
    // Arrange
    const rows = [photo(1), photo(2, 'album1'), photo(3, 'album1'), photo(4, 'album1'), photo(5)];
    // Act
    const layout = albumLayout(rows);
    // Assert
    expect(layout.get(2)).toEqual({ role: 'head', seqs: [2, 3, 4] });
    expect(layout.get(3)).toEqual({ role: 'member', head: 2 });
    expect(layout.get(4)).toEqual({ role: 'member', head: 2 });
    expect(layout.has(1)).toBe(false);
    expect(layout.has(5)).toBe(false);
  });

  it('a lone photo of an album is just a photo', () => {
    expect(albumLayout([photo(1, 'album1'), photo(2)]).size).toBe(0);
  });

  it('another message in between splits the album, and another sender too', () => {
    const layout = albumLayout([photo(1, 'album1'), photo(2, 'album1'), { seq: 3, senderId: 'beto', kind: 'text' }, photo(4, 'album1'), photo(5, 'album1', { senderId: 'beto' })]);
    expect(layout.get(1)).toEqual({ role: 'head', seqs: [1, 2] });
    expect(layout.has(4)).toBe(false);
    expect(layout.has(5)).toBe(false);
  });

  it('a deleted photo leaves the album, and videos count', () => {
    const layout = albumLayout([photo(1, 'album1', { deletedAt: 'x' }), photo(2, 'album1', { kind: 'video' }), photo(3, 'album1')]);
    expect(layout.get(2)).toEqual({ role: 'head', seqs: [2, 3] });
  });
});

describe('a WhatsApp group with no shared media.album (agentes posts each photo apart, José 20/11)', () => {
  const waPhoto = (seq: number, at: string, prospect: { name: string; phone?: string }, extra: Record<string, unknown> = {}) => photo(seq, undefined, { at, prospect, ...extra });

  it('consecutive photos from the same real sender in the same minute still become one album', () => {
    const layout = albumLayout([
      waPhoto(1, '2026-11-20T15:32:10.000Z', { name: 'Juan', phone: '51987654321' }),
      waPhoto(2, '2026-11-20T15:32:40.000Z', { name: 'Juan', phone: '51987654321' }),
    ]);
    expect(layout.get(1)).toEqual({ role: 'head', seqs: [1, 2] });
    expect(layout.get(2)).toEqual({ role: 'member', head: 1 });
  });

  it('a different real sender (same bot, different WhatsApp phone) does not share the album', () => {
    const layout = albumLayout([
      waPhoto(1, '2026-11-20T15:32:10.000Z', { name: 'Juan', phone: '51987654321' }),
      waPhoto(2, '2026-11-20T15:32:15.000Z', { name: 'Ana', phone: '51999999999' }),
    ]);
    expect(layout.size).toBe(0);
  });

  it('the same sender but a different minute does not share the album', () => {
    const layout = albumLayout([
      waPhoto(1, '2026-11-20T15:32:59.000Z', { name: 'Juan', phone: '51987654321' }),
      waPhoto(2, '2026-11-20T15:33:01.000Z', { name: 'Juan', phone: '51987654321' }),
    ]);
    expect(layout.size).toBe(0);
  });

  it('a contact with no phone (an @lid WhatsApp id) groups by name instead', () => {
    const layout = albumLayout([
      waPhoto(1, '2026-11-20T15:32:10.000Z', { name: 'Juan' }),
      waPhoto(2, '2026-11-20T15:32:20.000Z', { name: 'Juan' }),
    ]);
    expect(layout.get(1)).toEqual({ role: 'head', seqs: [1, 2] });
  });
});

describe('album ids', () => {
  it('a new id is valid and two are different', () => {
    const first = newAlbumId(() => 0.5, 1_792_700_000_000);
    expect(isAlbumId(first)).toBe(true);
    expect(newAlbumId(() => 0.25, 1_792_700_000_000)).not.toBe(first);
  });

  it('anything else is not an album id', () => {
    expect(isAlbumId('a b')).toBe(false);
    expect(isAlbumId('x'.repeat(41))).toBe(false);
    expect(isAlbumId(undefined)).toBe(false);
  });
});

describe('the album as a grid, like WhatsApp (pending 81, José 23/10)', () => {
  it('two side by side, three as one big and two small, four as a 2×2', () => {
    expect(albumGrid(2)).toEqual([
      { index: 0, x: 0, y: 0, w: 0.5, h: 1 },
      { index: 1, x: 0.5, y: 0, w: 0.5, h: 1 },
    ]);
    expect(albumGrid(3)).toEqual([
      { index: 0, x: 0, y: 0, w: 1, h: 0.5 },
      { index: 1, x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { index: 2, x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ]);
    expect(albumGrid(4).map((tile) => [tile.x, tile.y, tile.more])).toEqual([[0, 0, undefined], [0.5, 0, undefined], [0, 0.5, undefined], [0.5, 0.5, undefined]]);
  });

  it('five or more show four, and the fourth says how many more', () => {
    expect(albumGrid(9)).toHaveLength(4);
    expect(albumGrid(9)[3]).toEqual({ index: 3, x: 0.5, y: 0.5, w: 0.5, h: 0.5, more: 5 });
    expect(albumGrid(5)[3]!.more).toBe(1);
  });

  it('less than two is not an album', () => {
    expect(albumGrid(1)).toEqual([]);
    expect(albumGrid(0)).toEqual([]);
  });
});

describe('a bot album, even of one file (José 25/12)', () => {
  it('one photo or video fills the whole square', () => {
    // Act
    const tiles = botAlbumGrid(1);
    // Assert
    expect(tiles).toEqual([{ index: 0, x: 0, y: 0, w: 1, h: 1 }]);
  });

  it('two or more are the same grid as a person album', () => {
    // Assert
    expect(botAlbumGrid(2)).toEqual(albumGrid(2));
    expect(botAlbumGrid(9)).toEqual(albumGrid(9));
  });

  it('none draws nothing', () => {
    // Assert
    expect(botAlbumGrid(0)).toEqual([]);
  });
});

describe('withAlbumMates', () => {
  it('takes every photo of an album chosen by any of its photos, and leaves a lone message alone', () => {
    const rows = [photo(1), photo(2, 'al1234567'), photo(3, 'al1234567'), photo(4, 'al1234567'), photo(5)];
    expect(withAlbumMates([2], rows)).toEqual([2, 3, 4]);
    expect(withAlbumMates([4, 1], rows)).toEqual([1, 2, 3, 4]);
    expect(withAlbumMates([5], rows)).toEqual([5]);
  });
});

