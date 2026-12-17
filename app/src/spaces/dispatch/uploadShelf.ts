import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import type { ImagePickerAsset } from 'expo-image-picker';
import { shelfOf, shelved, type ShelfEntry } from '@lilachat/shared';
import type { CapturedShot } from '../../chat/camara/cameraRequests';

/** A shot of Obrix's camera with its stamp, or what the gallery gave. */
export type EvidenceSource = { shot: CapturedShot } | { asset: Pick<ImagePickerAsset, 'uri' | 'type' | 'mimeType' | 'fileName' | 'fileSize' | 'duration' | 'width' | 'height'> };
export type EvidenceEntry = ShelfEntry<EvidenceSource>;

const KEY = 'lilachat:dispatch-uploads';
const FOLDER = `${FileSystem.documentDirectory ?? ''}dispatch-uploads/`;

export const uriOf = (source: EvidenceSource): string => ('shot' in source ? source.shot.uri : source.asset.uri);
export const isVideoSource = (source: EvidenceSource): boolean => ('shot' in source ? source.shot.mime.startsWith('video/') : source.asset.type === 'video');
const removeFile = (entry: EvidenceEntry) => FileSystem.deleteAsync(uriOf(entry.source), { idempotent: true }).catch(() => undefined);

/** Out of the camera's or the gallery's cache, which Android may empty. */
export async function keptSource(source: EvidenceSource): Promise<EvidenceSource> {
  await FileSystem.makeDirectoryAsync(FOLDER, { intermediates: true }).catch(() => undefined);
  const from = uriOf(source);
  const extension = /\.\w{2,5}$/.exec(from)?.[0] ?? '';
  const uri = `${FOLDER}${Crypto.randomUUID()}${extension}`;
  await FileSystem.copyAsync({ from, to: uri });
  return 'shot' in source ? { shot: { ...source.shot, uri } } : { asset: { ...source.asset, uri } };
}

async function read(): Promise<EvidenceEntry[]> {
  const raw = await AsyncStorage.getItem(KEY);
  const entries: unknown = raw ? JSON.parse(raw) : [];
  return Array.isArray(entries) ? (entries as EvidenceEntry[]) : [];
}

let turn: Promise<unknown> = Promise.resolve();
/** One change after the other: ten photos picked at once write the same index. */
function change(next: (entries: EvidenceEntry[]) => EvidenceEntry[]): Promise<void> {
  const mine = turn.then(async () => AsyncStorage.setItem(KEY, JSON.stringify(next(await read()))));
  turn = mine.catch(() => undefined);
  return mine;
}

export const keepEvidence = (entry: EvidenceEntry): Promise<void> => change((entries) => shelved(entries, entry));

export async function dropEvidence(entry: Pick<EvidenceEntry, 'id' | 'source'>): Promise<void> {
  await change((entries) => entries.filter((one) => one.id !== entry.id));
  await FileSystem.deleteAsync(uriOf(entry.source), { idempotent: true });
}

export const evidenceSpaces = async (): Promise<string[]> => (await read()).map((entry) => entry.spaceId);

/** What this space left without sending; the expired ones go with their files. */
export async function evidenceWaiting(spaceId: string): Promise<EvidenceEntry[]> {
  const { waiting, expired } = shelfOf(await read(), spaceId, Date.now());
  if (expired.length) {
    const gone = new Set(expired.map((entry) => entry.id));
    await change((entries) => entries.filter((entry) => !gone.has(entry.id)));
    await Promise.all(expired.map(removeFile));
  }
  return waiting;
}

/** On logout: the photos of a load belong to whoever took them. */
export async function forgetEvidence(): Promise<void> {
  await change(() => []).catch(() => undefined);
  await FileSystem.deleteAsync(FOLDER, { idempotent: true }).catch(() => undefined);
}
