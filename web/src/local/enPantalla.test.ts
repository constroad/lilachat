import { describe, expect, it } from 'vitest';
import type { OutboxItem } from '@lilachat/shared';
import { juntarConPendientes } from './enPantalla';
import type { ChatMessage } from '../chat/types';

const confirmado = (seq: number, clientKey = `k${seq}`): ChatMessage => ({
  chatId: 'c1',
  seq,
  senderId: 'u1',
  clientKey,
  kind: 'text',
  body: `m${seq}`,
  at: '2026-10-19T15:00:00.000Z',
});

const enCola = (clientKey: string, extra: Partial<OutboxItem> = {}): OutboxItem => ({
  clientKey,
  chatId: 'c1',
  kind: 'text',
  body: 'pendiente',
  queuedAt: '2026-10-19T15:01:00.000Z',
  attempts: 0,
  ...extra,
});

describe('juntarConPendientes', () => {
  it('lo de la cola va después de lo confirmado, en el orden en que se escribió', () => {
    const lista = juntarConPendientes(
      [confirmado(1), confirmado(2)],
      [enCola('b', { queuedAt: '2026-10-19T15:02:00.000Z' }), enCola('a')],
      'u1'
    );

    expect(lista.map((m) => m.clientKey)).toEqual(['k1', 'k2', 'a', 'b']);
    expect(lista[2]?.estado).toBe('enviando');
    expect(lista[2]?.senderId).toBe('u1');
  });

  it('el fallido se marca con su motivo', () => {
    const [fallido] = juntarConPendientes([], [enCola('a', { fallo: 'Ya no eres miembro' })], 'u1');

    expect(fallido?.estado).toBe('fallido');
    expect(fallido?.motivoDelFallo).toBe('Ya no eres miembro');
  });

  it('si ya se confirmó (eco antes de vaciar la cola), no sale dos veces', () => {
    const lista = juntarConPendientes([confirmado(1, 'a')], [enCola('a')], 'u1');

    expect(lista).toHaveLength(1);
    expect(lista[0]?.estado).toBeUndefined();
  });

  it('una respuesta de hilo en la cola conserva su raíz: sale en el panel y no en el chat (E3)', () => {
    const [soloHilo, tambienAlChat] = juntarConPendientes([], [enCola('a', { hiloDe: 3 }), enCola('b', { hiloDe: 3, enElChat: true, queuedAt: '2026-10-19T15:02:00.000Z' })], 'u1');

    expect(soloHilo?.hiloDe).toBe(3);
    expect(soloHilo?.enElChat).toBeUndefined();
    expect(tambienAlChat?.hiloDe).toBe(3);
    expect(tambienAlChat?.enElChat).toBe(true);
  });
});

describe('a queued location on screen (José 18/12)', () => {
  it('draws as its card, sending, with «Ubicación» as its text', () => {
    const [pendiente] = juntarConPendientes([], [enCola('loc', { kind: 'location', body: undefined, location: { lat: 1, lng: 2, accuracy: 9, liveMinutes: 15 } })], 'u1');
    expect(pendiente).toMatchObject({ kind: 'location', body: 'Ubicación', location: { lat: 1, lng: 2, accuracy: 9 }, estado: 'enviando' });
  });
});

describe('what waits in the queue shows on screen (José 18/12)', () => {
  const action = (kind: 'react' | 'edit' | 'delete', target: OutboxItem['target']): OutboxItem => ({ clientKey: `a-${kind}`, chatId: 'c1', kind, target, queuedAt: '2026-12-18T15:00:00.000Z', attempts: 0 });

  it('a reaction, an edit or a delete draws on its message and never as a bubble of its own', () => {
    const shown = juntarConPendientes([confirmado(7)], [action('react', { seq: 7, emoji: '👍' }), action('edit', { seq: 7, body: 'nuevo' })], 'u1');
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ body: 'nuevo', editedAt: '2026-12-18T15:00:00.000Z', reacciones: [{ userId: 'u1', emoji: '👍' }] });
    expect(juntarConPendientes([confirmado(7)], [action('delete', { seq: 7 })], 'u1')[0]).toMatchObject({ deletedAt: '2026-12-18T15:00:00.000Z', body: undefined });
  });

  it('a waiting sticker and GIF draw with their image, a contact and a forward as text', () => {
    const cola: OutboxItem[] = [
      { clientKey: 's', chatId: 'c1', kind: 'sticker', stickerId: 'x', preview: { url: 'https://x/s.webp', mime: 'image/webp', width: 512, height: 512 }, queuedAt: '2026-12-18T15:00:00.000Z', attempts: 0 },
      { clientKey: 'g', chatId: 'c1', kind: 'gif', gifId: 'y', preview: { url: 'https://x/g.gif', mime: 'image/gif' }, queuedAt: '2026-12-18T15:01:00.000Z', attempts: 0 },
      { clientKey: 'c', chatId: 'c1', kind: 'contact', contact: { name: 'Carla', phone: '+51999' }, queuedAt: '2026-12-18T15:02:00.000Z', attempts: 0 },
      { clientKey: 'f', chatId: 'c1', kind: 'forward', forward: { from: 'c2', seq: 3 }, queuedAt: '2026-12-18T15:03:00.000Z', attempts: 0 },
    ];
    const [sticker, gifImage, contact, forward] = juntarConPendientes([], cola, 'u1');
    expect(sticker).toMatchObject({ kind: 'sticker', media: { url: 'https://x/s.webp' }, estado: 'enviando' });
    expect(gifImage).toMatchObject({ kind: 'image', media: { mime: 'image/gif' } });
    expect(contact).toMatchObject({ kind: 'text', body: '👤 Carla' });
    expect(forward).toMatchObject({ kind: 'text', body: '↪ Reenviado' });
  });
});
