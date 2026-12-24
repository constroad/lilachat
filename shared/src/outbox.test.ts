import { describe, expect, it } from 'vitest';
import { editClockOf } from './editarMensaje.js';
import {
  applyEffect,
  actionSendOutcome,
  applyQueuedActions,
  buildActionOutboxItem,
  buildContactOutboxItem,
  buildForwardOutboxItem,
  buildGifOutboxItem,
  buildLocationOutboxItem,
  buildStickerOutboxItem,
  enqueueAction,
  isHttpKind,
  buildOutboxItem,
  descartarDeLaCola,
  enqueue,
  locationSendOutcome,
  nextPending,
  reintentarEnLaCola,
  resolveOutcome,
  retryBlockRefused,
  retryDelayMs,
  type OutboxItem,
} from './outbox.js';
import { BLOCKED_SEND_BY_ME, BLOCKED_SEND_UNDELIVERED } from './blockedContacts.js';

const item = (overrides: Partial<OutboxItem> = {}): OutboxItem => ({
  clientKey: 'ck-1',
  chatId: '6a7e17a94f3b25138a1f5a0f',
  kind: 'text',
  body: 'hola',
  queuedAt: '2026-08-20T12:00:00.000Z',
  attempts: 0,
  ...overrides,
});

describe('enqueue', () => {
  it('el mismo clientKey no entra dos veces (doble tap del usuario)', () => {
    const queue = enqueue(enqueue([], item()), item({ body: 'hola de nuevo' }));

    expect(queue).toHaveLength(1);
    expect(queue[0]?.body).toBe('hola');
  });

  it('mensajes distintos conservan el orden en que se escribieron', () => {
    const queue = enqueue(enqueue([], item({ clientKey: 'a' })), item({ clientKey: 'b' }));

    expect(queue.map((entry) => entry.clientKey)).toEqual(['a', 'b']);
    expect(nextPending(queue)?.clientKey).toBe('a');
  });
});

describe('resolveOutcome', () => {
  it('enviado: se confirma con su seq', () => {
    expect(resolveOutcome(item(), { status: 'sent', seq: 7 })).toEqual({
      action: 'confirm',
      clientKey: 'ck-1',
      seq: 7,
    });
  });

  /**
   * La regla que más se lee mal: el server diciendo «ya lo tenía» significa que
   * el hecho ESTÁ guardado. Tratarlo como error deja el mensaje reintentando
   * para siempre y en pantalla como «no enviado» aunque llegó.
   */
  it('duplicado del server: es ÉXITO, no error', () => {
    expect(resolveOutcome(item(), { status: 'duplicate', seq: 7 })).toEqual({
      action: 'confirm',
      clientKey: 'ck-1',
      seq: 7,
    });
  });

  it('sin red: se reintenta, nunca se descarta', () => {
    const effect = resolveOutcome(item({ attempts: 2 }), { status: 'unreachable' });

    expect(effect.action).toBe('retry');
    expect(effect).toMatchObject({ delayMs: 2_000 });
  });

  it('5xx: el server está mal, no el mensaje → reintento', () => {
    expect(resolveOutcome(item(), { status: 'rejected', httpStatus: 500 }).action).toBe('retry');
  });

  /**
   * FL8 (auditoría 17/10/2026): un rechazo permanente ya NO borra el mensaje.
   * Antes se descartaba y la burbuja desaparecía sin aviso. Ahora queda
   * marcado como fallido —con el motivo— y la persona decide.
   */
  it.each([400, 403, 404, 410, 413, 422])('rechazo permanente %i: queda FALLIDO con su motivo', (httpStatus) => {
    const effect = resolveOutcome(item(), {
      status: 'rejected',
      httpStatus,
      message: 'Ese chat ya no existe.',
    });

    expect(effect).toEqual({ action: 'fail', clientKey: 'ck-1', reason: 'Ese chat ya no existe.' });
  });

  it('rechazo sin mensaje: un motivo genérico, nunca vacío', () => {
    expect(resolveOutcome(item(), { status: 'rejected', httpStatus: 400 })).toMatchObject({
      reason: 'El servidor rechazó este mensaje.',
    });
  });

  it('401: la sesión no vale — todo queda fallido (no se borra lo escrito)', () => {
    expect(resolveOutcome(item(), { status: 'unauthorized' })).toEqual({
      action: 'fail-all',
      reason: 'Tu sesión venció. Vuelve a entrar para mandarlo.',
    });
  });
});

describe('applyEffect', () => {
  const queue = [item({ clientKey: 'a' }), item({ clientKey: 'b' })];

  it('confirmar saca ese ítem y respeta el resto', () => {
    const result = applyEffect(queue, { action: 'confirm', clientKey: 'a', seq: 1 });

    expect(result.map((entry) => entry.clientKey)).toEqual(['b']);
  });

  it('fallar marca ESE ítem con el motivo y no lo saca', () => {
    const result = applyEffect(queue, { action: 'fail', clientKey: 'a', reason: 'Ese chat ya no existe.' });

    expect(result.map((entry) => [entry.clientKey, entry.fallo ?? null])).toEqual([
      ['a', 'Ese chat ya no existe.'],
      ['b', null],
    ]);
  });

  it('fail-all marca todos los que no estaban fallidos', () => {
    const conUno = [item({ clientKey: 'a', fallo: 'otro motivo' }), item({ clientKey: 'b' })];
    const result = applyEffect(conUno, { action: 'fail-all', reason: 'sesión' });

    expect(result.map((entry) => entry.fallo)).toEqual(['otro motivo', 'sesión']);
  });

  it('reintentar cuenta el intento sin perder el mensaje', () => {
    const result = applyEffect(queue, { action: 'retry', clientKey: 'a', delayMs: 1000 });

    expect(result[0]).toMatchObject({ clientKey: 'a', attempts: 1 });
    expect(result).toHaveLength(2);
  });

});

describe('fallidos en la cola', () => {
  /** Anti-wedge: el fallido no bloquea a los de atrás. */
  it('nextPending saltea los fallidos', () => {
    const cola = [item({ clientKey: 'a', fallo: 'x' }), item({ clientKey: 'b' })];

    expect(nextPending(cola)?.clientKey).toBe('b');
  });

  it('con todos fallidos no hay nada que mandar', () => {
    expect(nextPending([item({ fallo: 'x' })])).toBeNull();
  });

  it('reintentar le saca la marca y empieza de cero, en su mismo lugar', () => {
    const cola = [item({ clientKey: 'a', fallo: 'x', attempts: 3 }), item({ clientKey: 'b' })];
    const result = reintentarEnLaCola(cola, 'a');

    expect(result[0]).toMatchObject({ clientKey: 'a', attempts: 0 });
    expect(result[0]?.fallo).toBeUndefined();
    expect(result[1]?.clientKey).toBe('b');
  });

  it('descartar lo saca para siempre', () => {
    const cola = [item({ clientKey: 'a', fallo: 'x' }), item({ clientKey: 'b' })];

    expect(descartarDeLaCola(cola, 'a').map((entry) => entry.clientKey)).toEqual(['b']);
  });
});

describe('retryBlockRefused (Aracely 24/12)', () => {
  const other = '6a7e17a94f3b25138a1f5a10';

  it('what a block refused, on either side, goes again in its place; other refusals stay', () => {
    // Arrange: two refused by the block, one by something else, one still waiting
    const queue = [
      item({ clientKey: 'a', fallo: BLOCKED_SEND_UNDELIVERED, attempts: 1 }),
      item({ clientKey: 'b', fallo: 'Este chat es secreto: solo acepta mensajes cifrados.' }),
      item({ clientKey: 'c', fallo: BLOCKED_SEND_BY_ME }),
      item({ clientKey: 'd' }),
    ];
    // Act
    const result = retryBlockRefused(queue);
    // Assert
    expect(result.map((entry) => [entry.clientKey, entry.fallo ?? null, entry.attempts])).toEqual([
      ['a', null, 0],
      ['b', 'Este chat es secreto: solo acepta mensajes cifrados.', 0],
      ['c', null, 0],
      ['d', null, 0],
    ]);
    expect(nextPending(result)?.clientKey).toBe('a');
  });

  it('with a chat, only that chat; with nothing to retry, the same queue', () => {
    const queue = [item({ clientKey: 'a', fallo: BLOCKED_SEND_UNDELIVERED }), item({ clientKey: 'b', chatId: other, fallo: BLOCKED_SEND_UNDELIVERED })];

    const result = retryBlockRefused(queue, other);

    expect(result.map((entry) => entry.fallo ?? null)).toEqual([BLOCKED_SEND_UNDELIVERED, null]);
    const clean = [item({ clientKey: 'z', fallo: 'otra cosa' })];
    expect(retryBlockRefused(clean)).toBe(clean);
  });
});

describe('retryDelayMs', () => {
  it('crece exponencialmente y tiene techo', () => {
    expect(retryDelayMs(1)).toBe(1_000);
    expect(retryDelayMs(3)).toBe(4_000);
    expect(retryDelayMs(50)).toBe(60_000);
  });
});

describe('buildOutboxItem', () => {
  const sobre = { v: 1 as const, nonce: 'bm9uY2U=', ciphertext: 'c2VjcmV0bw==' };

  it('en un chat normal encola el texto', () => {
    const item = buildOutboxItem({
      chatId: 'c1',
      clientKey: 'k1',
      text: 'hola',
      queuedAt: '2026-08-24T12:00:00Z',
    });

    expect(item.body).toBe('hola');
    expect(item.envelope).toBeUndefined();
  });

  /**
   * LA regla del chat secreto: la cola vive en AsyncStorage, o sea en DISCO.
   * Encolar el texto plano dejaría el mensaje legible en el teléfono aunque el
   * server nunca lo vea — el candado no serviría de nada contra quien tenga el
   * aparato. Se cifra ANTES de encolar.
   */
  /** Las @menciones (18/10) viajan con el texto, sobre el texto YA recortado. */
  it('lleva las menciones en un chat normal, recalculadas sobre el texto recortado', () => {
    const item = buildOutboxItem({
      chatId: 'c1',
      clientKey: 'k1',
      text: '  Hola @Ana',
      queuedAt: '2026-08-24T12:00:00Z',
      menciones: (texto) => (texto === 'Hola @Ana' ? [{ userId: 'u-ana', desde: 5, largo: 4 }] : []),
    });

    expect(item?.menciones).toEqual([{ userId: 'u-ana', desde: 5, largo: 4 }]);
  });

  it('sin menciones no agrega el campo; en un chat cifrado nunca', () => {
    const sinMenciones = buildOutboxItem({ chatId: 'c1', clientKey: 'k1', text: 'hola', queuedAt: '2026-08-24T12:00:00Z', menciones: () => [] });
    const cifrado = buildOutboxItem({
      chatId: 'c1',
      clientKey: 'k1',
      text: 'hola @Ana',
      queuedAt: '2026-08-24T12:00:00Z',
      seal: () => sobre,
      menciones: () => [{ userId: 'u-ana', desde: 5, largo: 4 }],
    });

    expect(sinMenciones && 'menciones' in sinMenciones).toBe(false);
    expect(cifrado && 'menciones' in cifrado).toBe(false);
  });

  it('en un chat cifrado encola el SOBRE y nunca el texto', () => {
    const item = buildOutboxItem({
      chatId: 'c1',
      clientKey: 'k1',
      text: 'la clave es 4821',
      queuedAt: '2026-08-24T12:00:00Z',
      seal: () => sobre,
    });

    expect(item.body).toBeUndefined();
    expect(item.envelope).toEqual(sobre);
    expect(JSON.stringify(item)).not.toContain('4821');
  });

  /**
   * Si el cifrado falla —falta la clave del otro— NO se encola en claro. Un
   * fallback a texto plano sería el peor error posible: el usuario ve el
   * candado y el mensaje sale desnudo.
   */
  it('si no se puede cifrar, no encola nada', () => {
    expect(
      buildOutboxItem({
        chatId: 'c1',
        clientKey: 'k1',
        text: 'secreto',
        queuedAt: '2026-08-24T12:00:00Z',
        seal: () => null,
      })
    ).toBeNull();
  });

  it('un texto vacío no se encola', () => {
    expect(
      buildOutboxItem({ chatId: 'c1', clientKey: 'k1', text: '   ', queuedAt: 'x' })
    ).toBeNull();
  });
});

describe('a location in the queue (José 18/12: offline it failed instead of queuing)', () => {
  const place = buildLocationOutboxItem({
    chatId: 'c1',
    clientKey: 'loc-1',
    location: { lat: -12.0464, lng: -77.0428, accuracy: 12, name: 'Obra', address: 'Av. Lima' },
    queuedAt: '2026-12-18T15:00:00.000Z',
  });

  it('keeps only the coordinates: name and address resolve later', () => {
    expect(place).toEqual({ clientKey: 'loc-1', chatId: 'c1', kind: 'location', location: { lat: -12.0464, lng: -77.0428, accuracy: 12 }, queuedAt: '2026-12-18T15:00:00.000Z', attempts: 0 });
  });

  it('a live one carries its minutes', () => {
    const live = buildLocationOutboxItem({ chatId: 'c1', clientKey: 'loc-2', location: { lat: 1, lng: 2 }, liveMinutes: 60, queuedAt: '2026-12-18T15:00:00.000Z' });
    expect(live.location).toEqual({ lat: 1, lng: 2, liveMinutes: 60 });
  });

  it('enters the queue behind the queued text, in order', () => {
    const queue = enqueue(enqueue([], item({ clientKey: 'txt' })), place);
    expect(nextPending(queue)?.clientKey).toBe('txt');
    expect(nextPending(applyEffect(queue, { action: 'confirm', clientKey: 'txt', seq: 9 }))?.clientKey).toBe('loc-1');
  });

  it('without network it stays and retries, it does not fail', () => {
    expect(resolveOutcome(place, locationSendOutcome({ ok: false, status: 'network' }))).toEqual({ action: 'retry', clientKey: 'loc-1', delayMs: 1_000 });
    expect(resolveOutcome(place, locationSendOutcome({ ok: false, status: 503 })).action).toBe('retry');
  });

  it('sent, duplicate and 409 confirm it', () => {
    expect(resolveOutcome(place, locationSendOutcome({ ok: true, seq: 40, duplicate: false }))).toEqual({ action: 'confirm', clientKey: 'loc-1', seq: 40 });
    expect(resolveOutcome(place, locationSendOutcome({ ok: true, seq: 40, duplicate: true }))).toEqual({ action: 'confirm', clientKey: 'loc-1', seq: 40 });
    expect(resolveOutcome(place, locationSendOutcome({ ok: false, status: 409 })).action).toBe('confirm');
  });

  it('a 400 fails only this one; a 401 fails the session', () => {
    expect(resolveOutcome(place, locationSendOutcome({ ok: false, status: 400, message: 'En un chat secreto todavía no se comparte la ubicación.' }))).toEqual({ action: 'fail', clientKey: 'loc-1', reason: 'En un chat secreto todavía no se comparte la ubicación.' });
    expect(resolveOutcome(place, locationSendOutcome({ ok: false, status: 401 })).action).toBe('fail-all');
  });
});

describe('stickers, contacts and actions in the queue (José 18/12: every send type works offline)', () => {
  const sticker = buildStickerOutboxItem({ chatId: 'c1', clientKey: 's1', stickerId: 'st9', replyToSeq: 4, hiloDe: 2, enElChat: true, queuedAt: '2026-12-18T15:00:00.000Z' });
  const react = (clientKey: string, emoji: string | null, seq = 7) => buildActionOutboxItem({ chatId: 'c1', clientKey, kind: 'react', target: { seq, emoji }, queuedAt: '2026-12-18T15:01:00.000Z' });
  const edit = (clientKey: string, body: string) => buildActionOutboxItem({ chatId: 'c1', clientKey, kind: 'edit', target: { seq: 7, body }, queuedAt: '2026-12-18T15:02:00.000Z' });
  const removal = (clientKey: string) => buildActionOutboxItem({ chatId: 'c1', clientKey, kind: 'delete', target: { seq: 7 }, queuedAt: '2026-12-18T15:03:00.000Z' });

  it('a sticker keeps its reply and thread, a contact its name and phone', () => {
    expect(sticker).toMatchObject({ kind: 'sticker', stickerId: 'st9', replyToSeq: 4, hiloDe: 2, enElChat: true });
    expect(buildContactOutboxItem({ chatId: 'c1', clientKey: 'k', name: 'Carla', phone: '+51999', queuedAt: 'x' })).toMatchObject({ kind: 'contact', contact: { name: 'Carla', phone: '+51999' } });
    expect(buildGifOutboxItem({ chatId: 'c1', clientKey: 'g1', gifId: 'abc', replyToSeq: 3, queuedAt: 'x' })).toEqual({ clientKey: 'g1', chatId: 'c1', kind: 'gif', gifId: 'abc', replyToSeq: 3, queuedAt: 'x', attempts: 0 });
    expect(buildForwardOutboxItem({ chatId: 'c2', clientKey: 'f1', from: 'c1', seq: 5, queuedAt: 'x' })).toMatchObject({ kind: 'forward', forward: { from: 'c1', seq: 5 } });
    expect(isHttpKind('forward') && isHttpKind('gif') && isHttpKind('sticker') && isHttpKind('contact') && isHttpKind('location') && !isHttpKind('text')).toBe(true);
  });

  it('only the last reaction and the last edit of a message stay queued', () => {
    const queue = enqueueAction(enqueueAction(enqueueAction([], react('r1', '👍')), react('r2', '❤️')), react('r3', '👍', 9));
    expect(queue.map((q) => q.clientKey)).toEqual(['r2', 'r3']);
    expect(enqueueAction(enqueueAction([], edit('e1', 'uno')), edit('e2', 'dos')).map((q) => q.clientKey)).toEqual(['e2']);
  });

  it('a delete drops the queued reaction and edit, and nothing queues over it', () => {
    const queue = enqueueAction(enqueueAction(enqueueAction([], react('r1', '👍')), edit('e1', 'uno')), removal('d1'));
    expect(queue.map((q) => q.clientKey)).toEqual(['d1']);
    expect(enqueueAction(queue, react('r2', '👍')).map((q) => q.clientKey)).toEqual(['d1']);
  });

  it('a failed action is never replaced: it is the person’s to retry', () => {
    const failed = { ...react('r1', '👍'), fallo: 'No.' };
    expect(enqueueAction([failed], react('r2', '❤️')).map((q) => q.clientKey)).toEqual(['r1', 'r2']);
  });

  it('the ack becomes an outcome: ok sends, no ack waits, a refusal fails, deleting twice is fine', () => {
    expect(actionSendOutcome(react('r1', '👍'), { ok: true })).toEqual({ status: 'sent', seq: 7 });
    expect(actionSendOutcome(react('r1', '👍'), null)).toEqual({ status: 'unreachable' });
    expect(resolveOutcome(edit('e1', 'x'), actionSendOutcome(edit('e1', 'x'), { ok: false, motivo: 'Pasaron más de 15 minutos: ya no se puede editar.' })).action).toBe('fail');
    expect(actionSendOutcome(removal('d1'), { ok: false, motivo: 'Ese mensaje ya estaba eliminado.' })).toEqual({ status: 'duplicate', seq: 7 });
  });

  it('the screen sees the queued actions at once, and only on the message they target', () => {
    const messages = [
      { chatId: 'c1', seq: 7, body: 'hola', reacciones: [{ userId: 'otro', emoji: '😀' }] },
      { chatId: 'c1', seq: 8, body: 'otro' },
    ];
    const reacted = applyQueuedActions(messages, [react('r1', '👍')], 'yo');
    expect(reacted[0]?.reacciones).toEqual([{ userId: 'otro', emoji: '😀' }, { userId: 'yo', emoji: '👍', en: '2026-12-18T15:01:00.000Z' }]);
    expect(reacted[1]).toBe(messages[1]);
    expect(applyQueuedActions(messages, [react('r1', null)], 'yo')[0]?.reacciones).toEqual([{ userId: 'otro', emoji: '😀' }]);
    expect(applyQueuedActions(messages, [edit('e1', 'nuevo')], 'yo')[0]).toMatchObject({ body: 'nuevo', editedAt: '2026-12-18T15:02:00.000Z' });
    expect(applyQueuedActions(messages, [removal('d1')], 'yo')[0]).toMatchObject({ deletedAt: '2026-12-18T15:03:00.000Z', body: undefined });
    expect(applyQueuedActions(messages, [{ ...removal('d1'), fallo: 'No.' }], 'yo')).toBe(messages);
  });

  it('the edit window counts from when it was made, never from the future or a day ago', () => {
    const now = Date.parse('2026-12-18T15:30:00.000Z');
    expect(editClockOf('2026-12-18T15:05:00.000Z', now)).toBe(Date.parse('2026-12-18T15:05:00.000Z'));
    expect(editClockOf('2026-12-18T16:00:00.000Z', now)).toBe(now);
    expect(editClockOf('2026-12-17T10:00:00.000Z', now)).toBe(now);
    expect(editClockOf(undefined, now)).toBe(now);
  });
});
