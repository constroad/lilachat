import { CLIENT_ID } from './bots.js';
import { compareNamesNumeric } from './compareText.js';
import { documentTypeOf } from './driveUpload.js';
import { folderPathOf, type ServiceFile } from './serviceFiles.js';
import type { ClientServiceStatus } from './clientChannels.js';

/**
 * «Guardar en el Drive del servicio» (José 22/12, prototype «Obrix guardar en el Drive»): a photo, a video or a
 * document already sent to a client's channel is kept in one of the client's services' Drive, in a folder by its
 * PATH (Portal finds or makes each level, so it also works without signal), with the name the person chose. The
 * message keeps where it went (`DriveCopy`) and the bubble shows it; a tap moves it. As «Mover a» of IA Links. PURE.
 */

/** `queued`: only on the phone, waiting for signal; `saving`: the server is at it; `failed`: said, and a tap retries. */
export type DriveCopyStatus = 'queued' | 'saving' | 'done' | 'failed';
/** `mediaId`: Portal's file id, what a later move names. `by`: who saved it. */
export type DriveCopy = { serviceId: string; folder: string[]; name: string; status: DriveCopyStatus; by: string; at: string; mediaId?: string; message?: string };
export type DrivePlace = { serviceId: string; folder: string[] };
/** What the phone asks: those messages, to that place, with those names (without extension), once per `key`. */
export type DriveSaveRequest = DrivePlace & { seqs: number[]; names: string[]; key?: string };

export const DRIVE_FOLDER_SEGMENT_MAX = 80;
export const DRIVE_FOLDER_DEPTH_MAX = 6;
export const DRIVE_NAME_MAX = 120;
/** At most one album at a time: the chat groups up to this many shots. */
export const DRIVE_SAVE_MAX = 30;
const KEY_MAX = 64;
const MESSAGE_MAX = 200;
const TIME_ZONE = 'America/Lima';

export const DRIVE_SAVE_ACTION = 'Guardar en el Drive';
export const DRIVE_SAVE_FAILED = 'No se pudo guardar en el Drive. Revisa tu señal y vuelve a intentarlo.';
export const DRIVE_MOVE_ACTION = 'Cambiar en el Drive';

const plain = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const SAVABLE_KINDS: readonly string[] = ['image', 'video', 'file'];

/** What a new folder's name cannot be: empty, with a slash, too long or one that is already there. */
export function folderNameProblem(name: string, siblings: readonly string[]): string | null {
  const clean = name.trim();
  if (!clean) return 'Escribe un nombre para la carpeta.';
  if (clean.includes('/')) return 'El nombre no puede llevar «/».';
  if (clean.length > DRIVE_FOLDER_SEGMENT_MAX) return `Máximo ${DRIVE_FOLDER_SEGMENT_MAX} letras.`;
  return siblings.some((one) => plain(one) === plain(clean)) ? `Ya hay una carpeta «${clean}» aquí.` : null;
}

const startsWith = (path: readonly string[], prefix: readonly string[]) => prefix.every((part, index) => path[index] === part);
const segmentsOf = (path: string): string[] => path.split('/').map((part) => part.trim()).filter(Boolean);

/**
 * The folders right under `parent`: those the files hang from, the empty ones Portal lists (`folders`, «A / B»)
 * and the ones made here that hold nothing yet (`made`), each with how many files hang from it, sub-folders included.
 */
export function driveChildFolders(files: readonly ServiceFile[], folders: readonly string[], made: readonly (readonly string[])[], parent: readonly string[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  const see = (path: readonly string[], weight: number) => {
    if (path.length <= parent.length || !startsWith(path, parent)) return;
    const name = path[parent.length]!;
    counts.set(name, (counts.get(name) ?? 0) + weight);
  };
  files.forEach((file) => see(folderPathOf(file), 1));
  folders.forEach((folder) => see(segmentsOf(folder), 0));
  made.forEach((path) => see(path, 0));
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => compareNamesNumeric(a.name, b.name));
}

/** Characters a Drive or a disk refuses, and the spaces they leave, out. */
const cleanName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DRIVE_NAME_MAX);

/** «Riego km 2.jpg»: the extension once, whatever the person typed; `fallback` when nothing is left. */
export function driveFileNameOf(name: string, extension: string, fallback = 'archivo'): string {
  const ext = extension.toLowerCase();
  const bare = cleanName(name).replace(new RegExp(`\\.${ext}$`, 'i'), '').trim();
  return `${bare || cleanName(fallback) || 'archivo'}.${ext}`;
}

/** One name for many: «Riego (1)», «Riego (2)»… in the order chosen; an empty one keeps each file's own. */
export function driveSaveNames(originals: readonly string[], base: string): string[] {
  const clean = cleanName(base);
  if (!clean) return [...originals];
  return originals.length === 1 ? [clean] : originals.map((_, index) => `${clean} (${index + 1})`);
}

let limaClock: Intl.DateTimeFormat | null = null;
const limaStamp = (iso: string): string => {
  const parts = Object.fromEntries((limaClock ??= new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })).formatToParts(new Date(iso)).map((part) => [part.type, part.value]));
  return `${parts.year}${parts.month}${parts.day}_${parts.hour}${parts.minute}${parts.second}`;
};

type MediaFacts = { mime?: string; fileName?: string };

/** A shot's camera-like name from when it was sent («IMG_20261222_091204»); a document keeps its own, without extension. */
export function originalDriveName(media: MediaFacts, sentAt: string): string {
  const own = media.fileName ? cleanName(media.fileName.replace(/\.[a-z0-9]{1,5}$/i, '')) : '';
  if (own && !media.mime?.startsWith('image/') && !media.mime?.startsWith('video/')) return own;
  return `${media.mime?.startsWith('video/') ? 'VID' : 'IMG'}_${limaStamp(sentAt)}`;
}

const EXTENSIONS: Readonly<Record<string, string>> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };

/** The extension the Drive file takes: the document's own, or the one of its type. */
export function driveExtensionOf(media: MediaFacts): string {
  const own = /\.([a-z0-9]{1,5})$/i.exec(media.fileName ?? '')?.[1]?.toLowerCase();
  if (media.mime && EXTENSIONS[media.mime]) return EXTENSIONS[media.mime]!;
  return own ?? (media.mime?.startsWith('video/') ? 'mp4' : 'jpg');
}

type SavableMessage = { kind?: string; deletedAt?: unknown; media?: (MediaFacts & { mediaId?: string; animated?: boolean }) | null };

/** Photos, videos and the documents the Drive takes; never a sticker, a voice note nor a deleted message. */
export function isDriveSavable(message: SavableMessage): boolean {
  const { media } = message;
  if (message.deletedAt || !media?.mediaId || !SAVABLE_KINDS.includes(message.kind ?? '') || media.animated) return false;
  if (message.kind === 'file') return documentTypeOf(media.fileName ?? '', media.mime ?? '') !== null;
  return Boolean(media.mime?.startsWith(message.kind === 'video' ? 'video/' : 'image/'));
}

/** A folder path as the server takes it: each level trimmed, no slash, at most 6 levels. Null if any level is off. */
export function drivePathOf(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length > DRIVE_FOLDER_DEPTH_MAX) return null;
  const path = raw.map((part) => (typeof part === 'string' ? part.trim() : ''));
  return path.every((part) => part && !part.includes('/') && part.length <= DRIVE_FOLDER_SEGMENT_MAX) ? path : null;
}

const areSeqs = (raw: unknown): raw is number[] => Array.isArray(raw) && raw.length > 0 && raw.length <= DRIVE_SAVE_MAX && raw.every((seq) => Number.isInteger(seq) && seq > 0);
const areNames = (raw: unknown, count: number): raw is string[] => Array.isArray(raw) && raw.length === count && raw.every((name) => typeof name === 'string' && name.length <= DRIVE_NAME_MAX);

/** The phone's request, with closed keys; anything off the contract is null (a 400). */
export function driveSaveRequestOf(raw: unknown): DriveSaveRequest | null {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const { seqs, names, serviceId, key } = input;
  const folder = drivePathOf(input.folder);
  if (!areSeqs(seqs) || !areNames(names, seqs.length) || typeof serviceId !== 'string' || !CLIENT_ID.test(serviceId) || !folder) return null;
  return { seqs, serviceId, folder, names, ...(typeof key === 'string' && key && key.length <= KEY_MAX ? { key } : {}) };
}

const STATUSES: readonly DriveCopyStatus[] = ['queued', 'saving', 'done', 'failed'];

/** A stored or announced copy, checked; null when it is not one. */
export function driveCopyOf(raw: unknown): DriveCopy | null {
  const input = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null;
  if (!input) return null;
  const folder = drivePathOf(input.folder);
  const { serviceId, name, status, by, at, mediaId, message } = input;
  if (typeof serviceId !== 'string' || !folder || typeof name !== 'string' || !STATUSES.includes(status as DriveCopyStatus) || typeof by !== 'string' || typeof at !== 'string') return null;
  return {
    serviceId, folder, name, status: status as DriveCopyStatus, by, at,
    ...(typeof mediaId === 'string' && mediaId ? { mediaId } : {}),
    ...(typeof message === 'string' && message ? { message: message.slice(0, MESSAGE_MAX) } : {}),
  };
}

export const sameDrivePlace = (a: DrivePlace, b: DrivePlace): boolean => a.serviceId === b.serviceId && a.folder.length === b.folder.length && startsWith(a.folder, b.folder);

/**
 * «Fotos de obra › 22 dic · Imprimación Av. Los Pinos»: the folder first, which is what a long service name cut on a
 * phone hid (E2E 22/12), then the service if it is still listed.
 */
export function drivePlaceLabel(place: DrivePlace, services: readonly { id: string; name: string }[]): string {
  const service = services.find((one) => one.id === place.serviceId)?.name;
  const folder = place.folder.join(' › ');
  return [folder, service].filter(Boolean).join(' · ') || 'Drive del servicio';
}

/** A save the server never finished (it restarted mid-way): after this it reads as failed, and a tap retries it. */
export const DRIVE_SAVING_STALE_MS = 15 * 60_000;
export const isStaleSaving = (copy: DriveCopy, now: number): boolean => copy.status === 'saving' && now - Date.parse(copy.at) > DRIVE_SAVING_STALE_MS;

export type DriveChip = { label: string; state: DriveCopyStatus };

/** What the bubble says under a photo or an album: where it is and how it is going; null when nothing was kept. */
export function driveCopyChip(copies: readonly (DriveCopy | undefined)[], total: number, services: readonly { id: string; name: string }[], now = Date.now()): DriveChip | null {
  const kept = copies.filter((one): one is DriveCopy => Boolean(one)).map((one) => (isStaleSaving(one, now) ? { ...one, status: 'failed' as const } : one));
  if (!kept.length) return null;
  const state: DriveCopyStatus = (['failed', 'queued', 'saving'] as const).find((one) => kept.some((copy) => copy.status === one)) ?? 'done';
  if (state === 'failed') return { label: 'No se guardó en el Drive · Toca para reintentar', state };
  const together = kept.length === total && kept.every((copy) => sameDrivePlace(copy, kept[0]!));
  const where = together ? drivePlaceLabel(kept[0]!, services) : `${kept.length} de ${total} en el Drive`;
  return { label: state === 'queued' ? `En cola · ${where}` : where, state };
}

type ServiceLike = { id: string; status: ClientServiceStatus };
/** What the phone remembers: the last service used, and the last folder in each. */
export type DriveSaveMemory = { serviceId: string; folders: Record<string, string[]> };

/** Where the sheet opens: where the files already are; else the last service and folder used; else the first in progress, at its root. */
export function driveSaveTargetOf(services: readonly ServiceLike[], memory: DriveSaveMemory | null, current?: DrivePlace): DrivePlace | null {
  if (current) return { serviceId: current.serviceId, folder: [...current.folder] };
  const remembered = memory && services.some((one) => one.id === memory.serviceId) ? memory.serviceId : null;
  const serviceId = remembered ?? services.find((one) => one.status === 'in_progress')?.id ?? services[0]?.id;
  if (!serviceId) return null;
  return { serviceId, folder: [...(memory?.folders[serviceId] ?? [])] };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const kindOfMime = (mime: string): 'photo' | 'video' | 'document' => (mime.startsWith('image/') ? 'photo' : mime.startsWith('video/') ? 'video' : 'document');

/** The sheet's subtitle: «Foto», «Video», «Documento» or «3 archivos · 2 fotos y 1 video». */
export function driveSaveTitle(mimes: readonly string[]): string {
  const kinds = mimes.map(kindOfMime);
  if (kinds.length === 1) return { photo: 'Foto', video: 'Video', document: 'Documento' }[kinds[0]!];
  const count = (kind: string) => kinds.filter((one) => one === kind).length;
  const parts = [count('photo') ? plural(count('photo'), 'foto', 'fotos') : '', count('video') ? plural(count('video'), 'video', 'videos') : '', count('document') ? plural(count('document'), 'documento', 'documentos') : ''].filter(Boolean);
  const said = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}` : parts[0];
  return `${kinds.length} archivos · ${said}`;
}

/** The button: «Guardar en «22 dic»» or, at the root, «Guardar en el Drive del servicio» («Mover al…»). */
export function driveSaveButton(place: DrivePlace, moving: boolean): string {
  const folder = place.folder[place.folder.length - 1];
  if (folder) return `${moving ? 'Mover a' : 'Guardar en'} «${folder}»`;
  return moving ? 'Mover al Drive del servicio' : 'Guardar en el Drive del servicio';
}

/**
 * The copies a request paints before the server answers: «en cola» without signal, «guardando» when it goes. A file
 * already in the Drive keeps its `mediaId`, so a move is still a move.
 */
export function pendingDriveCopies(input: { request: DriveSaveRequest; previous: Record<string, DriveCopy | null>; by: string; status: 'queued' | 'saving'; at: string }): { seq: number; copy: DriveCopy }[] {
  const { request, previous, by, status, at } = input;
  return request.seqs.map((seq, index) => {
    const before = previous[String(seq)];
    const mediaId = before?.status === 'done' ? before.mediaId : undefined;
    return { seq, copy: { serviceId: request.serviceId, folder: request.folder, name: request.names[index] ?? '', status, by, at, ...(mediaId ? { mediaId } : {}) } };
  });
}
