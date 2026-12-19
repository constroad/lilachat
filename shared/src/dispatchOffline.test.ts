import { describe, expect, it } from 'vitest';
import { DispatchDesk } from './dispatchDesk.js';
import { editTitle, keptPlantLine, OfflinePlant, type PlantMemory } from './dispatchOffline.js';
import { rawDispatch, rawQueue } from './plantDispatch.fixture.js';

type Raw = Record<string, unknown>;
const DAY = '2026-12-16';
const trucks = [{ id: 't1', placa: 'ABC-123', m3: 15, cubicado: true }, { id: 't2', placa: 'XYZ-987', m3: 16, cubicado: true }];

/** A phone with its disk, and a small Portal behind a network that comes and goes. */
function phone() {
  const disk = new Map<string, string>();
  const memory: PlantMemory = { read: async (key) => (disk.has(key) ? JSON.parse(disk.get(key)!) : null), write: async (key, value) => void disk.set(key, JSON.stringify(value)) };
  const net = { online: true, dead: false };
  const heard: { tool: string; args: Raw; id: string; doneAt?: string }[] = [];
  const clock = { at: '2026-12-16T12:40:00.000Z' };
  let unit: Raw = rawDispatch({ volquete: null, chofer: null, estado: 'pendiente', falta: [{ campo: 'unidadId', texto: 'Falta la unidad' }, { campo: 'temperatura', texto: 'Falta la temperatura' }] });
  const refuse: Record<string, unknown> = {};
  let ids = 0;
  const open = () => {
    const port = new OfflinePlant({
      memory, online: () => net.online, today: () => DAY, now: () => Date.parse(clock.at),
      port: {
        newId: () => `r${(ids += 1)}`, wait: async () => undefined,
        send: async (tool, args, id, doneAt) => {
          heard.push({ tool, args, id, doneAt });
          if (net.dead) return null;
          if (refuse[tool]) return refuse[tool];
          if (tool === 'opciones_de_despacho') return { data: { volquetes: trucks, choferes: [{ id: 'c1', nombre: 'Chofer', licenciaFinal: '3766', completo: true }], plantas: [] } };
          if (tool === 'iniciar_despacho') unit = { ...unit, estado: 'progreso' };
          if (tool === 'preparar_despacho') unit = { ...unit, ...(args.unidadId ? { volquete: trucks.find((one) => one.id === args.unidadId) } : {}), ...(args.temperatura ? { temperatura: args.temperatura } : {}) };
          return tool === 'cola_de_despachos' ? { data: rawQueue({ despachos: [unit] }) } : { data: { despacho: unit } };
        },
      },
    });
    return { port, desk: new DispatchDesk(port, DAY) };
  };
  const writes = () => heard.filter((one) => one.tool !== 'cola_de_despachos' && one.tool !== 'opciones_de_despacho');
  const somebodyElse = (change: Raw) => void (unit = { ...unit, ...change });
  return { open, net, clock, refuse, writes, heard, somebodyElse };
}
async function seen() {
  const here = phone();
  const { desk } = here.open();
  await desk.load();
  await desk.open('d1');
  here.net.online = false;
  return { ...here, desk };
}

describe('the dispatches without signal', () => {
  it('opens the day this phone remembers, says from when, and takes the start, the plate and the temperature', async () => {
    const { open, writes } = await seen();
    const { desk } = open();
    await desk.load();
    await desk.open('d1');
    await desk.start();
    await desk.truck('t2');
    await desk.temperature(148, 'manual');
    expect([desk.unit?.state, desk.unit?.truck?.plate, desk.unit?.temperature, desk.unit?.missing]).toEqual(['progress', 'XYZ-987', 148, []]);
    expect(desk.state.notice?.message).toContain('Guardado en el teléfono');
    expect(keptPlantLine(desk.state.kept)).toBe('Sin señal · datos de las 07:40 · 3 cambios por enviar · para terminar hace falta señal');
    expect(writes()).toEqual([]);
  });

  it('closed and opened again with signal, they go once, in order, each with its own id', async () => {
    const { desk, open, net, writes } = await seen();
    await desk.start();
    await desk.truck('t1');
    await desk.truck('t2');
    net.online = true;
    const again = open();
    await again.desk.load();
    expect(writes().map(({ tool, args }) => [tool, args.unidadId])).toEqual([['iniciar_despacho', undefined], ['preparar_despacho', 't1'], ['preparar_despacho', 't2']]);
    expect(new Set(writes().map((one) => one.id)).size).toBe(3);
    await again.desk.load();
    expect([writes().length, again.desk.state.kept.edits, again.desk.state.queue?.dispatches[0]?.truck?.plate]).toEqual([3, [], 'XYZ-987']);
  });

  it('each goes with the hour it was really done, and one sent on the spot with none (José 17/12)', async () => {
    const { desk, net, clock, writes } = await seen();
    await desk.start();
    clock.at = '2026-12-16T13:05:00.000Z';
    await desk.truck('t1');
    clock.at = '2026-12-16T16:00:00.000Z';
    net.online = true;
    await desk.load();
    await desk.truck('t2');
    expect(writes().map((one) => one.doneAt)).toEqual(['2026-12-16T12:40:00.000Z', '2026-12-16T13:05:00.000Z', undefined]);
  });

  it('a wifi that does not answer keeps the change, and it goes again with the SAME id', async () => {
    const { desk, net, writes } = await seen();
    net.online = true;
    net.dead = true;
    await desk.truck('t1');
    expect([desk.unit?.truck?.plate, desk.state.kept.edits.length]).toEqual(['ABC-123', 1]);
    net.dead = false;
    await desk.load();
    expect([new Set(writes().map((one) => one.id)).size, desk.state.kept.edits.length]).toEqual([1, 0]);
  });

  it('finishing needs signal and says why; it never goes ahead of what waits', async () => {
    const { desk, net, writes } = await seen();
    await desk.truck('t1');
    expect(await desk.finish()).toBeNull();
    expect(desk.state.notice?.message).toBe('Para terminar hace falta señal: se genera el vale y se avisa al grupo.');
    net.online = true;
    await desk.finish();
    expect(writes().map((one) => one.tool)).toEqual(['preparar_despacho', 'terminar_despacho']);
  });

  it('what Portal refuses stays with its reason until it is read', async () => {
    const { desk, net, refuse } = await seen();
    await desk.truck('t1');
    refuse.preparar_despacho = { error: 'refused', code: 'ya_despachado', message: 'Otra persona ya lo despachó.' };
    net.online = true;
    await desk.load();
    const [edit] = desk.state.kept.edits;
    expect([editTitle(edit!), edit?.refused, desk.state.queue?.dispatches[0]?.truck]).toEqual(['Placa', 'Otra persona ya lo despachó.', null]);
    await desk.discardEdit(edit!.id);
    expect(desk.state.kept.edits).toEqual([]);
  });

  it('a unit somebody else changed meanwhile is not covered, and the rest of that visit stops with it', async () => {
    const { desk, net, writes, somebodyElse } = await seen();
    await desk.truck('t1');
    await desk.temperature(150, 'manual');
    somebodyElse({ volquete: trucks[1] });
    net.online = true;
    await desk.load();
    expect([writes(), desk.state.queue?.dispatches[0]?.truck?.plate, desk.state.kept.edits.map((one) => one.refused?.slice(0, 12))]).toEqual([[], 'XYZ-987', ['Otra persona', 'Otra persona']]);
  });

  it('a unit that already left takes nothing more, and one already started is a yes', async () => {
    const { desk, net, writes, refuse } = await seen();
    await desk.start();
    await desk.truck('t1');
    refuse.iniciar_despacho = { error: 'refused', code: 'ya_iniciado' };
    refuse.preparar_despacho = { error: 'refused', code: 'ya_despachado', message: 'Ya salió.' };
    await desk.temperature(150, 'manual');
    net.online = true;
    await desk.load();
    expect([writes().map((one) => one.tool), desk.state.kept.edits.map((one) => one.refused)]).toEqual([['iniciar_despacho', 'preparar_despacho'], ['Ya salió.', 'Ya salió.']]);
  });

  it('a day never seen is not invented, and losing the access empties what was kept', async () => {
    const cold = phone();
    cold.net.online = false;
    const { desk, port } = cold.open();
    await desk.load();
    expect([desk.state.queue, (await port.send('preparar_despacho', { despachoId: 'd1', unidadId: 't1' }, 'x'))]).toEqual([null, null]);
    const { open, net, refuse } = await seen();
    refuse.cola_de_despachos = { error: 'refused', code: 'dispatch_access_required' };
    net.online = true;
    await open().desk.load();
    net.online = false;
    const after = open();
    await after.desk.load();
    expect(after.desk.state.queue).toBeNull();
  });
});

describe('a server that does not answer is never «sin señal»', () => {
  it('with a network and nobody answering, the options say Despachos did not answer; without one, they say signal', async () => {
    const here = phone();
    const { port } = here.open();
    here.net.dead = true;
    const asked = { despachoId: 'd1' };
    const withNetwork = (await port.send('opciones_de_despacho', asked, 'r-a')) as { message: string };
    expect(withNetwork.message).toBe('Despachos no respondió. Inténtalo de nuevo.');
    here.net.online = false;
    const without = (await port.send('opciones_de_despacho', asked, 'r-b')) as { message: string };
    expect(without.message).toMatch(/^Sin señal/);
  });
});
