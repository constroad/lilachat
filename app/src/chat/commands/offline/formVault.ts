import * as FileSystem from 'expo-file-system/legacy';
import { copyOwnerOf, formCopyKey, scopeKeyOf, type CommandGroup, type CommandScope, type FieldJobFile, type SavedForm, type ShortcutRow } from '@lilachat/shared';
import { keepFieldFile } from '../../../spaces/clients/fieldQueueStore';
import { shrinkPhotoFile } from '../../shrinkPhoto';

/**
 * This phone's disk for the forms of the ⚡ without signal (José 17/12): the copy of each form and the actions each
 * place offered, one file each (a form with its lists does not fit an AsyncStorage row). What waits to be sent lives
 * in the field queue. Signing out deletes the folder. The web's twin is `offline/formVault`.
 */
const FOLDER = `${FileSystem.documentDirectory ?? ''}form-copies/`;
const COPY = 'copy-';
const ACTIONS = 'actions-';
const JSON_FILE = '.json';
/** Signing out halfway a write: what was being written belongs to whoever left. */
let owner = 0;

const pathOf = (key: string): string => `${FOLDER}${key}${JSON_FILE}`;
const remove = (uri: string) => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);

async function read<T>(key: string): Promise<T | null> {
  try {
    return JSON.parse(await FileSystem.readAsStringAsync(pathOf(key))) as T;
  } catch {
    return null;
  }
}
/** Whole or nothing: a copy cut halfway would not open. */
async function write(key: string, value: unknown): Promise<void> {
  const mine = owner;
  const half = `${FOLDER}${key}.${Date.now()}.tmp`;
  try {
    await FileSystem.makeDirectoryAsync(FOLDER, { intermediates: true }).catch(() => undefined);
    await FileSystem.writeAsStringAsync(half, JSON.stringify(value));
    if (mine === owner) await FileSystem.moveAsync({ from: half, to: pathOf(key) });
  } finally {
    await remove(half);
  }
}

export const readCopy = (key: string): Promise<SavedForm | null> => read<SavedForm>(COPY + key);
export const writeCopy = (key: string, copy: SavedForm): Promise<void> => write(COPY + key, copy);
export const readActions = (scope: CommandScope): Promise<CommandGroup[] | null> => read<CommandGroup[]>(ACTIONS + scopeKeyOf(scope));
export const keepActions = (scope: CommandScope, groups: readonly CommandGroup[]): Promise<void> => write(ACTIONS + scopeKeyOf(scope), groups).catch(() => undefined);

/** An action no longer offered here takes its copy with it: whoever lost it keeps no list of it. */
export async function keepOnlyCopiesOf(scope: CommandScope, rows: readonly ShortcutRow[]): Promise<void> {
  const offered = new Set(rows.map((row) => `${COPY}${formCopyKey(scope, row)}${JSON_FILE}`));
  const here = `${COPY}${scopeKeyOf(scope)}.`;
  const files = await FileSystem.readDirectoryAsync(FOLDER).catch(() => []);
  await Promise.all(files.filter((file) => file.startsWith(here) && !offered.has(copyOwnerOf(file))).map((file) => remove(FOLDER + file)));
}
/** The place is gone for this person. */
export async function forgetPlace(scope: CommandScope): Promise<void> {
  await remove(pathOf(ACTIONS + scopeKeyOf(scope)));
  await keepOnlyCopiesOf(scope, []);
}
/** Other work without signal that lives with the copies and leaves with them («Despachos»). */
export const readKept = read;
export const keepBeside = write;
export const keptOwner = (): number => owner;
export const keptFiles = async (): Promise<string[]> => (await FileSystem.readDirectoryAsync(FOLDER).catch(() => [])).filter((file) => file.endsWith(JSON_FILE)).map((file) => file.slice(0, -JSON_FILE.length));

/** On logout. */
export async function forgetFormCopies(): Promise<void> {
  owner += 1;
  await remove(FOLDER);
}

const PDF = 'application/pdf';
const nameOf = (mime: string): string => (mime === PDF ? 'voucher.pdf' : mime === 'image/png' ? 'foto.png' : 'foto.jpg');
/** On disk and lighter before anything goes up; the queue's own folder, so a sent or discarded one is deleted there. */
export async function keepFormPhoto(photo: { uri: string; mime: string }): Promise<FieldJobFile> {
  const light = await shrinkPhotoFile({ uri: photo.uri, mimeType: photo.mime, fileName: nameOf(photo.mime) });
  try {
    return await keepFieldFile({ uri: light.uri, name: light.fileName, mime: light.mimeType, sizeBytes: light.sizeBytes });
  } finally {
    if (light.temporary) await remove(light.uri);
  }
}
