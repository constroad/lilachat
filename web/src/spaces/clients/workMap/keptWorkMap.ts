import type { WorkMap, WorkMapState } from '@lilachat/shared';
import { loadPerfil } from '../../../api';
import { baseDe, ignoreClosedBase, usableBase } from '../../../local/baseLocal';

/**
 * The map Portal last drew stays in the person's own base, like the APK's (José 30/12: the PWA opened without signal
 * had no map to show). Logout deletes that base whole.
 */
const keyOf = (clientId: string, serviceId: string) => `work-map:${clientId}:${serviceId}`;

export async function keepWorkMap(clientId: string, serviceId: string, map: WorkMap | null): Promise<void> {
  const userId = loadPerfil()?.userId;
  if (!map || !userId) return;
  const base = await usableBase(baseDe(userId));
  await base.meta.put({ clave: keyOf(clientId, serviceId), valor: map }).catch(ignoreClosedBase);
}

export async function keptWorkMap(clientId: string, serviceId: string): Promise<WorkMapState | null> {
  const userId = loadPerfil()?.userId;
  if (!userId) return null;
  const base = await usableBase(baseDe(userId));
  const row = await base.meta.get(keyOf(clientId, serviceId)).catch(() => undefined);
  const map = row?.valor as WorkMap | undefined;
  return map && Array.isArray(map.streets) ? { kind: 'ready', url: '', map } : null;
}
