import { describe, expect, it } from 'vitest';
import { askUpload, readQueue, writeDispatch, type DispatchPort } from './dispatchCalls.js';
import { rawDispatch, rawQueue } from './plantDispatch.fixture.js';

const refused = (code: string) => ({ error: 'refused', code, message: 'Texto que vino.' });
const upload = { url: 'https://portal.constroad.com/api/x', method: 'POST', fields: {}, fileField: 'file', expiresAt: '2026-12-16T13:00:00.000Z', maxBytes: 10, maxSeconds: 60, mimeTypes: ['image/jpeg'] };

/** Answers in order; keeps what was sent and how long it waited. */
function portOf(...answers: unknown[]) {
  const sent: { tool: string; args: Record<string, unknown>; id: string }[] = [];
  const waits: number[] = [];
  let ids = 0;
  const port: DispatchPort = {
    send: async (tool, args, id) => {
      sent.push({ tool, args, id });
      return answers.shift() ?? null;
    },
    newId: () => `id-${(ids += 1)}`,
    wait: async (ms) => void waits.push(ms),
  };
  return { port, sent, waits };
}

describe('calling the tools', () => {
  it('without an answer the SAME request goes again, and its result is not doubled', async () => {
    const { port, sent, waits } = portOf(null, { ...refused('submit_in_progress'), retry_after_s: 2 }, { data: { despacho: rawDispatch({ estado: 'despachado' }) } });
    expect(await writeDispatch(port, 'terminar_despacho', 'd1')).toMatchObject({ ok: true, dispatch: { state: 'dispatched' } });
    expect(sent.map((one) => one.id)).toEqual(['id-1', 'id-1', 'id-1']);
    expect(waits).toEqual([3000, 2000]);
  });

  it('already saved without its row: that unit is read', async () => {
    const { port, sent } = portOf({ data: null, repeated: true }, { data: rawQueue({ despachos: [rawDispatch({ estado: 'despachado' })] }) });
    expect(await writeDispatch(port, 'terminar_despacho', 'd1')).toMatchObject({ ok: true, dispatch: { state: 'dispatched' } });
    expect(sent[1]).toMatchObject({ tool: 'cola_de_despachos', args: { despachoId: 'd1' }, id: 'id-2' });
  });

  it('not known if it was saved: it says so and brings how it really stands', async () => {
    const { port } = portOf(refused('unfinished'), { data: rawQueue({ despachos: [rawDispatch()] }) });
    expect(await writeDispatch(port, 'preparar_despacho', 'd1', { temperatura: 146 })).toMatchObject({ ok: false, next: 'read', dispatch: { id: 'd1', state: 'progress' } });
  });

  it('a refusal to correct is not sent again by itself', async () => {
    const { port, sent } = portOf(refused('dato_invalido'));
    expect(await writeDispatch(port, 'preparar_despacho', 'd1')).toMatchObject({ ok: false, next: 'new', message: 'Texto que vino.' });
    expect(sent).toHaveLength(1);
  });

  it('with no signal at all the queue gives up saying it, never an empty day', async () => {
    const { port, sent } = portOf();
    expect(await readQueue(port, '2026-12-16')).toMatchObject({ ok: false, code: 'no_answer', message: 'No pudimos leer los despachos. Revisa tu señal y actualiza.' });
    expect(sent).toHaveLength(2);
  });

  it('a repeated upload permission is asked again with another id', async () => {
    const { port, sent } = portOf({ data: null, repeated: true }, { data: { upload } });
    expect(await askUpload(port, 'd1', true)).toMatchObject({ ok: true, upload: { fileField: 'file' } });
    expect(sent.map((one) => [one.id, one.args.clase])).toEqual([['id-1', 'termometro'], ['id-2', 'termometro']]);
  });
});
