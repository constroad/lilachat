import { describe, expect, it } from 'vitest';
import { fieldDocumentOf, type RepeatItem, type RepeatSection } from './fieldDocument';
import { unitStateOf } from './reportUnits';
import { ALBUM_CTA, albumClosesUnit, unitAlbumCta } from './unitAlbum';
import { nextSlotOf, openOrderOf, queueBadgeOf, selectedUnitOf, unloadQueueOf } from './unloadQueue';

/**
 * E2E 28/11: after «Terminar unidad» the card still said «Descargando». Portal's item state is NOT what
 * closes a unit: its «Terminó HH:MM» line (from the dispatch's finishedAt) or `albumEnviadoAt` is.
 */
const KINDS = ['ingreso', 'temperatura', 'escantillon', 'vacia'];
const template = [
  { id: 'datos', title: 'Datos', required: true, form: 'unidad' },
  ...KINDS.map((kind) => ({ id: `foto-${kind}`, title: `Foto de ${kind}`, required: true, form: 'fotos', tool: 'agregar_foto_de_informe', photoKind: kind })),
];
const shot = (name: string) => ({ id: name, url: `https://x/${name}.jpg`, thumb_url: `https://x/${name}-t.jpg`, hora: '14:10' });
const sectionsWith = (kinds: string[], dataState: string) => [
  { id: 'datos', state: dataState, values: { horaLlegada: '13:50' } },
  ...KINDS.map((kind) => ({ id: `foto-${kind}`, state: kinds.includes(kind) ? 'done' : 'empty', values: { fotos: kinds.includes(kind) ? [shot(kind)] : [] } })),
];
const THREE = ['ingreso', 'temperatura', 'escantillon'];
const SUMMARY = ['Colocación N° 1', 'Terminó 14:25', 'Salió 21:17 · 25 m³ …'];
/** The item exactly as Portal returns it. */
const portalUnit = (extra: Record<string, unknown> = {}) => ({ id: 'd5', title: 'Unidad 5 · aax664', state: 'partial', summary: SUMMARY, results: [], sections: sectionsWith(THREE, 'partial'), albumEnviadoAt: '2026-11-28T19:25:16.640Z', albumFotos: 3, ...extra });
const openUnit = { id: 'd6', title: 'Unidad 6 · bbx111', state: 'partial', summary: ['Salió 21:30 · 25 m³'], results: [], sections: sectionsWith(['ingreso'], 'partial') };

function sectionOf(items: unknown[]): RepeatSection {
  const body = {
    id: 'r1', type: 'CTL-PIS', title: 'Control de pista', status: 'draft',
    forms: { unidad: { type: 'object', properties: { horaLlegada: { type: 'string', title: 'Hora' } } }, fotos: { type: 'object', properties: { foto: { type: 'string', title: 'Foto', 'x-input': 'photo' } } } },
    sections: [{ id: 'unidades', kind: 'repeat', title: 'Unidades', required: true, state: 'partial', summary: [], results: [], itemTitle: 'Unidad', addLabel: '', min: 1, template, items }],
    publish: { label: 'Publicar informe', missing: [] },
  };
  return fieldDocumentOf(body)!.sections[0] as RepeatSection;
}
const itemOf = (raw: unknown): RepeatItem => sectionOf([raw]).items[0]!;

describe('the parser keeps what Portal says about the sent album', () => {
  it('reads `albumEnviadoAt` and `albumFotos` from the item', () => {
    // Arrange and act
    const item = itemOf(portalUnit());
    // Assert
    expect(item.albumSentAt).toBe('2026-11-28T19:25:16.640Z');
    expect(item.albumPhotoCount).toBe(3);
  });

  it('drops a count that is not a whole number of photos', () => {
    expect(itemOf(portalUnit({ albumFotos: 'tres' }))).not.toHaveProperty('albumPhotoCount');
    expect(itemOf(portalUnit({ albumFotos: -1 }))).not.toHaveProperty('albumPhotoCount');
    expect(itemOf(portalUnit({ albumFotos: 2.5 }))).not.toHaveProperty('albumPhotoCount');
  });
});

describe('a unit is finished by «Terminó» or by `albumEnviadoAt`, never by its state (E2E 28/11)', () => {
  it('Portal\'s item, sent and «Terminó 14:25» with state partial: finished, out of the unloading slot', () => {
    // Arrange
    const section = sectionOf([portalUnit(), openUnit]);
    // Act
    const queue = unloadQueueOf(section);
    const [sent] = queue;
    // Assert
    expect(unitStateOf(section.items[0]!)).toBe('finished');
    expect(sent?.status).toBe('sent');
    expect(queueBadgeOf(sent!)).toEqual({ label: 'Terminó 14:25', tone: 'ok' });
    expect(unitAlbumCta(section.items[0]!)).toEqual({ label: ALBUM_CTA.resend, sentNote: 'Enviadas al grupo el 28/11 a las 14:25 · 3 fotos' });
    expect(openOrderOf(queue)).toEqual(['d6']);
    expect(selectedUnitOf(queue, null)?.item.id).toBe('d6');
  });

  it('is finished by «Terminó» alone: its photos are still to send', () => {
    // Arrange
    const item = itemOf(portalUnit({ albumEnviadoAt: undefined, albumFotos: undefined }));
    // Act
    const [unit] = unloadQueueOf({ items: [item] });
    // Assert
    expect(unitStateOf(item)).toBe('finished');
    expect(unit?.status).toBe('finished');
    expect(queueBadgeOf(unit!)).toEqual({ label: 'Terminó 14:25', tone: 'ok' });
    expect(unitAlbumCta(item)).toEqual({ label: ALBUM_CTA.send });
    expect(albumClosesUnit(item)).toBe(false);
  });

  it('is finished by `albumEnviadoAt` alone, before Portal writes «Terminó»', () => {
    // Arrange
    const item = itemOf(portalUnit({ summary: ['Salió 21:17 · 25 m³ …'] }));
    // Act
    const [unit] = unloadQueueOf({ items: [item] });
    // Assert
    expect(unitStateOf(item)).toBe('finished');
    expect(unit?.status).toBe('sent');
    expect(queueBadgeOf(unit!)).toEqual({ label: 'Enviada', tone: 'ok' });
    expect(unitAlbumCta(item)?.label).toBe(ALBUM_CTA.resend);
  });

  it('is not finished with neither, state partial: it is the one unloading', () => {
    // Arrange
    const item = itemOf(portalUnit({ summary: ['Salió 21:17 · 25 m³ …'], albumEnviadoAt: undefined, albumFotos: undefined }));
    // Act
    const [unit] = unloadQueueOf({ items: [item] });
    // Assert
    expect(unitStateOf(item)).toBe('working');
    expect(unit?.status).toBe('unloading');
    expect(queueBadgeOf(unit!)).toEqual({ label: 'Descargando', tone: 'info' });
    expect(unitAlbumCta(item)).toEqual({ label: ALBUM_CTA.finish });
  });

  it('state done without «Terminó» is complete but not finished', () => {
    // Arrange
    const item = itemOf({ ...portalUnit({ summary: ['Salió 21:17 · 25 m³ …'], albumEnviadoAt: undefined, albumFotos: undefined }), state: 'done', sections: sectionsWith(KINDS, 'done') });
    // Act
    const [unit] = unloadQueueOf({ items: [item] });
    // Assert
    expect(nextSlotOf(item)).toBeNull();
    expect(unitStateOf(item)).toBe('working');
    expect(unit?.status).toBe('unloading');
    expect(unitAlbumCta(item)).toEqual({ label: ALBUM_CTA.finish });
  });
});
