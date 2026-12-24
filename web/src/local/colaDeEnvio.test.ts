import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { BLOCKED_SEND_UNDELIVERED, type OutboxItem, type SendOutcome } from '@lilachat/shared';
import { BaseLocal } from './baseLocal';
import { drenarCola, encolarEnvio, reintentarEnvio, descartarEnvio, retryBlockRefusedSends } from './colaDeEnvio';
import { mensajesDelChat } from './mensajesLocales';

let base: BaseLocal;
let numero = 0;
const nuevaBase = () => (base = new BaseLocal(`cola-${(numero += 1)}`));

afterEach(async () => {
  base.close();
  await base.delete();
});

const envio = (clientKey: string, queuedAt = '2026-10-19T15:00:00.000Z'): OutboxItem => ({
  clientKey,
  chatId: 'c1',
  kind: 'text',
  body: `texto ${clientKey}`,
  queuedAt,
  attempts: 0,
});

/** Un «server» que contesta lo que se le diga, en orden. */
function server(respuestas: SendOutcome[]) {
  const recibidos: string[] = [];
  return {
    recibidos,
    enviar: async (item: OutboxItem): Promise<SendOutcome> => {
      recibidos.push(item.clientKey);
      return respuestas.shift() ?? { status: 'unreachable' };
    },
  };
}

describe('encolarEnvio', () => {
  it('tocar enviar dos veces con la misma clave no lo encola dos veces', async () => {
    nuevaBase();
    await encolarEnvio(base, envio('a'));
    await encolarEnvio(base, envio('a'));

    expect(await base.cola.count()).toBe(1);
  });
});

describe('drenarCola', () => {
  it('manda en orden y, confirmado, pasa a los mensajes con el seq del server', async () => {
    nuevaBase();
    await encolarEnvio(base, envio('a', '2026-10-19T15:00:01.000Z'));
    await encolarEnvio(base, envio('b', '2026-10-19T15:00:02.000Z'));
    const { recibidos, enviar } = server([{ status: 'sent', seq: 10 }, { status: 'sent', seq: 11 }]);

    await drenarCola({ base, yo: 'u1', enviar });

    expect(recibidos).toEqual(['a', 'b']);
    expect(await base.cola.count()).toBe(0);
    const mensajes = await mensajesDelChat(base, 'c1', 10);
    expect(mensajes.map((m) => [m.seq, m.clientKey, m.senderId])).toEqual([
      [10, 'a', 'u1'],
      [11, 'b', 'u1'],
    ]);
  });

  it('el duplicado del server es ÉXITO', async () => {
    nuevaBase();
    await encolarEnvio(base, envio('a'));

    await drenarCola({ base, yo: 'u1', enviar: server([{ status: 'duplicate', seq: 7 }]).enviar });

    expect(await base.cola.count()).toBe(0);
  });

  it('sin red se detiene, suma el intento y dice cuándo reintentar', async () => {
    nuevaBase();
    await encolarEnvio(base, envio('a'));
    await encolarEnvio(base, envio('b'));
    const { recibidos, enviar } = server([{ status: 'unreachable' }]);

    const resultado = await drenarCola({ base, yo: 'u1', enviar });

    expect(recibidos).toEqual(['a']);
    expect(resultado.reintentarEn).toBe(1_000);
    expect((await base.cola.get('a'))?.attempts).toBe(1);
  });

  it('un rechazo permanente queda fallido con su motivo y NO traba a los de atrás', async () => {
    nuevaBase();
    await encolarEnvio(base, envio('a', '2026-10-19T15:00:01.000Z'));
    await encolarEnvio(base, envio('b', '2026-10-19T15:00:02.000Z'));
    const { recibidos, enviar } = server([
      { status: 'rejected', httpStatus: 403, message: 'Ya no eres miembro' },
      { status: 'sent', seq: 3 },
    ]);

    await drenarCola({ base, yo: 'u1', enviar });

    expect(recibidos).toEqual(['a', 'b']);
    expect((await base.cola.get('a'))?.fallo).toBe('Ya no eres miembro');
  });

  it('401 marca todo como fallido y no borra nada', async () => {
    nuevaBase();
    await encolarEnvio(base, envio('a'));
    await encolarEnvio(base, envio('b'));

    await drenarCola({ base, yo: 'u1', enviar: server([{ status: 'unauthorized' }]).enviar });

    const cola = await base.cola.toArray();
    expect(cola).toHaveLength(2);
    expect(cola.every((item) => item.fallo)).toBe(true);
  });

  it('dos drenados a la vez no mandan dos veces lo mismo', async () => {
    nuevaBase();
    await encolarEnvio(base, envio('a'));
    const { recibidos, enviar } = server([{ status: 'sent', seq: 1 }, { status: 'sent', seq: 2 }]);

    await Promise.all([drenarCola({ base, yo: 'u1', enviar }), drenarCola({ base, yo: 'u1', enviar })]);

    expect(recibidos).toEqual(['a']);
  });
});

describe('reintentar y descartar un fallido', () => {
  it('reintentar le quita la marca y pone los intentos en cero', async () => {
    nuevaBase();
    await base.cola.put({ ...envio('a'), attempts: 3, fallo: 'No' });

    await reintentarEnvio(base, 'a');

    const item = await base.cola.get('a');
    expect(item?.fallo).toBeUndefined();
    expect(item?.attempts).toBe(0);
  });

  it('descartar lo saca para siempre', async () => {
    nuevaBase();
    await base.cola.put({ ...envio('a'), fallo: 'No' });

    await descartarEnvio(base, 'a');

    expect(await base.cola.count()).toBe(0);
  });
});

describe('a location in the web queue (José 18/12: offline it failed instead of queuing)', () => {
  const place: OutboxItem = { clientKey: 'loc', chatId: 'c1', kind: 'location', location: { lat: -12.1, lng: -77 }, queuedAt: '2026-12-18T15:00:00.000Z', attempts: 0 };

  it('waits without network behind the text, then leaves in order and lands with its place', async () => {
    nuevaBase();
    await encolarEnvio(base, envio('txt', '2026-12-18T14:59:00.000Z'));
    await encolarEnvio(base, place);
    expect((await drenarCola({ base, yo: 'u1', enviar: server([]).enviar })).reintentarEn).toBeGreaterThan(0);
    expect(await base.cola.count()).toBe(2);
    const vuelta = server([{ status: 'sent', seq: 1 }, { status: 'sent', seq: 2 }]);
    await drenarCola({ base, yo: 'u1', enviar: vuelta.enviar });
    expect(vuelta.recibidos).toEqual(['txt', 'loc']);
    expect((await mensajesDelChat(base, 'c1', 50)).find((m) => m.seq === 2)?.location).toEqual({ lat: -12.1, lng: -77, accuracy: undefined });
  });

  it('a confirm with no seq (409) leaves the queue and writes no message 0', async () => {
    nuevaBase();
    await encolarEnvio(base, place);
    await drenarCola({ base, yo: 'u1', enviar: server([{ status: 'duplicate', seq: 0 }]).enviar });
    expect(await base.cola.count()).toBe(0);
    expect(await mensajesDelChat(base, 'c1', 50)).toEqual([]);
  });
});

describe('reactions, edits and deletes in the web queue (José 18/12)', () => {
  const accion = (clientKey: string, kind: 'react' | 'edit' | 'delete', target: OutboxItem['target'], queuedAt = '2026-12-18T15:00:00.000Z'): OutboxItem => ({ clientKey, chatId: 'c1', kind, target, queuedAt, attempts: 0 });
  const guardado = { chatId: 'c1', seq: 7, senderId: 'u1', clientKey: 'k7', kind: 'text', body: 'hola', at: '2026-12-18T14:55:00.000Z' };

  it('only the last reaction of a message stays queued, and it lands in the base when it leaves', async () => {
    nuevaBase();
    await base.mensajes.put(guardado);
    await encolarEnvio(base, accion('r1', 'react', { seq: 7, emoji: '👍' }));
    await encolarEnvio(base, accion('r2', 'react', { seq: 7, emoji: '❤️' }));
    expect((await base.cola.toArray()).map((q) => q.clientKey)).toEqual(['r2']);
    await drenarCola({ base, yo: 'u1', enviar: server([{ status: 'sent', seq: 7 }]).enviar });
    expect(await base.cola.count()).toBe(0);
    expect((await base.mensajes.get(['c1', 7]))?.reacciones).toEqual([{ userId: 'u1', emoji: '❤️', en: '2026-12-18T15:00:00.000Z' }]);
  });

  it('an edit and a delete reach the saved message once confirmed', async () => {
    nuevaBase();
    await base.mensajes.put(guardado);
    await encolarEnvio(base, accion('e1', 'edit', { seq: 7, body: 'chau' }));
    await drenarCola({ base, yo: 'u1', enviar: server([{ status: 'sent', seq: 7 }]).enviar });
    expect(await base.mensajes.get(['c1', 7])).toMatchObject({ body: 'chau', editedAt: '2026-12-18T15:00:00.000Z' });
    await encolarEnvio(base, accion('d1', 'delete', { seq: 7 }, '2026-12-18T15:10:00.000Z'));
    await drenarCola({ base, yo: 'u1', enviar: server([{ status: 'sent', seq: 7 }]).enviar });
    const lapida = await base.mensajes.get(['c1', 7]);
    expect(lapida?.deletedAt).toBe('2026-12-18T15:10:00.000Z');
    expect(lapida?.body).toBeUndefined();
  });

  it('a refused action leaves the queue and says why, without blocking the next', async () => {
    nuevaBase();
    await encolarEnvio(base, accion('e1', 'edit', { seq: 7, body: 'tarde' }, '2026-12-18T15:00:00.000Z'));
    await encolarEnvio(base, envio('txt', '2026-12-18T15:01:00.000Z'));
    const motivos: string[] = [];
    const respuesta = server([{ status: 'rejected', httpStatus: 400, message: 'Pasaron más de 15 minutos: ya no se puede editar.' }, { status: 'sent', seq: 8 }]);
    await drenarCola({ base, yo: 'u1', enviar: respuesta.enviar, alFallarAccion: (motivo) => motivos.push(motivo) });
    expect(motivos).toEqual(['Pasaron más de 15 minutos: ya no se puede editar.']);
    expect(respuesta.recibidos).toEqual(['e1', 'txt']);
    expect(await base.cola.count()).toBe(0);
  });

  it('a sticker waiting for the signal is never written as a message of its own', async () => {
    nuevaBase();
    await encolarEnvio(base, { clientKey: 's1', chatId: 'c1', kind: 'sticker', stickerId: 'st9', queuedAt: '2026-12-18T15:00:00.000Z', attempts: 0 });
    await drenarCola({ base, yo: 'u1', enviar: server([{ status: 'sent', seq: 9 }]).enviar });
    expect(await mensajesDelChat(base, 'c1', 50)).toEqual([]);
  });
});

describe('retryBlockRefusedSends (Aracely 24/12)', () => {
  it('what a block refused goes again once the block lifts; other refusals and other chats stay', async () => {
    // Arrange: refused while José blocked her
    nuevaBase();
    await encolarEnvio(base, envio('llegas'));
    await encolarEnvio(base, { ...envio('otro-chat', '2026-10-19T15:00:01.000Z'), chatId: 'c2' });
    await encolarEnvio(base, envio('secreto', '2026-10-19T15:00:02.000Z'));
    const blocked = server([
      { status: 'rejected', httpStatus: 403, message: BLOCKED_SEND_UNDELIVERED },
      { status: 'rejected', httpStatus: 403, message: BLOCKED_SEND_UNDELIVERED },
      { status: 'rejected', httpStatus: 403, message: 'Este chat es secreto: solo acepta mensajes cifrados.' },
    ]);
    await drenarCola({ base, yo: 'yo', enviar: blocked.enviar });
    // Act: José unblocks and the chat c1 changes
    await retryBlockRefusedSends(base, 'c1');
    const open = server([{ status: 'sent', seq: 7 }]);
    await drenarCola({ base, yo: 'yo', enviar: open.enviar });
    // Assert
    expect(open.recibidos).toEqual(['llegas']);
    expect((await base.cola.toArray()).map((item) => [item.clientKey, item.fallo])).toEqual([
      ['otro-chat', BLOCKED_SEND_UNDELIVERED],
      ['secreto', 'Este chat es secreto: solo acepta mensajes cifrados.'],
    ]);
    // Without a chat (a reconnect), every chat's block refusals go again
    await retryBlockRefusedSends(base);
    expect((await base.cola.get('otro-chat'))?.fallo).toBeUndefined();
  });
});
