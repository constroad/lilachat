import { copyOwnerOf, formCopyKey, scopeKeyOf, type CommandGroup, type CommandScope, type FieldJob, type FieldJobFile, type SavedForm, type ShortcutRow } from '@lilachat/shared';
import { asideKeys, dropAside, keepAside, readAside, readOneAside } from '../../../local/asideStore';
import { formsAsideOf, nombreDeLaBase } from '../../../local/baseLocal';
import { markSafe, watchKeeping } from '../../../local/unsavedWork';
import { shrinkPhotoBlob } from '../../shrinkPhoto';

/**
 * This browser's disk for the forms of the ⚡ without signal (José 17/12): the copies of the forms, the actions each
 * place offered, what waits to be sent and its photos. In Cache Storage, one entry per thing and per person, because
 * the local base does not always open on a phone; signing out deletes it whole (`borrarBaseDe`). Never throws.
 */
const JOB = 'job:';
const PHOTO = 'photo:';
const COPY = 'copy:';
const ACTIONS = 'actions:';
/** A photo of a form closed halfway is deleted past this: another tab may still have it open. */
const ORPHAN_MS = 24 * 60 * 60_000;

export type BrowserVault = ReturnType<typeof createBrowserVault>;

export function createBrowserVault(userId: string) {
  const store = formsAsideOf(nombreDeLaBase(userId));
  /** What the browser refused to keep still goes while this page lives. */
  const inMemory = new Map<string, Blob>();

  async function keepFile(file: File): Promise<FieldJobFile> {
    const photo = await shrinkPhotoBlob(file, file.name);
    const key = crypto.randomUUID();
    const kept = keepAside(store, PHOTO + key, { at: Date.now() }, photo.blob);
    if (!(await kept)) inMemory.set(key, photo.blob);
    return { key, ref: key, name: photo.name, mime: photo.mime || file.type || 'image/jpeg', sizeBytes: photo.blob.size };
  }
  const fileOf = async (file: FieldJobFile): Promise<Blob | null> => inMemory.get(file.ref) ?? (await readOneAside(store, PHOTO + file.ref))?.blob ?? null;
  async function dropFiles(files: readonly FieldJobFile[]): Promise<void> {
    files.forEach((file) => inMemory.delete(file.ref));
    await Promise.all(files.map((file) => dropAside(store, PHOTO + file.ref)));
  }

  const readJobs = async (): Promise<FieldJob[]> => (await readAside(store, JOB)).map((entry) => entry.info as FieldJob).sort((one, other) => one.createdAt - other.createdAt);
  async function keepJob(job: FieldJob): Promise<void> {
    const kept = keepAside(store, JOB + job.key, job);
    // Its photos too: with one only in memory, closing the page loses part of it.
    await watchKeeping(JOB + job.key, 'form', kept.then((safe) => safe && !job.files.some((file) => inMemory.has(file.ref))));
  }
  async function dropJob(key: string): Promise<void> {
    markSafe(JOB + key);
    await dropAside(store, JOB + key);
  }

  async function readCopy(key: string): Promise<SavedForm | null> {
    return ((await readOneAside(store, COPY + key))?.info as SavedForm | undefined) ?? null;
  }
  const writeCopy = async (key: string, copy: SavedForm): Promise<void> => void (await keepAside(store, COPY + key, copy));

  const readActions = async (scope: CommandScope): Promise<CommandGroup[] | null> => ((await readOneAside(store, ACTIONS + scopeKeyOf(scope)))?.info as CommandGroup[] | undefined) ?? null;
  const keepActions = async (scope: CommandScope, groups: readonly CommandGroup[]): Promise<void> => void (await keepAside(store, ACTIONS + scopeKeyOf(scope), groups));
  /** An action no longer offered here takes its copy with it: whoever lost the payments keeps no list of them. */
  async function keepOnlyCopiesOf(scope: CommandScope, rows: readonly ShortcutRow[]): Promise<void> {
    const offered = new Set(rows.map((row) => COPY + formCopyKey(scope, row)));
    const here = `${COPY}${scopeKeyOf(scope)}.`;
    await Promise.all((await asideKeys(store)).filter((key) => key.startsWith(here) && !offered.has(copyOwnerOf(key))).map((key) => dropAside(store, key)));
  }
  /** The place is gone for this person. */
  async function forgetPlace(scope: CommandScope): Promise<void> {
    await dropAside(store, ACTIONS + scopeKeyOf(scope));
    await keepOnlyCopiesOf(scope, []);
  }

  async function dropOrphans(jobs: readonly FieldJob[]): Promise<void> {
    const used = new Set(jobs.flatMap((job) => job.files.map((file) => PHOTO + file.ref)));
    for (const key of (await asideKeys(store)).filter((one) => one.startsWith(PHOTO) && !used.has(one))) {
      const at = ((await readOneAside(store, key))?.info as { at?: number } | undefined)?.at ?? 0;
      if (Date.now() - at > ORPHAN_MS) await dropAside(store, key);
    }
  }
  return { keepFile, fileOf, dropFiles, readJobs, keepJob, dropJob, readCopy, writeCopy, readActions, keepActions, keepOnlyCopiesOf, forgetPlace, dropOrphans };
}
