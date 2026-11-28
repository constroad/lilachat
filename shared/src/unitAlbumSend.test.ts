import { describe, expect, it } from 'vitest';
import { createReportQueue } from './reportQueue';
import { fakePortal, fakeVault, NOW, ref, type Tramo } from './reportQueue.fixture';
import { createReportScreen } from './reportScreen';
import { ALBUM_SEND_FAILED, ALBUM_SENT } from './unitAlbum';

/** «Terminar unidad» end to end in shared (José 19/11): the run, the empty form and Portal's text for the notice. */
function screenWith(start: { id: string | null; tramos: Tramo[] }) {
  const portal = fakePortal(start);
  const disk = fakeVault();
  const queue = createReportQueue({ wire: portal.wire, vault: disk.vault, gapMs: 0 });
  const screen = createReportScreen<{ uri: string }>({
    queue,
    keepPhoto: async (source) => ({ ref: source.uri, mime: 'image/jpeg', preview: source.uri }),
    dropPhoto: async () => undefined,
    placeNow: async () => ({ at: NOW }),
    personName: () => 'Ana',
    newKey: () => 'k1',
    now: () => NOW,
  }, ref);
  const stop = screen.subscribe(() => undefined);
  const settled = async () => {
    await queue.idle();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { portal, queue, screen, stop, settled };
}

const URLS = ['https://x/0.jpg', 'https://x/1.jpg'];

describe('sending a unit’s album to the group', () => {
  it('opens the tool with the report, the unit and the urls, and gives Portal’s words back', async () => {
    // Arrange
    const test = screenWith({ id: 'r1', tramos: [{ id: 't1', photos: 2 }] });
    await test.settled();
    const readsBefore = test.portal.state.reads;
    // Act
    const sent = await test.screen.sendUnitAlbum('t1', URLS);
    await test.settled();
    // Assert
    expect(sent).toEqual({ ok: true, message: 'Se enviaron 2 fotos al grupo.' });
    expect(test.portal.albums).toEqual([`r1:t1:${URLS.join(',')}`]);
    expect(test.portal.state.reads).toBeGreaterThan(readsBefore);
    test.stop();
  });

  it('says it went in its own words when Portal answers with no text', async () => {
    // Arrange
    const test = screenWith({ id: 'r1', tramos: [{ id: 't1', photos: 2 }] });
    await test.settled();
    test.portal.state.albumText = '';
    // Act and assert
    expect(await test.screen.sendUnitAlbum('t1', URLS)).toEqual({ ok: true, message: ALBUM_SENT });
    test.stop();
  });

  it('with no signal nothing is sent, and the person is told', async () => {
    // Arrange
    const test = screenWith({ id: 'r1', tramos: [{ id: 't1', photos: 2 }] });
    await test.settled();
    test.portal.state.offline = true;
    // Act and assert
    expect(await test.screen.sendUnitAlbum('t1', URLS)).toEqual({ ok: false, message: ALBUM_SEND_FAILED });
    expect(test.portal.albums).toEqual([]);
    test.stop();
  });

  it('a refusal of Portal reaches the person in its words', async () => {
    // Arrange
    const test = screenWith({ id: 'r1', tramos: [{ id: 't1', photos: 2 }] });
    await test.settled();
    test.portal.state.refuse = { _: 'Solo un admin envía fotos al grupo.' };
    // Act and assert
    expect(await test.screen.sendUnitAlbum('t1', URLS)).toEqual({ ok: false, message: 'Solo un admin envía fotos al grupo.' });
    test.stop();
  });

  it('nothing to send, or a report Portal has not made, asks nothing', async () => {
    // Arrange
    const made = screenWith({ id: 'r1', tramos: [{ id: 't1', photos: 2 }] });
    const unborn = screenWith({ id: null, tramos: [] });
    await Promise.all([made.settled(), unborn.settled()]);
    // Act and assert
    expect(await made.screen.sendUnitAlbum('t1', [])).toEqual({ ok: false, message: ALBUM_SEND_FAILED });
    expect(await unborn.screen.sendUnitAlbum('t1', URLS)).toEqual({ ok: false, message: ALBUM_SEND_FAILED });
    expect([...made.portal.albums, ...unborn.portal.albums]).toEqual([]);
    made.stop();
    unborn.stop();
  });

  it('three real-length urls and the message go in ONE send (28/11: they used to be cut in three)', async () => {
    // Arrange
    const test = screenWith({ id: 'r1', tramos: [{ id: 't1', photos: 3 }] });
    await test.settled();
    const long = ['ingreso', 'temperatura', 'escantillon'].map((name) => `https://lila.constroad.com/files/6747a1b2c3d4e5f6a7b8c9d0/field-reports/6912f0c1a2b3c4d5e6f70812/unidad-1-${name}-2026-11-28.jpg`);
    // Act
    const sent = await test.screen.sendUnitAlbum('t1', long, '  Unidad 1 · BBE 942 · 3 fotos  ');
    // Assert
    expect(sent.ok).toBe(true);
    expect(long.every((url) => url.length >= 120)).toBe(true);
    expect(test.portal.albums).toEqual([`r1:t1:${long.join(',')}`]);
    expect(test.portal.albumMessages).toEqual(['Unidad 1 · BBE 942 · 3 fotos']);
    test.stop();
  });

  it('an empty message is left out, so Portal writes its own header', async () => {
    // Arrange
    const test = screenWith({ id: 'r1', tramos: [{ id: 't1', photos: 2 }] });
    await test.settled();
    // Act
    await test.screen.sendUnitAlbum('t1', URLS, '   ');
    await test.screen.sendUnitAlbum('t1', URLS);
    // Assert
    expect(test.portal.albumMessages).toEqual([undefined, undefined]);
    test.stop();
  });

  it('a failed send says only the reason: nothing went', async () => {
    // Arrange
    const test = screenWith({ id: 'r1', tramos: [{ id: 't1', photos: 2 }] });
    await test.settled();
    test.portal.state.offline = true;
    // Act and assert
    expect(await test.screen.sendUnitAlbum('t1', URLS, 'Hola')).toEqual({ ok: false, message: ALBUM_SEND_FAILED });
    test.stop();
  });
});
