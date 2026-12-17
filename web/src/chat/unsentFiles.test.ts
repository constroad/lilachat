import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeCaches } from '../test/fakeCaches';
import type { DatosDeSubida, OpcionesDePreparar, ResultadoDeSubida } from './colaDeArchivos';

/** 16/12: an attachment still going up was lost on closing the web, whatever the browser's storage did. */
const CHAT = '6a90cf9012ab34cd56ef7890';
const photo = (name = 'obra.png') => new File(['pixels'], name, { type: 'image/png' });

/** A page just opened: nothing of the last one is left but what the browser kept. */
const asItIs = async (file: File) => ({ archivo: file as Blob, nombre: file.name, mime: file.type });
async function openPage(upload: (sent: DatosDeSubida) => Promise<ResultadoDeSubida>, userId = 'me', prepare: (file: File, options: OpcionesDePreparar) => ReturnType<typeof asItIs> = asItIs) {
  vi.resetModules();
  const [{ crearColaDeArchivos }, files, work, stamps] = [await import('./colaDeArchivos'), await import('./unsentFiles'), await import('../local/unsavedWork'), await import('./camera/shotStamp')];
  let n = 0;
  const queue = crearColaDeArchivos({ subir: upload, preparar: prepare, crearVista: () => 'blob:view', revocarVista: () => undefined, uuid: () => `${name()}-${++n}`, ahora: () => new Date().toISOString(), guardar: files.keepFile, soltar: files.dropFile });
  renderHook(() => files.useUnsentFiles(queue, { jwt: 'jwt', userId, base: null }));
  return { queue, work, stamps };
}
let page = 0;
const name = () => `page${page}`;
const stuck = () => new Promise<ResultadoDeSubida>(() => undefined);

describe('a file still going up when the web closes', () => {
  let store: ReturnType<typeof fakeCaches>;
  beforeEach(() => {
    page += 1;
    store = fakeCaches();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('goes by itself on the next page, with the same key and all it carried, and then leaves nothing', async () => {
    const first = await openPage(stuck);
    void first.queue.encolar(CHAT, first.stamps.withStamp(photo(), { place: 'Obra' } as never), { caption: 'Avance ñ', target: { replyToSeq: 7 } });
    await waitFor(() => expect(store.kept()).toHaveLength(1));
    await waitFor(() => expect(first.work.hasUnsavedWork()).toBe(false));
    const { clientKey } = first.queue.delChat(CHAT)[0]!;

    const upload = vi.fn(async (_sent: DatosDeSubida): Promise<ResultadoDeSubida> => ({ ok: true }));
    const next = await openPage(upload);
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    const sent = upload.mock.calls[0]![0];
    expect(sent).toMatchObject({ chatId: CHAT, clientKey, nombre: 'obra.png', caption: 'Avance ñ', target: { replyToSeq: 7 } });
    expect([sent.archivo.type, sent.archivo.size, next.stamps.stampOfFile(sent.archivo as File)]).toEqual(['image/png', 6, { place: 'Obra' }]);
    await waitFor(() => expect(store.kept()).toEqual([]));
    expect(next.queue.delChat(CHAT)).toEqual([]);
  });

  it('closed while it was still being compressed: the next page compresses it and sends it (José 17/12)', async () => {
    const first = await openPage(stuck, 'me', () => new Promise(() => undefined));
    void first.queue.encolar(CHAT, photo(), { hd: true, caption: 'Avance' });
    await waitFor(() => expect(store.kept()).toHaveLength(1));
    await waitFor(() => expect(first.work.hasUnsavedWork()).toBe(false));

    const prepare = vi.fn(async (_file: File, _options: OpcionesDePreparar) => ({ archivo: new Blob(['less'], { type: 'image/jpeg' }) as Blob, nombre: 'obra.jpg', mime: 'image/jpeg' }));
    const upload = vi.fn(async (_sent: DatosDeSubida): Promise<ResultadoDeSubida> => ({ ok: true }));
    await openPage(upload, 'me', prepare);
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(prepare.mock.calls[0]).toEqual([expect.objectContaining({ name: 'obra.png', size: 6 }), expect.objectContaining({ hd: true, takenUp: true })]);
    expect(upload.mock.calls[0]![0]).toMatchObject({ nombre: 'obra.jpg', caption: 'Avance', archivo: expect.objectContaining({ size: 4 }) });
    await waitFor(() => expect(store.kept()).toEqual([]));
  });

  it('one that failed comes back too; discarded, it does not', async () => {
    const first = await openPage(async () => ({ ok: false, message: 'Sin conexión', reintentable: true }));
    await first.queue.encolar(CHAT, photo(), {});
    await waitFor(() => expect(store.kept()).toHaveLength(1));
    const next = await openPage(stuck);
    await waitFor(() => expect(next.queue.delChat(CHAT)).toHaveLength(1));
    next.queue.descartar(next.queue.delChat(CHAT)[0]!.clientKey);
    await waitFor(() => expect(store.kept()).toEqual([]));
  });

  it('is nobody else’s: another person in the browser does not send it', async () => {
    const first = await openPage(stuck);
    void first.queue.encolar(CHAT, photo(), {});
    await waitFor(() => expect(store.kept()).toHaveLength(1));
    const upload = vi.fn(stuck);
    await openPage(upload, 'someone-else');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(upload).not.toHaveBeenCalled();
  });

  it('a browser that does not keep it: the person is told what is missing until it is sent', async () => {
    store.open.mockRejectedValue(new Error('QuotaExceededError'));
    let arrive: (result: ResultadoDeSubida) => void = () => undefined;
    const { queue, work } = await openPage(() => new Promise((resolve) => (arrive = resolve)));
    void queue.encolar(CHAT, photo(), {});
    await waitFor(() => expect(work.refusedText()).toBe('1 archivo'));
    arrive({ ok: true });
    await waitFor(() => expect(work.hasUnsavedWork()).toBe(false));
  });
});
