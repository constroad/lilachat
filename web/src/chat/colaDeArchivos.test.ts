import { describe, expect, it, vi } from 'vitest';
import { comoMensaje, crearColaDeArchivos, type DependenciasDeLaCola } from './colaDeArchivos';
import type { ChatMessage } from './types';

const CHAT = '6a90cf9012ab34cd56ef7890';
const YO = '665f1a2b3c4d5e6f70818293';

function armar(subir?: DependenciasDeLaCola['subir']) {
  let n = 0;
  const preparado = { resolver: () => undefined as void };
  const deps: DependenciasDeLaCola = {
    subir: subir ?? vi.fn(async (p) => ({ ok: true as const, mensaje: { chatId: p.chatId, seq: 9, senderId: YO, clientKey: p.clientKey, kind: 'image', at: 'x' } as ChatMessage })),
    preparar: vi.fn(async (archivo: File) => ({ archivo, nombre: 'foto.jpg', mime: 'image/jpeg', width: 1600, height: 1200 })),
    crearVista: vi.fn(() => 'blob:vista'),
    revocarVista: vi.fn(),
    uuid: () => `clave-${++n}`,
    ahora: () => `2026-10-19T20:00:0${n}.000Z`,
  };
  return { cola: crearColaDeArchivos(deps), deps, preparado };
}

const foto = () => new File(['x'], 'IMG_1.png', { type: 'image/png' });
const esperar = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Auditoría (19/10): en la web no había burbuja hasta que subía, sin progreso, y un reintento duplicaba. */
describe('cola de archivos de la web', () => {
  it('la burbuja aparece YA, antes de comprimir y subir', () => {
    const { cola } = armar();
    void cola.encolar(CHAT, foto(), {});
    expect(cola.delChat(CHAT)).toHaveLength(1);
    expect(comoMensaje(cola.delChat(CHAT)[0]!, YO)).toMatchObject({ estado: 'enviando', senderId: YO, media: { url: 'blob:vista' } });
  });

  it('una respuesta o un hilo viaja con la subida y con la burbuja pendiente (José 10/11)', async () => {
    const { cola, deps } = armar();
    void cola.encolar(CHAT, foto(), { target: { replyToSeq: 12, hiloDe: 40, enElChat: true } });
    expect(comoMensaje(cola.delChat(CHAT)[0]!, YO)).toMatchObject({ replyToSeq: 12, hiloDe: 40, enElChat: true });
    await esperar();
    await esperar();
    expect(deps.subir).toHaveBeenCalledWith(expect.objectContaining({ target: { replyToSeq: 12, hiloDe: 40, enElChat: true } }));
  });

  it('what only lacked signal goes by itself when it returns, with its same key; a refused one does not (José 17/12)', async () => {
    const keys: string[] = [];
    const answers = [{ ok: false as const, message: 'Sin conexión.', reintentable: true }, { ok: false as const, message: 'Muy pesado.', reintentable: false }];
    const { cola } = armar(async ({ clientKey }) => (keys.push(clientKey), answers.shift() ?? { ok: true as const }));
    await cola.encolar(CHAT, foto(), {});
    await cola.encolar(CHAT, foto(), {});
    await cola.signalReturned();
    expect(keys).toEqual(['clave-1', 'clave-2', 'clave-1']);
    expect(cola.delChat(CHAT).map((one) => one.fallo)).toEqual(['Muy pesado.']);
  });

  it('al subir, entrega el confirmado ANTES de quitar la pendiente', async () => {
    const { cola } = armar();
    const vistos: number[] = [];
    cola.configurar({ alConfirmar: () => vistos.push(cola.delChat(CHAT).length) });
    await cola.encolar(CHAT, foto(), {});
    await esperar();
    expect(vistos).toEqual([1]);
    expect(cola.delChat(CHAT)).toHaveLength(0);
  });

  it('si falla queda «No se envió»; reintentar usa la MISMA clave', async () => {
    const subir = vi.fn().mockResolvedValueOnce({ ok: false, message: 'Sin conexión', reintentable: true }).mockResolvedValueOnce({ ok: true });
    const { cola } = armar(subir);
    await cola.encolar(CHAT, foto(), {});
    await esperar();
    const [pendiente] = cola.delChat(CHAT);
    expect(comoMensaje(pendiente!, YO)).toMatchObject({ estado: 'fallido', motivoDelFallo: 'Sin conexión' });
    await cola.reintentar(pendiente!.clientKey);
    await esperar();
    expect(subir.mock.calls.map((llamada) => llamada[0].clientKey)).toEqual(['clave-1', 'clave-1']);
    expect(cola.delChat(CHAT)).toHaveLength(0);
  });

  it('descartar la saca y libera la vista', async () => {
    const subir = vi.fn().mockResolvedValue({ ok: false, message: 'No', reintentable: false });
    const { cola, deps } = armar(subir);
    await cola.encolar(CHAT, foto(), {});
    await esperar();
    cola.descartar(cola.delChat(CHAT)[0]!.clientKey);
    expect(cola.delChat(CHAT)).toHaveLength(0);
    expect(deps.revocarVista).toHaveBeenCalledWith('blob:vista');
  });

  it('sube de a una y en orden', async () => {
    const orden: string[] = [];
    const subir = vi.fn(async (p: { clientKey: string }) => (orden.push(p.clientKey), { ok: true as const }));
    const { cola } = armar(subir);
    await Promise.all([cola.encolar(CHAT, foto(), {}), cola.encolar(CHAT, foto(), {})]);
    await esperar();
    await esperar();
    expect(orden).toEqual(['clave-1', 'clave-2']);
  });

  it('a video shows how far it got while it is made light, and the ring goes on from there (José 17/12)', async () => {
    let finish: () => void = () => undefined;
    const shown: (number | undefined)[] = [];
    const { cola, deps } = armar(vi.fn(async (datos) => (datos.onProgreso(0.5), shown.push(cola.delChat(CHAT)[0]!.progreso), { ok: true as const })));
    deps.preparar = (archivo, { onShare }) => new Promise((resolve) => {
      onShare(0.2);
      onShare(0.205);
      shown.push(cola.delChat(CHAT)[0]!.progreso);
      onShare(0.4);
      finish = () => resolve({ archivo, nombre: 'v.mp4', mime: 'video/mp4', width: 720, height: 1280, durationMs: 30_000 });
    });
    const going = cola.encolar(CHAT, new File(['x'], 'v.mov', { type: 'video/quicktime' }), {});
    finish();
    await going;
    expect(shown[0]).toBe(0.2);
    expect(shown[1]).toBeCloseTo(0.7);
    expect(deps.subir).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'v.mp4', mime: 'video/mp4', durationMs: 30_000 }));
  });

  it('what an earlier page left is told apart: making its video light may be what closed it', async () => {
    const { cola, deps } = armar();
    await cola.retomar([{ clientKey: 'de-antes', chatId: CHAT, archivo: foto(), nombre: 'v.mp4', mime: 'video/mp4', vista: null, queuedAt: 'x', preparando: true }]);
    expect(deps.preparar).toHaveBeenCalledWith(expect.any(File), expect.objectContaining({ takenUp: true }));
  });

  it('the × calls off the one going up and the next one goes (17/12)', async () => {
    let signal: AbortSignal | undefined;
    const upload = vi.fn((datos: Parameters<DependenciasDeLaCola['subir']>[0]): ReturnType<DependenciasDeLaCola['subir']> => {
      if (datos.clientKey !== 'clave-1') return Promise.resolve({ ok: true });
      signal = datos.signal!;
      datos.onProgreso(0.5);
      return new Promise((resolve) => datos.signal!.addEventListener('abort', () => resolve({ ok: false, message: 'Se canceló el envío.', reintentable: false })));
    });
    const { cola } = armar(upload);
    void cola.encolar(CHAT, foto(), {});
    void cola.encolar(CHAT, foto(), {});
    await vi.waitFor(() => expect(signal).toBeDefined());
    cola.cancel('clave-1');
    expect(signal!.aborted).toBe(true);
    expect(cola.tiene('clave-1')).toBe(false);
    await vi.waitFor(() => expect(cola.delChat(CHAT)).toHaveLength(0));
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('called off while its video was being made light, it never goes up', async () => {
    const { cola, deps } = armar();
    deps.preparar = (archivo, { signal }) => new Promise((resolve) => signal.addEventListener('abort', () => resolve({ archivo, nombre: 'v.mov', mime: 'video/quicktime' })));
    const going = cola.encolar(CHAT, foto(), {});
    cola.cancel('clave-1');
    await going;
    expect(deps.subir).not.toHaveBeenCalled();
    expect(cola.delChat(CHAT)).toHaveLength(0);
  });

  it('with every byte up it is too late: the message is being made', async () => {
    const { cola } = armar(vi.fn((datos) => (datos.onProgreso(1), new Promise<never>(() => undefined))));
    void cola.encolar(CHAT, foto(), {});
    await vi.waitFor(() => expect(cola.delChat(CHAT)[0]?.progreso).toBe(1));
    cola.cancel('clave-1');
    expect(cola.tiene('clave-1')).toBe(true);
  });
});
