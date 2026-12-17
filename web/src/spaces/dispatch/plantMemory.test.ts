// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { rawDispatch, rawQueue } from '../../../../shared/src/plantDispatch.fixture';

const disk = new Map<string, unknown>();
vi.mock('../../api', () => ({ loadPerfil: () => ({ userId: 'u1' }) }));
vi.mock('../../local/asideStore', () => ({
  readOneAside: async (_store: string, key: string) => (disk.has(key) ? { info: disk.get(key) } : null),
  keepAside: async (_store: string, key: string, value: unknown) => void disk.set(key, value),
  asideKeys: async () => [...disk.keys()],
}));

/** E2E 17/12: the port between the kept changes and the network dropped the hour. */
it('a change that waited reaches the network with the hour it was done', async () => {
  const { offlinePlant } = await import('./plantMemory');
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  const send = vi.fn(async (tool: string, _args: unknown, _id: string, _doneAt?: string) => (tool === 'iniciar_despacho' ? { data: { despacho: rawDispatch({ estado: 'progreso' }) } } : { data: rawQueue({ fecha: undefined, despachos: [rawDispatch({ estado: 'pendiente' })] }) }));
  const { limaDay } = await import('@lilachat/shared');
  send.mockImplementationOnce(async () => ({ data: rawQueue({ fecha: limaDay(Date.now()), despachos: [rawDispatch({ estado: 'pendiente' })] }) }));
  const plant = offlinePlant('s1', { send, newId: () => `r${Math.random()}`, wait: async () => undefined });
  await plant.send('cola_de_despachos', {}, 'q1');
  online.mockReturnValue(false);
  const before = Date.now();
  await plant.send('iniciar_despacho', { despachoId: rawDispatch().id }, 'start-1');
  online.mockReturnValue(true);
  await plant.send('cola_de_despachos', {}, 'q2');
  const start = send.mock.calls.find(([tool]) => tool === 'iniciar_despacho');
  expect(start?.[2]).toBe('start-1');
  expect(Math.abs(Date.parse(String(start?.[3])) - before)).toBeLessThan(1000);
});
