import { OfflinePlant, limaDay, type DispatchPort, type PlantMemory } from '@lilachat/shared';
import { online } from '../../chat/commands/offline/formDeskStore';
import { keepBeside, keptFiles, keptOwner, readKept } from '../../chat/commands/offline/formVault';

/** The day of the plant and what waits to be sent, in the folder of the forms without signal: signing out deletes it all. The web's twin is `plantMemory` there. */
const PLANT = 'plant-';
const EDITS = '.edits';
const memoryOf = (spaceId: string): PlantMemory => ({
  read: (key) => readKept(`${PLANT}${spaceId}.${key}`),
  write: (key, value) => keepBeside(`${PLANT}${spaceId}.${key}`, value),
});

/** One per person and space: two screens of the same plant never write over each other what waits. */
const plants = new Map<string, OfflinePlant>();
/** The latest way to the server: the token renews itself while a plant is open. */
const ports = new Map<string, DispatchPort>();
export function offlinePlant(spaceId: string, port: DispatchPort): DispatchPort {
  const key = `${keptOwner()} ${spaceId}`;
  ports.set(key, port);
  const latest: DispatchPort = { newId: port.newId, wait: port.wait, send: (tool, args, id) => ports.get(key)!.send(tool, args, id) };
  const plant = plants.get(key) ?? new OfflinePlant({ port: latest, memory: memoryOf(spaceId), online, today: () => limaDay(Date.now()) });
  plants.set(key, plant);
  return plant;
}

/** The spaces where something chosen without signal still waits. */
export async function plantsWaiting(): Promise<string[]> {
  const files = (await keptFiles()).filter((file) => file.startsWith(PLANT) && file.endsWith(EDITS));
  const found = await Promise.all(files.map(async (file) => ({ file, edits: await readKept<{ refused?: string }[]>(file) })));
  return found.filter(({ edits }) => edits?.some((one) => !one.refused)).map(({ file }) => file.slice(PLANT.length, -EDITS.length));
}
