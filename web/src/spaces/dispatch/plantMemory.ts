import { OfflinePlant, limaDay, type DispatchPort, type PlantMemory } from '@lilachat/shared';
import { loadPerfil } from '../../api';
import { asideKeys, keepAside, readOneAside } from '../../local/asideStore';
import { formsAsideOf, nombreDeLaBase } from '../../local/baseLocal';

/** The day of the plant and what waits to be sent, beside the forms without signal: signing out deletes it all. */
const PLANT = 'plant:';
const storeHere = (): string | null => {
  const userId = loadPerfil()?.userId;
  return userId ? formsAsideOf(nombreDeLaBase(userId)) : null;
};
const memoryOf = (store: string, spaceId: string): PlantMemory => ({
  read: async <T,>(key: string) => ((await readOneAside(store, `${PLANT}${spaceId}:${key}`))?.info as T | undefined) ?? null,
  write: async (key, value) => void (await keepAside(store, `${PLANT}${spaceId}:${key}`, value)),
});

/** One per person and space: two screens of the same plant never write over each other what waits. */
const plants = new Map<string, OfflinePlant>();
const ports = new Map<string, DispatchPort>();
export function offlinePlant(spaceId: string, port: DispatchPort): DispatchPort {
  const store = storeHere();
  if (!store) return port;
  const key = `${store} ${spaceId}`;
  ports.set(key, port);
  const latest: DispatchPort = { newId: port.newId, wait: port.wait, send: (tool, args, id) => ports.get(key)!.send(tool, args, id) };
  const plant = plants.get(key) ?? new OfflinePlant({ port: latest, memory: memoryOf(store, spaceId), online: () => navigator.onLine, today: () => limaDay(Date.now()) });
  plants.set(key, plant);
  return plant;
}

/** The spaces where something chosen without signal still waits. */
export async function plantsWaiting(): Promise<string[]> {
  const store = storeHere();
  if (!store) return [];
  const keys = (await asideKeys(store)).filter((key) => key.startsWith(PLANT) && key.endsWith(':edits'));
  const found = await Promise.all(keys.map(async (key) => ({ key, edits: (await readOneAside(store, key))?.info as { refused?: string }[] | null })));
  return found.filter(({ edits }) => edits?.some((one) => !one.refused)).map(({ key }) => key.slice(PLANT.length, -':edits'.length));
}
