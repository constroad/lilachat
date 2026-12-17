import { useEffect, useSyncExternalStore } from 'react';
import { FormDesk, discardFieldJob, fieldJobsWakeAt, formJobBlocked, nextFieldJob, quickActionRows, renewedFormJob, retryFieldJob, sendFormJob, settleFieldJob, type CommandGroup, type CommandScope, type FieldJob, type FieldJobFile, type FormSendWire, type FormWire } from '@lilachat/shared';
import type { ApiResult } from '../../../api';
import { askFormCopies, openQueuedForm, refreshAppForm, runShortcut, sendFormPhoto, submitAppForm } from '../commandsApi';
import { createBrowserVault, type BrowserVault } from './formVault';

/**
 * The browser's side of the forms without signal (`shared/formDesk`, `shared/formSends`): who signs, the wire with its
 * limits, and the queue that empties itself. One tab sends at a time, and the disk is read again before each pass, so
 * two tabs never send the same thing. Nothing is polled: it wakes with the network, with the page coming back, with a
 * new send, or when a retry is due.
 */
const SEND_LOCK = 'lilachat-form-queue';
const CHANNEL = 'lilachat-forms';
const OPEN_MS = 25_000;
const PHOTO_MS = 60_000;
const SUBMIT_MS = 30_000;
/** In front of the person: past it the queue asks for the answer, and nobody looks at «Enviando…». */
const DIRECT_SUBMIT_MS = 12_000;
const COPIES_MS = 25_000;
/** Agentes takes 20 calls a minute from a person. */
const GAP_MS = 1500;
/** The copies wait for what the person is looking at. */
const COPIES_AFTER_MS = 2500;

type Session = { jwt: string; userId: string; vault: BrowserVault };
let session: Session | null = null;
let queue: FieldJob[] = [];
let sent: readonly FieldJob[] = [];
const listeners = new Set<() => void>();
const paint = () => listeners.forEach((listener) => listener());
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
const changed = () => {
  paint();
  tabs?.postMessage('changed');
};

/** An abort that works on the Safari of an old installed PWA. */
function limit(ms: number): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}
const online = () => Boolean(session?.jwt) && navigator.onLine;
const NO_SESSION = { ok: false as const, message: 'Sin sesión.' };
const NO_FILE = { ok: false as const, status: 400, message: 'El teléfono ya no tiene la foto. Vuelve a tomarla.' };
const wired = async <T,>(call: (jwt: string) => Promise<ApiResult<T>>): Promise<ApiResult<T>> => (session?.jwt ? call(session.jwt) : { ...NO_SESSION, status: 0 });

async function upload(scope: CommandScope, commandId: string, file: FieldJobFile, fields: Record<string, string>) {
  const blob = await session?.vault.fileOf(file);
  if (!session?.jwt) return NO_SESSION;
  return blob ? sendFormPhoto(session.jwt, scope, commandId, { blob, name: file.name }, fields, limit(PHOTO_MS)) : NO_FILE;
}

const deskWire: FormWire = {
  online,
  open: (scope, row, values, key, limitMs) => wired((jwt) => runShortcut(jwt, scope, row, values, { key, signal: limit(limitMs ?? OPEN_MS) })),
  refresh: (scope, commandId, draft, limitMs) => wired((jwt) => refreshAppForm(jwt, scope, commandId, draft, limit(limitMs))),
  upload,
  submit: async (scope, commandId, values) => (session?.jwt ? submitAppForm(session.jwt, scope, commandId, values, { signal: limit(DIRECT_SUBMIT_MS) }) : NO_SESSION),
  prepare: async (scope, appId, shortcuts) => {
    const reply = await wired((jwt) => askFormCopies(jwt, scope, appId, shortcuts, limit(COPIES_MS)));
    return reply.ok ? reply.data.forms : null;
  },
};
const sendWire: FormSendWire = {
  openQueued: (job) => wired((jwt) => openQueuedForm(jwt, job, limit(OPEN_MS))),
  upload,
  submit: async (scope, commandId, values, doneAt) => (session?.jwt ? submitAppForm(session.jwt, scope, commandId, values, { doneAt, signal: limit(SUBMIT_MS) }) : NO_SESSION),
};

/** The job as it is now, in memory and on the disk; `null` takes it out. */
async function write(key: string, job: FieldJob | null): Promise<void> {
  const at = session;
  if (!at) return;
  queue = job ? [...queue.filter((one) => one.key !== key), job].sort((one, other) => one.createdAt - other.createdAt) : queue.filter((one) => one.key !== key);
  await (job ? at.vault.keepJob(job) : at.vault.dropJob(key));
  changed();
}
const jobOf = (key: string) => queue.find((one) => one.key === key);

export const formDesk = new FormDesk<File>({
  newKey: () => crypto.randomUUID(),
  wire: deskWire,
  vault: {
    readCopy: async (key) => (await session?.vault.readCopy(key)) ?? null,
    writeCopy: async (key, copy) => void (await session?.vault.writeCopy(key, copy)),
    keepFile: (file) => (session ? session.vault.keepFile(file) : Promise.reject(new Error('no session'))),
    dropFiles: async (files) => void (await session?.vault.dropFiles(files)),
  },
  queue: {
    add: async (job) => {
      void navigator.storage?.persist?.().catch(() => undefined);
      await write(job.key, job);
      wakeLater();
    },
    release: async (key, afterMs = 0) => {
      const job = jobOf(key);
      if (job) await write(key, { ...job, nextAt: Date.now() + afterMs });
      kickFormQueue();
    },
    drop: (key) => write(key, null),
  },
});

let timer: ReturnType<typeof setTimeout> | undefined;
function wakeLater(): void {
  clearTimeout(timer);
  const at = fieldJobsWakeAt(queue.filter((job) => !formJobBlocked(job, queue)));
  // Without network nothing waits on a clock: its return wakes the queue.
  if (at !== null && online()) timer = setTimeout(kickFormQueue, Math.max(GAP_MS, at - Date.now()));
}

async function sendOne(job: FieldJob): Promise<void> {
  const verdict = await sendFormJob(job, sendWire);
  const [settled] = settleFieldJob([jobOf(job.key) ?? job], job.key, verdict, Date.now());
  await write(job.key, settled ?? null);
  if (settled) return;
  await session?.vault.dropFiles(job.files);
  sent = [...sent, job];
  paint();
}

async function drain(): Promise<void> {
  for (;;) {
    if (!session || !online()) return;
    queue = await session.vault.readJobs();
    const job = nextFieldJob(queue, Date.now(), (one) => formJobBlocked(one, queue));
    if (!job) return;
    await sendOne(job);
    await new Promise((resolve) => setTimeout(resolve, GAP_MS));
  }
}
const alone = (task: () => Promise<void>): Promise<unknown> => (navigator.locks ? navigator.locks.request(SEND_LOCK, { ifAvailable: true }, (lock) => (lock ? task() : undefined)) : task());

let draining = false;
let again = false;
export function kickFormQueue(): void {
  if (draining) return void (again = true);
  if (!online() || !queue.length) return;
  draining = true;
  void alone(drain)
    .catch((error: unknown) => console.warn('[forms] the queue stopped:', error instanceof Error ? error.message : error))
    .finally(() => {
      draining = false;
      paint();
      if (!again) return wakeLater();
      again = false;
      kickFormQueue();
    });
}

/** The network came back, or the page did: what only lacked signal does not wait its turn. One still being sent by its form is left alone. */
async function hurry(vault: BrowserVault): Promise<void> {
  const waiting = queue.filter((job) => !job.refusal && job.attempts > 0 && job.serverAttempts === 0 && job.nextAt > Date.now());
  for (const job of waiting) await vault.keepJob({ ...job, nextAt: Date.now() });
  kickFormQueue();
}

/** The session the queue sends with, from the shell; it starts with what an earlier page left on the disk. */
export function useFormQueueStart(jwt: string, userId: string | null): void {
  useEffect(() => {
    if (!userId) return undefined;
    const vault = session?.userId === userId ? session.vault : createBrowserVault(userId);
    const mine: Session = { jwt, userId, vault };
    if (session?.userId !== userId) [queue, sent] = [[], []];
    session = mine;
    const read = async () => {
      const jobs = await vault.readJobs();
      if (session?.vault !== vault || draining) return;
      queue = jobs;
      paint();
      await hurry(vault);
    };
    void read().then(() => vault.dropOrphans(queue));
    const onVisible = () => document.visibilityState === 'visible' && void read();
    const onTab = () => void vault.readJobs().then((jobs) => {
      if (session?.vault !== vault || draining) return;
      queue = jobs;
      paint();
      wakeLater();
    });
    const onOnline = () => void read();
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    tabs?.addEventListener('message', onTab);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      tabs?.removeEventListener('message', onTab);
    };
  }, [jwt, userId]);
  // Signed out: nothing of this person stays in memory either.
  useEffect(() => () => {
    session = null;
    [queue, sent] = [[], []];
    clearTimeout(timer);
  }, [userId]);
}

/**
 * What a place offers: asked as always and kept; without network, the last one. A refusal forgets the place.
 * `null`: there is nothing to show.
 */
export async function actionsWithCopy(scope: CommandScope, reply: ApiResult<{ groups: CommandGroup[] }>): Promise<CommandGroup[] | null> {
  const vault = session?.vault;
  if (reply.ok) {
    const { groups } = reply.data;
    const rows = quickActionRows(groups, 'chatId' in scope ? 'chat' : 'space');
    void vault?.keepActions(scope, groups).then(() => vault.keepOnlyCopiesOf(scope, rows));
    setTimeout(() => void formDesk.prepare(scope, rows), COPIES_AFTER_MS);
    return groups;
  }
  if (reply.status === 403 || reply.status === 404) await vault?.forgetPlace(scope);
  return reply.status === 0 || reply.status === 401 || reply.status >= 500 ? ((await vault?.readActions(scope)) ?? null) : null;
}

export const retryForm = async (key: string): Promise<void> => {
  const [job] = retryFieldJob(queue.filter((one) => one.key === key), key, Date.now());
  if (job) await write(key, job);
  kickFormQueue();
};
/** «Enviar de nuevo» after checking that it was not saved. */
export async function resendForm(key: string): Promise<void> {
  const job = jobOf(key);
  if (!job) return;
  const renewed = renewedFormJob(job, crypto.randomUUID(), Date.now());
  await write(renewed.key, renewed);
  await write(key, null);
  kickFormQueue();
}
export async function discardForm(key: string): Promise<void> {
  const { dropped } = discardFieldJob(queue, key);
  await write(key, null);
  if (dropped) await session?.vault.dropFiles(dropped.files);
}
export const forgetSent = (): void => {
  sent = [];
  paint();
};
/** A kept photo to look at again: «Corregir». */
export async function keptPhotoUrl(file: FieldJobFile): Promise<string> {
  const blob = await session?.vault.fileOf(file);
  return blob ? URL.createObjectURL(blob) : '';
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useFormJobs = (): readonly FieldJob[] => useSyncExternalStore(subscribe, () => queue);
export const useSentForms = (): readonly FieldJob[] => useSyncExternalStore(subscribe, () => sent);
