import { describe, expect, it } from 'vitest';
import { fieldDocumentOf, type RepeatItem, type RepeatSection } from './fieldDocument';
import { sectionPhotos } from './reportSaves';
import { ALBUM_CARD_MAX_CHARS, ALBUM_CTA, albumBatches, albumCardLength, albumClosesUnit, albumCountLine, albumReviewTitle, albumSelection, albumSendLabel, albumSentNote, albumViewOf, freshAlbumMarks, markAlbumPhotoBroken, toggleAlbumPhoto, unitAlbumCta, unitAlbumOf } from './unitAlbum';

/** A control de pista unit as Portal lists it (19/11): the template is NOT in capture order on purpose. */
const photoEntry = (kind: string, title = `Foto de ${kind}`) => ({ id: `foto-${kind}`, title, required: kind !== 'adicional', form: 'fotos', tool: kind === 'adicional' ? 'agregar_foto_adicional' : 'agregar_foto_de_informe', photoKind: kind });
const shot = (name: string, extra: Record<string, unknown> = {}) => ({ id: name, url: `https://x/${name}.jpg`, thumb_url: `https://x/${name}-t.jpg`, hora: '08:10', ...extra });
const template = [{ id: 'datos', title: 'Datos', required: true, form: 'unidad' }, photoEntry('vacia', 'Unidad vacía · cierra la unidad'), photoEntry('ingreso'), photoEntry('escantillon'), photoEntry('temperatura'), photoEntry('adicional')];

function unitWith(photos: Partial<Record<string, unknown[]>>, extra: Record<string, unknown> = {}): RepeatItem {
  const sections = Object.entries(photos).map(([kind, fotos]) => ({ id: `foto-${kind}`, state: fotos?.length ? 'done' : 'empty', values: { fotos } }));
  const body = {
    id: 'r1', type: 'CTL-PIS', title: 'Control de pista', status: 'draft',
    forms: { unidad: { type: 'object', properties: { horaLlegada: { type: 'string', title: 'Hora' } } }, fotos: { type: 'object', properties: { foto: { type: 'string', title: 'Foto', 'x-input': 'photo' } } } },
    sections: [{ id: 'unidades', kind: 'repeat', title: 'Unidades', required: true, state: 'partial', summary: [], results: [], itemTitle: 'Unidad', addLabel: '', min: 1, template, items: [{ id: 'd1', title: 'Unidad 3 · QAP-101', summary: [], results: [], sections, ...extra }] }],
    publish: { label: 'Publicar informe', missing: [] },
  };
  return (fieldDocumentOf(body)!.sections[0] as RepeatSection).items[0]!;
}

const fullUnit = (extra: Record<string, unknown> = {}) => unitWith({ vacia: [shot('v')], ingreso: [shot('i')], escantillon: [shot('e')], temperatura: [shot('t')], adicional: [shot('x1', { descripcion: 'Rodillo' }), shot('x2')] }, extra);

describe('the album of a unit (José 19/11)', () => {
  it('lists the photos in capture order: ingreso, temperatura, escantillón, vacía, then the extras', () => {
    // Arrange
    const item = fullUnit();
    // Act
    const album = unitAlbumOf(item);
    // Assert
    expect(album.map((one) => one.url)).toEqual(['i', 't', 'e', 'v', 'x1', 'x2'].map((name) => `https://x/${name}.jpg`));
    expect(album[0]).toEqual({ url: 'https://x/i.jpg', thumbUrl: 'https://x/i-t.jpg', label: 'Ingreso', hour: '08:10' });
    expect(album[3]?.label).toBe('Unidad vacía');
    expect(album.slice(4).map((one) => one.label)).toEqual(['Rodillo', 'Adicional']);
  });

  it('is empty for a unit with no photo', () => {
    expect(unitAlbumOf(unitWith({}))).toEqual([]);
  });

  it('leaves out a photo still on the phone, and a url Portal listed twice', () => {
    // Arrange
    const item = unitWith({ ingreso: [shot('i'), shot('i')], temperatura: [shot('p', { pending: true })] });
    // Act and assert
    expect(unitAlbumOf(item).map((one) => one.url)).toEqual(['https://x/i.jpg']);
  });

  it('holds only the extras when the fixed photos are missing', () => {
    expect(unitAlbumOf(unitWith({ adicional: [shot('x1')] })).map((one) => one.label)).toEqual(['Adicional']);
  });
});

describe('the button of a unit', () => {
  it('is «Terminar unidad» on an open unit, for anyone (José 19/11: «que sea para todos»)', () => {
    expect(unitAlbumCta(unitWith({ ingreso: [shot('i')] }))).toEqual({ label: ALBUM_CTA.finish });
  });

  it('is nothing for a unit with no photo', () => {
    expect(unitAlbumCta(unitWith({}))).toBeNull();
  });

  it('shows for a unit with only extras', () => {
    expect(unitAlbumCta(unitWith({ adicional: [shot('x1')] }))?.label).toBe(ALBUM_CTA.finish);
  });

  it('sends the photos of a closed unit not sent yet', () => {
    expect(unitAlbumCta(fullUnit())).toEqual({ label: ALBUM_CTA.send });
  });

  it('resends once Portal says it went, with when', () => {
    // Arrange
    const item = fullUnit({ albumEnviadoAt: '2026-11-19T15:42:00.000Z' });
    // Act and assert
    expect(item.albumSentAt).toBe('2026-11-19T15:42:00.000Z');
    expect(unitAlbumCta(item)).toEqual({ label: ALBUM_CTA.resend, sentNote: 'Enviadas al grupo el 19/11 a las 10:42' });
  });

  it('ignores a sent date that is not a date', () => {
    expect(unitAlbumCta(fullUnit({ albumEnviadoAt: 'ayer' }))).toEqual({ label: ALBUM_CTA.send });
  });
});

describe('Portal’s marks on the document, optional', () => {
  it('a photo carries `alGrupo` when Portal says it, and nothing when it does not', () => {
    // Arrange
    const values = { fotos: [shot('a', { alGrupo: true }), shot('b', { alGrupo: false }), shot('c')] };
    // Act
    const photos = sectionPhotos({ values });
    // Assert
    expect(photos.map((one) => one.toGroup)).toEqual([true, false, undefined]);
    expect(photos[2]).not.toHaveProperty('toGroup');
  });

  it('a unit without `albumEnviadoAt` has no sent date', () => {
    expect(fullUnit()).not.toHaveProperty('albumSentAt');
  });
});

describe('the review before sending', () => {
  const album = unitAlbumOf(fullUnit());

  it('opens with every photo checked', () => {
    expect(albumSelection(album, freshAlbumMarks())).toHaveLength(6);
  });

  it('a tap unchecks a photo and a second tap checks it again, keeping the order', () => {
    // Arrange
    const once = toggleAlbumPhoto(freshAlbumMarks(), 'https://x/t.jpg');
    // Act
    const twice = toggleAlbumPhoto(once, 'https://x/t.jpg');
    // Assert
    expect(albumSelection(album, once)).not.toContain('https://x/t.jpg');
    expect(albumSelection(album, twice)).toEqual(album.map((one) => one.url));
  });

  it('a photo that did not open is out and cannot be checked', () => {
    // Arrange
    const broken = markAlbumPhotoBroken(freshAlbumMarks(), 'https://x/i.jpg');
    // Act
    const tapped = toggleAlbumPhoto(broken, 'https://x/i.jpg');
    // Assert
    expect(albumSelection(album, tapped)).not.toContain('https://x/i.jpg');
    expect(markAlbumPhotoBroken(broken, 'https://x/i.jpg')).toBe(broken);
  });

  it('says how many go, and the button is plain at zero', () => {
    expect([albumCountLine(0), albumCountLine(1), albumCountLine(6)]).toEqual(['Se enviarán 0 fotos', 'Se enviará 1 foto', 'Se enviarán 6 fotos']);
    expect([albumSendLabel(0), albumSendLabel(1), albumSendLabel(6)]).toEqual(['Enviar fotos al grupo', 'Enviar 1 foto al grupo', 'Enviar 6 fotos al grupo']);
  });

  it('names the unit, or its plate when Portal gave no number', () => {
    expect(albumReviewTitle({ title: 'Unidad 3 · QAP-101' })).toBe('Revisa las fotos de la Unidad 3');
    expect(albumReviewTitle({ title: 'QAP-103' })).toBe('Revisa las fotos de QAP-103');
  });

  it('warns that an open unit closes, and not a closed one', () => {
    expect(albumClosesUnit(unitWith({ ingreso: [shot('i')] }))).toBe(true);
    expect(albumClosesUnit(fullUnit())).toBe(false);
  });

  it('writes the sent hour in Lima', () => {
    expect(albumSentNote('2026-11-20T02:05:00.000Z')).toBe('Enviadas al grupo el 19/11 a las 21:05');
  });
});

describe('the viewer from the review', () => {
  const album = unitAlbumOf(fullUnit());

  it('opens on the tapped photo with the whole album to swipe', () => {
    // Act
    const view = albumViewOf(album, 'https://x/t.jpg');
    // Assert
    expect(view?.file).toEqual({ url: 'https://x/t.jpg', name: 'Temperatura · 08:10', mime: 'image/jpeg', thumbUrl: 'https://x/t-t.jpg' });
    expect(view?.siblings).toHaveLength(6);
  });

  it('is nothing for a url off the album', () => {
    expect(albumViewOf(album, 'https://x/otra.jpg')).toBeNull();
  });
});

/** Audit 20/11 (pv2-03): the extras read «Adicional · Fotos adicionales · llegad…», cut. */
describe('the label of an extra photo', () => {
  it('drops the automatic caption (stage, arrival and plate): the unit already says them', () => {
    const item = unitWith({ adicional: [shot('x1', { descripcion: 'Adicional · Fotos adicionales · llegada n.º 2 a descarga · F2K-908' })] });
    expect(unitAlbumOf(item).map((one) => one.label)).toEqual(['Adicional']);
  });

  it('keeps what the person wrote', () => {
    const item = unitWith({ adicional: [shot('x1', { descripcion: 'Junta con la calzada' })] });
    expect(unitAlbumOf(item).map((one) => one.label)).toEqual(['Junta con la calzada']);
  });
});

/** A lila url as Portal stores a field photo: company, report and a stamped file name. */
const lilaUrl = (name: string) => `https://lila.constroad.com/files/6747a1b2c3d4e5f6a7b8c9d0/field-reports/6912f0c1a2b3c4d5e6f70812/unidad-1-${name}-2026-11-28.jpg`;
const lilaShot = (name: string, hora: string, descripcion?: string) => ({ ...shot(name, { hora, ...(descripcion ? { descripcion } : {}) }), url: lilaUrl(name) });

describe('the album fits the confirmation card (28/11, «Más de 200 caracteres»)', () => {
  /** The unit of the report: three fixed photos picked, two long extras left out. */
  const reported = () =>
    unitWith({
      ingreso: [lilaShot('ingreso', '09:03')],
      temperatura: [lilaShot('temperatura', '09:57')],
      escantillon: [lilaShot('escantillon', '09:34')],
      adicional: [lilaShot('x1', '09:05', 'Adicional · Limpieza de parche 1 en Av. LIMA'), lilaShot('x2', '09:40', 'Adicional · Asfaltado colocación de …')],
    });
  /** What the server hands Portal's `enviar_fotos_de_unidad` for one send (unitAlbumForm.ts). */
  const argsOf = (fotos: string[]) => ({ servicioId: '6747a1b2c3d4e5f6a7b8c9d1', informeId: '6912f0c1a2b3c4d5e6f70812', tramoId: '6912f0c1a2b3c4d5e6f70813', fotos });
  const cardLength = (value: string | string[]) => (Array.isArray(value) ? albumCardLength(value) : value.length);

  it('the three urls in one send overflow the card: that is what Agentes refused', () => {
    // Arrange
    const album = unitAlbumOf(reported());
    const marks = { ...freshAlbumMarks(), unchecked: new Set([lilaUrl('x1'), lilaUrl('x2')]) };
    // Act
    const picked = albumSelection(album, marks);
    // Assert
    expect(album.map((one) => [one.label, one.hour])).toEqual([['Ingreso', '09:03'], ['Temperatura', '09:57'], ['Escantillon', '09:34'], ['Adicional · Limpieza de parche 1 en Av. LIMA', '09:05'], ['Adicional · Asfaltado colocación de …', '09:40']]);
    expect(picked).toHaveLength(3);
    expect(albumCardLength(picked)).toBeGreaterThan(ALBUM_CARD_MAX_CHARS);
  });

  it('cut in sends, every argument of every send fits, and no photo is lost or reordered', () => {
    // Arrange
    const album = unitAlbumOf(reported());
    const picked = albumSelection(album, { ...freshAlbumMarks(), unchecked: new Set([lilaUrl('x1'), lilaUrl('x2')]) });
    // Act
    const batches = albumBatches(picked);
    // Assert
    expect(batches.flat()).toEqual(picked);
    for (const batch of batches) for (const value of Object.values(argsOf(batch))) expect(cardLength(value)).toBeLessThanOrEqual(ALBUM_CARD_MAX_CHARS);
  });

  it('short urls share one send; a url too long alone still goes alone', () => {
    // Arrange
    const short = ['https://x/a.jpg', 'https://x/b.jpg', 'https://x/c.jpg'];
    const huge = `https://x/${'h'.repeat(ALBUM_CARD_MAX_CHARS)}.jpg`;
    // Act and assert
    expect(albumBatches(short)).toEqual([short]);
    expect(albumBatches([short[0]!, huge, short[1]!])).toEqual([[short[0]], [huge], [short[1]]]);
    expect(albumBatches([])).toEqual([]);
  });
});
