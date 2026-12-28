import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { stampPhoto, stampTimemark } from './photoStamp.js';
import { portalStampsIt } from './botForms.js';
import { placeOfShot, stampAskedOf } from './stampAsked.js';

/** Pending 94: the selfie of a form carries the date, the hour and the place in its pixels. */
describe('stampPhoto', () => {
  it('darkens a band at the bottom with the lines and keeps the size and the top untouched', async () => {
    // Arrange: a white 400×300 photo.
    const white = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
    // Act
    const stamped = await stampPhoto(white, ['vie 23/10/2026 · 18:51', '-11.98123, -76.95451 · ± 5 m']);
    // Assert
    const { data, info } = await sharp(stamped.bytes).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([400, 300]);
    const pixel = (x: number, y: number) => data[(y * info.width + x) * info.channels]!;
    expect(pixel(2, 2)).toBeGreaterThan(240);
    expect(pixel(2, 297)).toBeLessThan(140);
  });

  it('one line takes a thinner band: a tank photo only says when (José 06/11)', async () => {
    // Arrange
    const white = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
    // Act
    const stamped = await stampPhoto(white, ['vie 06/11/2026 · 16:20']);
    // Assert
    const { data, info } = await sharp(stamped.bytes).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => data[(y * info.width + x) * info.channels]!;
    expect(pixel(2, 297)).toBeLessThan(140);
    expect(pixel(2, 260)).toBeGreaterThan(240);
  });

  it('turns a sideways phone photo upright before stamping, and a broken file throws', async () => {
    // Arrange: a 300×400 photo saved landscape with EXIF «rotate 90».
    const sideways = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#ffffff' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    // Act
    const stamped = await stampPhoto(sideways, ['a', 'b']);
    // Assert
    const meta = await sharp(stamped.bytes).metadata();
    expect([meta.width, meta.height]).toEqual([300, 400]);
    await expect(stampPhoto(Buffer.from('not an image'), ['a', 'b'])).rejects.toThrow();
  });
});

describe('a stamped selfie follows Portal\'s standard (28/10)', () => {
  it('a 12 MP selfie comes back at most 1600 px, stamped, in JPEG', async () => {
    // Arrange
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 30 } } }).jpeg({ quality: 95 }).toBuffer();
    // Act
    const stamped = await stampPhoto(big, ['mié 28/10/2026 · 10:30', 'Planta Lurín · ± 8 m']);
    // Assert
    expect(await sharp(stamped.bytes).metadata()).toMatchObject({ width: 1600, height: 1200, format: 'jpeg' });
    expect(stamped.bytes.length).toBeLessThan(big.length);
  });
});

/** José 12/11: the report camera burns the Timemark-like stamp it showed live, bottom left, upright or sideways. */
describe('stampTimemark', () => {
  const stamp = { hour: '07:42', date: '12/11/2026', weekday: 'jueves', address: 'Av. Los Incas 1240, Ate, Lima', coords: '-12.0217, -76.8817 · ±6 m' };
  const whiteOf = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
  const pixelsOf = async (bytes: Buffer) => {
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
    return { info, at: (x: number, y: number) => data[(y * info.width + x) * info.channels]! };
  };

  it('shades the bottom and writes there, keeps the top and the size, upright and sideways', async () => {
    for (const [width, height] of [[600, 800], [800, 600]] as const) {
      // Act
      const stamped = await stampTimemark(await whiteOf(width, height), stamp, null);
      // Assert
      const { info, at } = await pixelsOf(stamped.bytes);
      expect([info.width, info.height]).toEqual([width, height]);
      expect(at(5, 5)).toBeGreaterThan(240);
      expect(at(width - 5, height - 3)).toBeLessThan(200);
    }
  });

  it('puts the logo at the top right when its chip is on, upright and sideways (José 13/11, like Timemark)', async () => {
    // Arrange: a solid black logo.
    const logo = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#000000' } }).png().toBuffer();
    for (const [width, height] of [[600, 800], [800, 600]] as const) {
      const withLogo = await pixelsOf((await stampTimemark(await whiteOf(width, height), stamp, { dataUri: `data:image/png;base64,${logo.toString('base64')}` })).bytes);
      const without = await pixelsOf((await stampTimemark(await whiteOf(width, height), stamp, null)).bytes);
      // Act: the middle of the logo box (margin 24, size 96 on a 600 px short side).
      const middle = [width - 24 - 48, 24 + 48] as const;
      // Assert: black there only with the logo; the bottom-left corner keeps no logo.
      expect(withLogo.at(...middle)).toBeLessThan(40);
      expect(without.at(...middle)).toBeGreaterThan(240);
      expect(withLogo.at(30, 24 + 48)).toBeGreaterThan(240);
    }
  });
});

/** José 15/11 («no se muestra el metraje»): each side's meters burned at its middle, like his reference app. */
describe('an old APK\'s AR photo (José 28/12: «solo deja las líneas y vértices»)', () => {
  const stamp = { hour: '07:42', date: '15/11/2026', weekday: 'domingo', address: null, coords: null };
  const whiteOf = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();

  it('burns no pill with the meters where the labels were, and no panel with the figures at the top right', async () => {
    // Arrange: an APK older than the layer still sends each side's meters and the figures.
    const asked = stampAskedOf({ stamp: 'timemark', logo: '0', labels: '[{"x":0.5,"y":0.3,"text":"1 · 0,80 m"}]', panel: '["Área 2,27 m²","Perímetro 7,65 m"]' });
    // Act
    const stamped = await stampTimemark(await whiteOf(600, 800), stamp, null, asked?.timemark);
    // Assert: white where the pill and the panel used to be.
    const { data, info } = await sharp(stamped.bytes).raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => data[(y * info.width + x) * info.channels]!;
    expect(at(260, 240)).toBeGreaterThan(240);
    expect(at(300, 240)).toBeGreaterThan(240);
    expect(at(600 - 30, 30)).toBeGreaterThan(240);
  });

  it('an upload\'s labels and panel never reach the stamp', () => {
    expect(stampAskedOf({ stamp: 'timemark', logo: '0', labels: '[{"x":0.5,"y":0.3,"text":"1 · 0,80 m"}]', panel: '["Área 2,27 m²"]' })).toEqual({ timemark: { logo: false } });
  });
});

describe('the place a shot burns', () => {
  it('the phone geocoder\'s address reaches the stamp, cleaned', () => {
    expect(stampAskedOf({ stamp: 'timemark', logo: '0', place: '  Avenida Central Mz.126 - Lt.80,\n Lurigancho-Chosica 15461 ' })).toEqual({ timemark: { logo: false }, place: 'Avenida Central Mz.126 - Lt.80, Lurigancho-Chosica 15461' });
    expect(stampAskedOf({ stamp: 'timemark', logo: '0', place: '   ' })).toEqual({ timemark: { logo: false } });
  });

  it('the phone\'s address wins; without it the server looks the reading up', async () => {
    // Arrange
    const asked: string[] = [];
    const lookup = async (point: { lat: number }) => { asked.push(String(point.lat)); return 'Lurigancho, Lima'; };
    const location = { lat: -11.98, lng: -76.9, precision: 8 };
    // Act
    const fromPhone = await placeOfShot({ location, place: 'Avenida Central 80, Lurigancho-Chosica 15461' }, lookup);
    const looked = await placeOfShot({ location }, lookup);
    const none = await placeOfShot({}, lookup);
    // Assert
    expect(fromPhone).toBe('Avenida Central 80, Lurigancho-Chosica 15461');
    expect(looked).toBe('Lurigancho, Lima');
    expect(none).toBeNull();
    expect(asked).toEqual(['-11.98']);
  });
});

describe('portalStampsIt', () => {
  const timemark = { timemark: { logo: true } };

  it('leaves a report photo to Portal unless the run says Lilachat stamps it (José 12/11: never two stamps)', () => {
    // Act
    const portalOwns = portalStampsIt({ informeId: 'r1' }, timemark);
    const lilachatOwns = portalStampsIt({ informeId: 'r1', selloLilachat: true }, timemark);
    // Assert
    expect(portalOwns).toBe(true);
    expect(lilachatOwns).toBe(false);
  });

  it('a form that is not a report, or a photo with no Timemark stamp, is never handed over', () => {
    // Act
    const tank = portalStampsIt({ tanqueId: 't1' }, timemark);
    const hourOnly = portalStampsIt({ informeId: 'r1' }, { hourOnly: true });
    const none = portalStampsIt(undefined, undefined);
    // Assert
    expect([tank, hourOnly, none]).toEqual([false, false, false]);
  });
});

/** José 22/12 (Aucallama): the zone's outline always, its meters OUTSIDE it, and the coordinates in the stamp. */
describe('the AR zone layer burned on the photo', () => {
  const stamp = { hour: '17:53', date: '22/12/2026', weekday: 'martes', address: 'Jardines de Aucallama', coords: null };
  const whiteOf = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).jpeg().toBuffer();
  const corners = [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }, { x: 0.6, y: 0.55 }, { x: 0.4, y: 0.55 }];
  const zone = { corners, texts: ['1 · 0,62 m', '2 · 0,95 m', '3 · 0,62 m', '4 · 0,95 m'], summary: 'Área 0,59 m² · Perímetro 3,14 m', coords: '−11,56312, −77,17024 · ±4 m', showMeasures: true, showCoords: true };
  const pixels = async (bytes: Buffer) => {
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
    return (x: number, y: number) => data[(y * info.width + x) * info.channels]!;
  };

  it('draws the outline and its corners and leaves the inside of the zone clean', async () => {
    // Act
    const at = await pixels((await stampTimemark(await whiteOf(600, 800), stamp, null, { zone })).bytes);
    // Assert: the top side is drawn, the middle of the zone stays white, and the corner's dot (white
    // in the middle, over the line) sits on the top left corner: without it that pixel is the line's lilac.
    expect(at(300, 320)).toBeLessThan(200);
    expect(at(240, 320)).toBeGreaterThan(240);
    expect(at(300, 380)).toBeGreaterThan(240);
  });

  it('burns no pill with the meters, even with «Mostrar medidas» on (José 28/12: the figures live in the tables)', async () => {
    // Act
    const at = await pixels((await stampTimemark(await whiteOf(600, 800), stamp, null, { zone })).bytes);
    // Assert: white above, below and beside the zone, where the side pills went.
    const around = [...Array.from({ length: 70 }, (_, i) => at(300, 245 + i)), ...Array.from({ length: 70 }, (_, i) => at(300, 450 + i)), ...Array.from({ length: 90 }, (_, i) => at(140 + i, 380)), ...Array.from({ length: 90 }, (_, i) => at(370 + i, 380))];
    expect(Math.min(...around)).toBeGreaterThan(200);
  });

  it('burns no panel with the area, the perimeter or the coordinates at the top left', async () => {
    // Act
    const at = await pixels((await stampTimemark(await whiteOf(600, 800), stamp, null, { zone })).bytes);
    // Assert
    const panel = Array.from({ length: 40 }, (_, i) => at(15 + i * 10, 40));
    expect(Math.min(...panel)).toBeGreaterThan(240);
  });

  it('the upload\'s zone reaches the stamp only when it is sane', () => {
    const field = JSON.stringify({ foto: { esquinas: corners, rotulos: zone.texts, resumen: zone.summary, coordenadas: zone.coords }, mostrarMedidas: false, mostrarCoordenadas: true });
    expect(stampAskedOf({ stamp: 'timemark', logo: '0', zone: field })).toMatchObject({ timemark: { zone: { ...zone, showMeasures: false } } });
    expect(stampAskedOf({ stamp: 'timemark', logo: '0', zone: '{"foto":{"esquinas":[]}}' })).toEqual({ timemark: { logo: false } });
  });
});
