import { useMemo, useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import * as Network from 'expo-network';
import { FormDesk, quickActionRows, renewedFormJob, type CommandGroup, type CommandScope, type FieldJob } from '@lilachat/shared';
import type { JsonResult } from '../../../api/jsonCall';
import { loadCredential } from '../../../auth/credentialStore';
import { changeFieldJob, fieldQueueNow, kickFieldQueue, onFieldJobDone, subscribeFieldQueue } from '../../../spaces/clients/fieldQueueStore';
import { hasLink } from '../../networkReturn';
import { askFormCopies, refreshAppForm, runShortcut, submitAppForm } from '../commandsApi';
import { uploadKept } from './formJobs';
import { forgetPlace, keepActions, keepFormPhoto, keepOnlyCopiesOf, readActions, readCopy, writeCopy } from './formVault';

/** The app's side of the forms without signal (`shared/formDesk`): the open forms, over the field queue that sends them. */
const OPEN_MS = 25_000;
const DIRECT_SUBMIT_MS = 12_000;
const COPIES_MS = 25_000;
/** The copies wait for what the person is looking at. */
const COPIES_AFTER_MS = 2500;
const SERVER_DOWN = 500;

let reading: Network.NetworkState | null = null;
const heard = (next: Network.NetworkState) => {
  reading = next;
};
Network.addNetworkStateListener(heard);
void Network.getNetworkStateAsync().then(heard).catch(() => undefined);
/** Not measured yet counts as online, and so does wifi Android calls «not validated»: the call itself has its limit. */
export const online = (): boolean => !reading || hasLink(reading);

const NO_SESSION = { ok: false as const, message: 'Sin sesión.' };
/** Read from the keychain at each call: the token renews itself while a form is open. */
async function signed<T>(call: (jwt: string) => Promise<T>): Promise<T | typeof NO_SESSION> {
  const credential = await loadCredential();
  return credential ? call(credential.jwt) : NO_SESSION;
}

export const formDesk = new FormDesk<{ uri: string; mime: string }>({
  newKey: () => Crypto.randomUUID(),
  wire: {
    online,
    open: (scope, row, values, key, limitMs) => signed((jwt) => runShortcut(jwt, scope, row, values, { key, limitMs: limitMs ?? OPEN_MS })),
    refresh: (scope, commandId, draft, limitMs) => signed((jwt) => refreshAppForm(jwt, scope, commandId, draft, limitMs)),
    upload: (scope, commandId, file, fields) => signed((jwt) => uploadKept(jwt, scope, commandId, file, fields)),
    submit: (scope, commandId, values) => signed((jwt) => submitAppForm(jwt, scope, commandId, values, { limitMs: DIRECT_SUBMIT_MS })),
    prepare: async (scope, appId, shortcuts) => {
      const reply = await signed((jwt) => askFormCopies(jwt, scope, appId, shortcuts, COPIES_MS));
      return reply.ok ? reply.data.forms : null;
    },
  },
  vault: {
    readCopy,
    writeCopy,
    keepFile: keepFormPhoto,
    dropFiles: async (files) => void (await Promise.all(files.map((file) => FileSystem.deleteAsync(file.ref, { idempotent: true }).catch(() => undefined)))),
  },
  queue: {
    add: async (job) => {
      await changeFieldJob(job.key, () => job);
      kickFieldQueue();
    },
    release: async (key, afterMs = 0) => {
      await changeFieldJob(key, (job) => job && { ...job, nextAt: Date.now() + afterMs });
      kickFieldQueue();
    },
    drop: (key) => changeFieldJob(key, () => null),
  },
});

/** «Enviar de nuevo» after checking that it was not saved: another send, with its photos. */
export async function resendForm(job: FieldJob): Promise<void> {
  const renewed = renewedFormJob(job, Crypto.randomUUID(), Date.now());
  await changeFieldJob(renewed.key, () => renewed);
  await changeFieldJob(job.key, () => null);
  kickFieldQueue();
}

/**
 * What a place offers: asked as always and kept; without network, the last one. A refusal forgets the place.
 * `null`: there is nothing to show.
 */
export async function actionsWithCopy(scope: CommandScope, reply: JsonResult<{ groups: CommandGroup[] }>): Promise<CommandGroup[] | null> {
  if (reply.ok) {
    const { groups } = reply.data;
    const rows = quickActionRows(groups, 'chatId' in scope ? 'chat' : 'space');
    void keepActions(scope, groups).then(() => keepOnlyCopiesOf(scope, rows));
    setTimeout(() => void formDesk.prepare(scope, rows), COPIES_AFTER_MS);
    return groups;
  }
  if (reply.status === 403 || reply.status === 404) await forgetPlace(scope);
  return !reply.status || reply.status === 401 || reply.status >= SERVER_DOWN ? readActions(scope) : null;
}

// ------------------------------------------------------- what the band shows

let sent: readonly FieldJob[] = [];
const sentListeners = new Set<() => void>();
const paintSent = (next: readonly FieldJob[]) => {
  sent = next;
  sentListeners.forEach((listener) => listener());
};
onFieldJobDone((job) => {
  if (job.kind === 'app_form') paintSent([...sent, job]);
});
export const forgetSent = (): void => paintSent([]);
const subscribeSent = (listener: () => void) => {
  sentListeners.add(listener);
  return () => void sentListeners.delete(listener);
};
export const useSentForms = (): readonly FieldJob[] => useSyncExternalStore(subscribeSent, () => sent);

export function useFormJobs(): readonly FieldJob[] {
  const queue = useSyncExternalStore(subscribeFieldQueue, fieldQueueNow);
  return useMemo(() => queue.filter((job) => job.kind === 'app_form'), [queue]);
}
