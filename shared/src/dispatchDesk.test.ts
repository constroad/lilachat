import { describe, expect, it, vi } from 'vitest';
import { DispatchDesk, waitsForSignal } from './dispatchDesk.js';
import { rawDispatch, rawQueue } from './plantDispatch.fixture.js';

type Raw = Record<string, unknown>;
const file = { id: 'f1', nombre: 'Carga', tipo: 'foto', clase: 'evidencia', url: 'https://x/a.jpg', miniaturaUrl: 'https://x/s.jpg', descargaUrl: 'https://x/d' };
const ticket = { url: 'https://portal.constroad.com/api/x', method: 'POST', fields: {}, fileField: 'file', expiresAt: '2026-12-16T13:00:00.000Z', maxBytes: 10, maxSeconds: 60, mimeTypes: ['image/jpeg'] };
const refused = (code: string) => ({ error: 'refused', code, message: 'Texto que vino.' });

/** A small Portal: one unit that changes with the writes. */
function plant(over: Raw = {}) {
  let unit: Raw = rawDispatch({ evidencias: 1, ...over });
  const calls: { tool: string; args: Raw }[] = [];
  const answers: Record<string, (args: Raw) => unknown> = {
    cola_de_despachos: (args) => ({ data: rawQueue({ despachos: [unit], ...(args.despachoId ? { archivos: [file] } : {}) }) }),
    opciones_de_despacho: () => ({ data: { volquetes: [{ id: 't1', placa: 'ABC-123', m3: 15, cubicado: true }], choferes: [] } }),
    subir_evidencia_de_despacho: () => ({ data: { upload: ticket } }),
    cambiar_archivo_de_despacho: () => ({ data: {} }),
    terminar_despacho: () => ((unit = { ...unit, estado: 'despachado', falta: [] }), { data: { despacho: unit } }),
    preparar_despacho: (args) => ((unit = { ...unit, temperatura: args.temperatura ?? null }), { data: { despacho: unit } }),
    cancelar_despacho: () => ((unit = { ...unit, estado: 'pendiente', volquete: null }), { data: { despacho: unit } }),
  };
  let ids = 0;
  const desk = new DispatchDesk({ send: async (tool, args) => (calls.push({ tool, args }), answers[tool]?.(args) ?? null), newId: () => `n${(ids += 1)}`, wait: async () => undefined }, '2026-12-16');
  const opened = async () => {
    await desk.load();
    await desk.open('d1');
    calls.length = 0;
    return desk;
  };
  return { desk, answers, calls, opened, count: (tool: string) => calls.filter((one) => one.tool === tool).length };
}

describe('the dispatches\' desk', () => {
  it('opens a unit with its photos and its company\'s options; reading the day again keeps them', async () => {
    const { desk, opened } = plant();
    await opened();
    expect([desk.unit?.files?.length, desk.state.options.a?.trucks.length]).toEqual([1, 1]);
    await desk.load();
    expect(desk.unit?.files).toHaveLength(1);
  });

  it('two taps on «Confirmar salida» leave once, and the last unit asks for the closing', async () => {
    const { desk, opened, count } = plant();
    await opened();
    const [first, second] = await Promise.all([desk.finish(), desk.finish()]);
    expect([first, second, count('terminar_despacho'), desk.unit?.state]).toEqual([{ last: true }, null, 1, 'dispatched']);
  });

  it('a unit that left goes back to the queue with its plate; the order\'s last one, after its closing', async () => {
    const usual = plant({ alTerminar: { vale: true, ultimaUnidad: false } });
    await usual.opened();
    expect(await usual.desk.finish()).toEqual({ last: false });
    expect(usual.desk.state).toMatchObject({ unitId: null, notice: { message: expect.stringMatching(/salió\. Vale generado\.$/) } });
    const closing = plant();
    await closing.opened();
    await closing.desk.finish();
    expect(closing.desk.state.unitId).toBe('d1');
    closing.desk.leaveFinished();
    expect(closing.desk.state.unitId).toBeNull();
  });

  it('without signal the photo says it waits here, not that it may be saved', async () => {
    const { desk, answers, opened } = plant();
    await opened();
    answers.subir_evidencia_de_despacho = () => null;
    expect(await desk.upload({ kind: 'photo', thermometer: false, preview: 'a', send: async () => ({ ok: true }) })).toBe(false);
    expect(desk.state.uploads[0]?.failed).toBe('Sin conexión con Portal. Queda guardada aquí para subirla después.');
    expect(waitsForSignal(desk.state.uploads[0]!)).toBe(true);
  });

  it('a shot of the open camera taken without signal is kept, not failed (E2E 17/12)', async () => {
    const { desk, answers, opened } = plant();
    await opened();
    await desk.open('d1');
    answers.subir_evidencia_de_despacho = () => null;
    const receipt = desk.uploadForBurst({ kind: 'photo', thermometer: false, preview: 'a', send: async () => ({ ok: true }) });
    expect(await receipt.sent).toBe('kept');
    answers.subir_evidencia_de_despacho = () => ({ error: 'x', code: 'x', message: 'No se pudo.' });
    const refused = desk.uploadForBurst({ kind: 'photo', thermometer: false, preview: 'b', send: async () => ({ ok: true }) });
    expect(await refused.sent).toBe(false);
  });

  it('what was left on the device goes by itself with its same key, once, and a full disk stops no photo', async () => {
    const { desk, opened } = plant();
    await opened();
    const send = vi.fn(async (_upload: unknown, _id: string) => ({ ok: send.mock.calls.length > 1 }));
    const forget = vi.fn(async () => undefined);
    const kept = { id: 'left-1', dispatchId: 'd1', asked: { kind: 'photo' as const, thermometer: false, preview: 'file://a', send, forget } };
    await desk.resume([kept]);
    await desk.resume([kept]);
    expect([desk.state.uploads.map((one) => one.id), send.mock.calls.map((call) => call[1])]).toEqual([['left-1'], ['left-1']]);
    await desk.retryUploads();
    expect([desk.state.uploads, send.mock.calls.length, forget.mock.calls]).toEqual([[], 2, [['left-1']]]);
    expect(await desk.upload({ kind: 'photo', thermometer: false, preview: 'b', send, keep: async () => Promise.reject(new Error('full')) })).toBe(true);
  });

  it('a photo that already landed and is read again from the phone goes no second time (E2E 17/12)', async () => {
    const { desk, opened } = plant();
    await opened();
    const send = vi.fn(async () => ({ ok: true }));
    const forget = vi.fn(async () => undefined);
    const kept = { id: 'left-2', dispatchId: 'd1', asked: { kind: 'photo' as const, thermometer: false, preview: 'file://a', send, forget } };
    await desk.resume([kept]);
    // Its copy on the phone was not gone yet when the signal came back again.
    await desk.resume([kept]);
    expect([send.mock.calls.length, desk.state.uploads, forget.mock.calls.length]).toEqual([1, [], 2]);
  });

  it('a refusal is said and the unit stays as Portal has it', async () => {
    const { desk, opened, answers } = plant();
    await opened();
    answers.preparar_despacho = () => refused('dato_invalido');
    expect(await desk.temperature(146, 'manual')).toBe(false);
    expect(desk.state).toMatchObject({ busy: null, notice: { message: 'Texto que vino.', failed: true } });
    expect(desk.unit?.temperature).toBeNull();
  });

  it('losing the access with the screen open closes it: nothing else is offered', async () => {
    const { desk, opened, answers } = plant();
    await opened();
    answers.terminar_despacho = () => refused('dispatch_access_required');
    await desk.finish();
    expect(desk.state).toMatchObject({ queue: null, unitId: null, closed: 'Ya no tienes acceso a Despachos aquí. Pídeselo a un admin del espacio.' });
  });

  it('a photo is drawn while it goes; failed, it waits for another try with its same key', async () => {
    const { desk, opened } = plant();
    await opened();
    const send = vi.fn().mockResolvedValueOnce({ ok: false, message: 'Sin señal' }).mockResolvedValueOnce({ ok: true });
    const keep = vi.fn(async () => undefined);
    const forget = vi.fn(async () => undefined);
    expect(await desk.upload({ kind: 'photo', thermometer: false, preview: 'file://a', send, keep, forget })).toBe(false);
    expect([keep.mock.calls, forget.mock.calls.length]).toEqual([[[desk.state.uploads[0]!.id, 'd1']], 0]);
    expect(desk.state.uploads).toMatchObject([{ preview: 'file://a', failed: 'Sin señal' }]);
    expect(await desk.retryUpload(desk.state.uploads[0]!.id)).toBe(true);
    expect(desk.state.uploads).toEqual([]);
    expect(forget).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![1]).toBe(send.mock.calls[1]![1]);
  });

  it.each([[{ ok: false, message: 'Sin conexión', unanswered: true as const }, 2, true], [{ ok: false, message: 'Pesa demasiado' }, 1, false]])('%o: a fallen connection is tried once more by itself, a refusal is not', async (first, times, done) => {
    const { desk, opened } = plant();
    await opened();
    const send = vi.fn().mockResolvedValueOnce(first).mockResolvedValue({ ok: true });
    expect(await desk.upload({ kind: 'photo', thermometer: true, preview: 'a', send })).toBe(done);
    expect(send).toHaveBeenCalledTimes(times);
    expect(new Set(send.mock.calls.map((call) => call[1])).size).toBe(1);
  });

  it('a removed photo can come back; a canceled unit returns to the queue', async () => {
    const { desk, opened, calls } = plant();
    await opened();
    await desk.removeFile({ id: 'f1', kind: 'photo' });
    expect(desk.state.notice).toEqual({ message: 'Foto eliminada', undo: 'f1' });
    await desk.undoRemove('f1');
    expect(calls.filter((one) => one.tool === 'cambiar_archivo_de_despacho').map((one) => one.args.accion)).toEqual(['quitar', 'restaurar']);
    await desk.cancel();
    expect([desk.state.unitId, desk.state.queue?.dispatches[0]?.state]).toEqual([null, 'pending']);
  });

  it('the day changed while one was coming: the old answer does not fill the new day', async () => {
    const { desk } = plant();
    await Promise.all([desk.load('2026-12-15'), desk.load('2026-12-14')]);
    expect(desk.state.day).toBe('2026-12-14');
  });

  it('without the queue it says why, not an empty day', async () => {
    const { desk, answers } = plant();
    answers.cola_de_despachos = () => null;
    await desk.load();
    expect(desk.state).toMatchObject({ queue: null, loading: false, failed: 'No pudimos leer los despachos. Revisa tu señal y actualiza.' });
  });
});
