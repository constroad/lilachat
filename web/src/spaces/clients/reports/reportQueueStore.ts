import { useEffect } from 'react';
import { createReportQueue, noticeOf, type FieldDocument, type KeptPhoto, type ReportRef, type ReportSave, type ReportVault, type ReportWire } from '@lilachat/shared';
import { submitAppForm, uploadFormPhoto } from '../../../chat/commands/commandsApi';
import { dropAside, keepAside } from '../../../local/asideStore';
import { baseDe, ignoreClosedBase, REPORT_ASIDE, REPORT_QUEUE_KEY as QUEUE_KEY, usableBase } from '../../../local/baseLocal';
import { markSafe, watchKeeping } from '../../../local/unsavedWork';
import { currentSocket } from '../../../useSocket';
import { askReportDraft, openReportForm } from './reportsApi';

/**
 * The browser's side of the report queue (`shared/reportQueue`): the saves, the
 * last document and each photo in the person's own local base, which logout
 * deletes whole. Two tabs share it, so only the one holding the lock sends.
 * With that base in memory, each write is also kept outside (`asideStore`).
 */
const DOCUMENT_PREFIX = 'report-document:';
const PHOTO_PREFIX = 'report-photo:';
const SEND_LOCK = 'lilachat-report-queue';

let session: { jwt: string; userId: string | null } | null = null;
const previews = new Map<string, string>();
/** The base that answers: asking a stuck one kept the queue waiting for the whole session (16/12). */
const baseNow = async () => (session?.userId ? usableBase(baseDe(session.userId)) : null);

/** Logging out closes the base under whatever is reading it: that is nothing to keep, not an error. */
async function readMeta(key: string) {
  const base = await baseNow();
  return base?.meta.get(key).catch((error: unknown) => {
    ignoreClosedBase(error);
    return undefined;
  });
}

async function writeMeta(key: string, value: unknown): Promise<void> {
  const base = await baseNow();
  if (!base) return;
  await base.meta.put({ clave: key, valor: value }).then(() => undefined, ignoreClosedBase);
  if (!base.inMemory) return;
  const aside = REPORT_ASIDE + key;
  // Not waited for: the queue goes on whatever that storage takes to answer.
  if (Array.isArray(value) && value.length === 0) return letGo(base.name, aside);
  const kept = value instanceof Blob ? keepAside(base.name, aside, null, value) : keepAside(base.name, aside, value);
  // A document is a copy of what Portal has: only what is not sent can be lost.
  if (!key.startsWith(DOCUMENT_PREFIX)) void watchKeeping(aside, 'report', kept);
}

function letGo(baseName: string, aside: string): void {
  markSafe(aside);
  void dropAside(baseName, aside);
}

async function removeMeta(key: string): Promise<void> {
  const base = await baseNow();
  await base?.meta.delete(key).catch(ignoreClosedBase);
  if (base?.inMemory) letGo(base.name, REPORT_ASIDE + key);
}

async function photoBlobOf(ref: string): Promise<Blob | null> {
  const kept = await readMeta(`${PHOTO_PREFIX}${ref}`);
  return kept?.valor instanceof Blob ? kept.valor : null;
}

async function previewOf(ref: string): Promise<string> {
  const known = previews.get(ref);
  if (known) return known;
  const blob = await photoBlobOf(ref);
  if (!blob) return '';
  const url = URL.createObjectURL(blob);
  previews.set(ref, url);
  return url;
}

const vault: ReportVault = {
  async load() {
    const kept = await readMeta(QUEUE_KEY);
    const saves = Array.isArray(kept?.valor) ? (kept.valor as ReportSave[]) : [];
    return Promise.all(saves.map(async (one) => (one.photo ? { ...one, photo: { ...one.photo, preview: await previewOf(one.photo.ref) } } : one)));
  },
  store: (saves) => writeMeta(QUEUE_KEY, saves),
  async loadDocument(key) {
    const kept = await readMeta(`${DOCUMENT_PREFIX}${key}`);
    return (kept?.valor as FieldDocument | undefined) ?? null;
  },
  storeDocument: (key, document) => writeMeta(`${DOCUMENT_PREFIX}${key}`, document),
  async dropPhoto(ref) {
    const url = previews.get(ref);
    if (url) URL.revokeObjectURL(url);
    previews.delete(ref);
    await removeMeta(`${PHOTO_PREFIX}${ref}`);
  },
};

const NO_SESSION = { ok: false as const, message: 'Sin sesión.' };
const targetOf = (ref: ReportRef, jwt: string) => ({ jwt, spaceId: ref.spaceId, clientId: ref.clientId });

/** The token to send with; none yet is the same as no signal (no status), never a 401 that would empty the queue. */
const tokenNow = (): string | null => session?.jwt || null;

const wire: ReportWire = {
  read: async (ref, reportId) => {
    const jwt = tokenNow();
    return jwt ? askReportDraft(targetOf(ref, jwt), ref.serviceId, ref.type, reportId) : NO_SESSION;
  },
  open: async (ref, request) => {
    const jwt = tokenNow();
    return jwt ? openReportForm(targetOf(ref, jwt), ref.serviceId, request) : NO_SESSION;
  },
  async upload(ref, commandId, photo) {
    const [jwt, blob] = [tokenNow(), await photoBlobOf(photo.ref)];
    if (!jwt || !blob) return NO_SESSION;
    return uploadFormPhoto(jwt, { chatId: ref.chatId }, commandId, blob, photo.stamp);
  },
  submit: async (ref, commandId, values) => {
    const jwt = tokenNow();
    return jwt ? submitAppForm(jwt, { chatId: ref.chatId }, commandId, values) : NO_SESSION;
  },
  notice: (commandId) => noticeOf(currentSocket(), commandId),
};

/** Sends only with the lock; a browser without Web Locks has a single sender per tab, as the chat's queue does. */
function exclusive(task: () => Promise<void>): Promise<unknown> {
  if (typeof navigator === 'undefined' || !navigator.locks) return task();
  return navigator.locks.request(SEND_LOCK, { ifAvailable: true }, async (lock) => (lock ? task() : null));
}

export const reportQueue = createReportQueue({ vault, wire, exclusive });

/** The live session's token, for what reads beside the queue (the camera's address). */
export const reportSessionJwt = (): string | null => session?.jwt || null;

/** The session the queue sends with, and what was left on the disk on its way; it tries again when the network is back. */
export function useReportQueueStart(jwt: string, userId: string | null): void {
  useEffect(() => {
    // Without a token yet (the PWA opened cold without signal, Portal E2E 22/12) the person's base still reads: the kept
    // report opens, and nothing goes out until the session arrives.
    session = jwt || userId ? { jwt, userId } : null;
    // The disk is read without signal too: a report born offline reopens (Portal APK E2E 22/12).
    if (userId) void reportQueue.hydrate();
    if (!jwt) return undefined;
    void reportQueue.kick();
    const kick = () => void reportQueue.kick();
    window.addEventListener('online', kick);
    return () => window.removeEventListener('online', kick);
  }, [jwt, userId]);
}

export async function keepReportPhoto(file: File): Promise<KeptPhoto> {
  const ref = crypto.randomUUID();
  await writeMeta(`${PHOTO_PREFIX}${ref}`, file);
  const preview = URL.createObjectURL(file);
  previews.set(ref, preview);
  return { ref, mime: file.type || 'image/jpeg', preview };
}

export const dropReportPhoto = (ref: string): Promise<void> => vault.dropPhoto(ref);
