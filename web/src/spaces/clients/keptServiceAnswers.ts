import { readSavedAnswer, savedAnswerKey, SAVED_ANSWER_MAX_CHARS, type SavedAnswer, type ServiceAskKind } from '@lilachat/shared';
import { loadPerfil } from '../../api';
import { baseDe, ignoreClosedBase, usableBase, type BaseLocal } from '../../local/baseLocal';
import type { ServiceAskTarget } from './useServiceAsk';

/**
 * A service's answer kept in the browser (José 30/12: the PWA's Drive did not open without a connection, the APK's
 * did). The same rule as the APK's `savedServiceAnswers.ts` (26/11), which replaced «never stored» of 30/10: only
 * what the server already sent THIS person, only `detail` (the Drive tab hangs from it) and `files`, never the money
 * asks. It lives in the person's own base (`lilachat-<userId>`, `meta`): another person in the same browser reads
 * nothing of it, and logout deletes the base whole. The engine is `shared/savedServiceAnswer.ts`.
 */
export const KEPT_SERVICE_KINDS: ReadonlySet<ServiceAskKind> = new Set(['detail', 'files']);
const KEPT_PREFIX = 'service-answer:';

const keyOf = (target: ServiceAskTarget, kind: ServiceAskKind, serviceId: string) => KEPT_PREFIX + savedAnswerKey(target.spaceId, kind, target.clientId, serviceId);

/** The base of whoever is signed in here, or `null` (no profile: nothing is kept). */
async function personBase(): Promise<BaseLocal | null> {
  const userId = loadPerfil()?.userId;
  return userId ? usableBase(baseDe(userId)) : null;
}

/** A write or a read that the browser refused: the screen still works online, it just won't open offline. */
const warnKept = (error: unknown) => console.warn('[drive] the kept copy was not reached:', error instanceof Error ? error.message : error);

export async function readKeptServiceAnswer<T>(target: ServiceAskTarget, kind: ServiceAskKind, serviceId: string): Promise<SavedAnswer<T> | null> {
  if (!KEPT_SERVICE_KINDS.has(kind)) return null;
  const base = await personBase();
  const row = await base?.meta.get(keyOf(target, kind, serviceId)).catch((error: unknown) => (warnKept(error), undefined));
  return readSavedAnswer<T>(typeof row?.valor === 'string' ? row.valor : null);
}

export async function keepServiceAnswer<T>(target: ServiceAskTarget, kind: ServiceAskKind, serviceId: string, saved: SavedAnswer<T>): Promise<void> {
  if (!KEPT_SERVICE_KINDS.has(kind)) return;
  const raw = JSON.stringify(saved);
  if (raw.length > SAVED_ANSWER_MAX_CHARS) return;
  const base = await personBase();
  await base?.meta.put({ clave: keyOf(target, kind, serviceId), valor: raw }).catch(ignoreClosedBase).catch(warnKept);
}

/** The server refused (no access, not found): the copy goes, so lost access never lingers in the browser. */
export async function dropKeptServiceAnswer(target: ServiceAskTarget, kind: ServiceAskKind, serviceId: string): Promise<void> {
  const base = await personBase();
  await base?.meta.delete(keyOf(target, kind, serviceId)).catch(ignoreClosedBase).catch(warnKept);
}
