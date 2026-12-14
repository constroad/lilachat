import { describe, expect, it } from 'vitest';
import { FORWARDED_CARD_NOTE, forwardedCopyOf, isForwardable, type ForwardSource } from './forwardedCopy.js';
import type { BotCard } from './bots.js';

/**
 * José 13/12: «cuando en un canal reenvío alguna tarjeta a algún otro canal no se reenvía, solo texto».
 * The copy keeps the whole content of the original, by reference, with no re-upload.
 */
describe('forwardedCopyOf', () => {
  const photo = { mediaId: 'img-1.jpg', url: '/files/img-1.jpg', thumbUrl: '/files/img-1-t.jpg', width: 800, height: 600, mime: 'image/jpeg' };

  it('a text: the same text', () => {
    // Arrange
    const source: ForwardSource = { kind: 'text', body: 'Hola equipo' };
    // Act
    const copy = forwardedCopyOf(source);
    // Assert
    expect(copy).toEqual({ kind: 'text', body: 'Hola equipo' });
  });

  it('a photo with caption: the same file and caption, not re-uploaded', () => {
    expect(forwardedCopyOf({ kind: 'image', body: 'Avance', media: photo })).toEqual({ kind: 'image', body: 'Avance', media: photo });
  });

  it.each(['video', 'audio', 'file', 'sticker'] as const)('a %s: same kind and same file', (kind) => {
    const media = { mediaId: `${kind}-1`, url: `/files/${kind}-1`, mime: 'application/octet-stream', fileName: 'informe.pdf', sizeBytes: 1200, pages: 3 };
    expect(forwardedCopyOf({ kind, media })).toEqual({ kind, media });
  });

  it('a photo of an album keeps its album id, so several forwarded at once group again', () => {
    expect(forwardedCopyOf({ kind: 'image', media: { ...photo, album: 'a1' } })?.media?.album).toBe('a1');
  });

  it('a location: the point, never the live tracking of the original', () => {
    const location = { lat: -12.05, lng: -77.04, accuracy: 8, name: 'Planta', address: 'Av. Lima 1', liveUntil: new Date(), endedAt: new Date(), updatedAt: new Date() };
    expect(forwardedCopyOf({ kind: 'location', body: 'Ubicación', location })).toEqual({ kind: 'location', body: 'Ubicación', location: { lat: -12.05, lng: -77.04, accuracy: 8, name: 'Planta', address: 'Av. Lima 1' } });
  });

  it('a contact: the same contact', () => {
    const contact = { name: 'Ana', phone: '+51999888777', userId: 'u1' };
    expect(forwardedCopyOf({ kind: 'contact', body: 'Ana', contact })).toEqual({ kind: 'contact', body: 'Ana', contact });
  });

  it("an app's album: the same files", () => {
    const files = [{ url: 'https://x/1.jpg', mime: 'image/jpeg' }, { url: 'https://x/2.mp4', mime: 'video/mp4' }];
    expect(forwardedCopyOf({ kind: 'text', body: '2 fotos', files })).toEqual({ kind: 'text', body: '2 fotos', files });
  });

  it("an app's card without buttons: the same card", () => {
    const card: BotCard = { kicker: 'Planta', title: 'Despacho 12', fields: [{ label: 'Placa', value: 'ABC-123' }], url: 'https://portal/x' };
    expect(forwardedCopyOf({ kind: 'text', body: 'Despacho 12', card })).toEqual({ kind: 'text', body: 'Despacho 12', card });
  });

  it("an app's card loses its buttons and command rows, and says where they work", () => {
    // Arrange: they call back the app of the ORIGINAL chat (a report of another space opens with its permissions).
    const card: BotCard = {
      title: 'Informe de campo',
      fields: [],
      actions: [{ id: 'open', label: 'Abrir', style: 'primary', value: 'x', open: { route: 'service', serviceId: 'a'.repeat(24) } }],
      blocks: [{ type: 'rows', rows: [{ label: 'Consumo', value: '12 gl', tone: 'neutral', command: '/consumo', anyone: true }] }],
      detail: { title: 'Detalle', blocks: [{ type: 'rows', rows: [{ label: 'Ver', value: '1', tone: 'info', command: '/ver', url: 'https://x' }] }] },
    };
    // Act
    const copy = forwardedCopyOf({ kind: 'text', body: 'Informe', card });
    // Assert
    expect(copy?.card?.actions).toBeUndefined();
    expect(copy?.card?.blocks).toEqual([
      { type: 'rows', rows: [{ label: 'Consumo', value: '12 gl', tone: 'neutral' }] },
      { type: 'text', text: FORWARDED_CARD_NOTE, tone: 'neutral' },
    ]);
    expect(copy?.card?.detail?.blocks).toEqual([{ type: 'rows', rows: [{ label: 'Ver', value: '1', tone: 'info', url: 'https://x' }] }]);
    expect(card.actions).toHaveLength(1);
  });

  it.each([
    ['encuesta', 'poll', 'Encuesta: ¿Almuerzo?', 'Se vota en el chat donde se creó.'],
    ['evento', 'event', 'Evento: Vaciado', 'Se confirma en el chat donde se creó.'],
    ['recordatorio', 'reminder', 'Recordatorio: Pago', 'Suena en el chat donde se creó.'],
    ['checklist', 'checklist', 'Lista: Cierre', 'Se marca en el chat donde se creó.'],
    ['deuda', 'text', 'Préstamo S/ 50', 'El detalle está en el chat de la deuda.'],
  ] as const)('a %s lives in its chat: it arrives as text that says where to answer it', (tipo, kind, body, note) => {
    expect(forwardedCopyOf({ kind, body, ref: { tipo, id: 'r1' } })).toEqual({ kind: 'text', body: `${body}\n${note}` });
  });

  it('a reference without summary still says what it was', () => {
    expect(forwardedCopyOf({ kind: 'poll', ref: { tipo: 'encuesta', id: 'r1' } })).toEqual({ kind: 'text', body: 'Encuesta\nSe vota en el chat donde se creó.' });
  });

  it.each([
    ['a nudge', { kind: 'zumbido' }],
    ['a wink', { kind: 'guino', wink: 'w1' }],
    ['a group notice', { kind: 'system', body: 'Ana se unió' }],
    ['a secret message', { kind: 'text', envelope: { v: 1, nonce: 'n', ciphertext: 'c' } }],
    ['an empty one', { kind: 'text', body: '   ' }],
  ] as const)('%s is not forwarded', (_label, source) => {
    expect(forwardedCopyOf(source as ForwardSource)).toBeNull();
    expect(isForwardable(source as ForwardSource)).toBe(false);
  });

  it('a deleted message is not forwarded', () => {
    expect(forwardedCopyOf({ kind: 'text', body: 'x', deletedAt: new Date() })).toBeNull();
  });

  it('a location without point is not forwarded', () => {
    expect(forwardedCopyOf({ kind: 'location' })).toBeNull();
  });
});
