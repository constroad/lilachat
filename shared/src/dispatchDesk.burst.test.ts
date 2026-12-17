import { describe, expect, it, vi } from 'vitest';
import { DispatchDesk, type UploadAsked, type UploadSent } from './dispatchDesk.js';
import { rawDispatch, rawQueue } from './plantDispatch.fixture.js';

type Raw = Record<string, unknown>;
const fileOf = (id: string) => ({ id, nombre: id, tipo: 'foto', clase: 'evidencia', url: 'https://x/a.jpg', miniaturaUrl: 'https://x/s.jpg', descargaUrl: 'https://x/d' });
const ticket = { url: 'https://portal.constroad.com/api/x', method: 'POST', fields: {}, fileField: 'file', expiresAt: '2026-12-17T13:00:00.000Z', maxBytes: 10, maxSeconds: 60, mimeTypes: ['image/jpeg'] };

/** A unit whose files grow with each upload that lands. */
async function plant() {
  const files = [fileOf('old')];
  const removed: unknown[] = [];
  const answers: Record<string, (args: Raw) => unknown> = {
    cola_de_despachos: (args) => ({ data: rawQueue({ despachos: [rawDispatch({ evidencias: files.length })], ...(args.despachoId ? { archivos: [...files] } : {}) }) }),
    opciones_de_despacho: () => ({ data: { volquetes: [], choferes: [] } }),
    subir_evidencia_de_despacho: () => ({ data: { upload: ticket } }),
    cambiar_archivo_de_despacho: (args) => (removed.push(args.archivoId), files.splice(files.findIndex((one) => one.id === args.archivoId), 1), { data: {} }),
  };
  let ids = 0;
  const desk = new DispatchDesk({ send: async (tool, args) => answers[tool]?.(args) ?? null, newId: () => `n${(ids += 1)}`, wait: async () => undefined }, '2026-12-17');
  await desk.load();
  await desk.open('d1');
  const lands = (id: string, answer: UploadSent = { ok: true }) => async (): Promise<UploadSent> => (files.push(fileOf(id)), answer);
  return { desk, files, removed, lands, answers };
}
const shot = (send: UploadAsked['send'], over: Partial<UploadAsked> = {}): UploadAsked => ({ kind: 'photo', thermometer: false, preview: 'file://a', send, ...over });
/** A send that waits for the test to say how it went. */
function held() {
  let settle: (sent: UploadSent) => void = () => undefined;
  const send = vi.fn(() => new Promise<UploadSent>((resolve) => (settle = resolve)));
  return { send, settle: (sent: UploadSent) => settle(sent) };
}

describe('the shots of the camera that stays open (José 17/12)', () => {
  it('all are drawn and kept at once, and go up one after another', async () => {
    const { desk, lands } = await plant();
    const first = held();
    const second = vi.fn(lands('b'));
    const keep = vi.fn(async () => undefined);
    const receipts = [desk.uploadForBurst(shot(first.send, { keep })), desk.uploadForBurst(shot(second, { keep }))];
    await vi.waitFor(() => expect(first.send).toHaveBeenCalled());
    expect([desk.state.uploads.length, keep.mock.calls.length, second.mock.calls.length]).toEqual([2, 2, 0]);
    first.settle({ ok: true });
    expect(await Promise.all(receipts.map((one) => one.sent))).toEqual([true, true]);
    expect(desk.state.uploads).toEqual([]);
  });

  it('one that waits its turn, or failed, is taken back without touching Portal', async () => {
    const { desk, removed } = await plant();
    const first = held();
    const second = vi.fn();
    const forget = vi.fn(async () => undefined);
    const failed = desk.uploadForBurst(shot(first.send));
    const waiting = desk.uploadForBurst(shot(second, { forget }));
    waiting.remove?.();
    await vi.waitFor(() => expect(first.send).toHaveBeenCalled());
    first.settle({ ok: false, message: 'No entra' });
    expect([await failed.sent, await waiting.sent, second.mock.calls.length, forget.mock.calls.length]).toEqual([false, false, 0, 1]);
    failed.remove?.();
    expect([desk.state.uploads, removed]).toEqual([[], []]);
  });

  it('one that landed leaves Portal by the id of its answer', async () => {
    const { desk, removed, lands } = await plant();
    const receipt = desk.uploadForBurst(shot(lands('a', { ok: true, fileId: 'a' })));
    await receipt.sent;
    receipt.remove?.();
    await vi.waitFor(() => expect(desk.state.notice).toEqual({ message: 'Foto eliminada', undo: 'a' }));
    expect(removed).toEqual(['a']);
  });

  it('without its id, it is the only new file that is not another shot\'s', async () => {
    const { desk, removed, lands } = await plant();
    const receipts = ['a', 'b', 'c'].map((id) => desk.uploadForBurst(shot(lands(id))));
    await Promise.all(receipts.map((one) => one.sent));
    receipts[1]!.remove?.();
    receipts[2]!.remove?.();
    await vi.waitFor(() => expect(removed).toEqual(['b', 'c']));
  });

  it('somebody else\'s file came in between: nothing is guessed, the person removes it from the list', async () => {
    const { desk, files, removed, lands } = await plant();
    const receipt = desk.uploadForBurst(shot(async (...args) => (files.push(fileOf('theirs')), lands('a')().then((sent) => (void args, sent)))));
    await receipt.sent;
    receipt.remove?.();
    await vi.waitFor(() => expect(desk.state.notice).toEqual({ message: 'Quítala desde la lista', failed: true }));
    expect(removed).toEqual([]);
  });

  it('taken back while it goes up: it leaves Portal as soon as it lands', async () => {
    const { desk, files, removed } = await plant();
    const going = held();
    const receipt = desk.uploadForBurst(shot(going.send));
    await vi.waitFor(() => expect(going.send).toHaveBeenCalled());
    receipt.remove?.();
    files.push(fileOf('a'));
    going.settle({ ok: true, fileId: 'a' });
    await receipt.sent;
    expect([removed, desk.state.uploads]).toEqual([['a'], []]);
  });

  it('a send that breaks is marked failed, stays in the list and the next one goes', async () => {
    const { desk, lands } = await plant();
    const broken = desk.uploadForBurst(shot(async () => Promise.reject(new Error('no file'))));
    const next = desk.uploadForBurst(shot(lands('b')));
    expect([await broken.sent, await next.sent]).toEqual([false, true]);
    expect(desk.state.uploads).toMatchObject([{ failed: 'No se pudo subir. Toca para intentarlo de nuevo.' }]);
  });

  it('without a unit open there is nothing to send', async () => {
    const { desk, lands } = await plant();
    desk.close();
    const receipt = desk.uploadForBurst(shot(lands('a')));
    expect([await receipt.sent, receipt.remove]).toEqual([false, undefined]);
  });
});
