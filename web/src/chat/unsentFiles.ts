import { onSignalReturn } from '../signalReturn';
import { dictations, lilaChats, recordingKinds } from './voice/dictate';
import { useEffect } from 'react';
import type { TimemarkStampAsked } from '@lilachat/shared';
import { dropAside, keepAside, readAside, type AsideEntry } from '../local/asideStore';
import { nombreDeLaBase, type BaseLocal } from '../local/baseLocal';
import { aplicarEntrante } from '../local/mensajesLocales';
import { markSafe, watchKeeping } from '../local/unsavedWork';
import { stampOfFile, withStamp } from './camera/shotStamp';
import type { ArchivoPendiente } from './colaDeArchivos';
import type { ChatMessage } from './types';

/**
 * The files still going up outlive the page (José 16/12): each is kept as it was picked, with what it
 * carries (`asideStore`), until it is sent or discarded, and the next page prepares it and takes it up
 * again. The server knows its `clientKey`, so one that did arrive is not sent twice.
 */
const FILE_PREFIX = 'file:';
type KeptFile = Omit<ArchivoPendiente, 'archivo' | 'vista' | 'preparando' | 'progreso' | 'fallo'> & { type: string; stamp?: TimemarkStampAsked };

let owner: string | null = null;

/** The tab that sends a file holds its lock: another one opening meanwhile leaves it alone. */
const locks = new Map<string, () => void>();
function hold(clientKey: string): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request(`obrix-file:${clientKey}`, { ifAvailable: true }, (lock) => {
        resolve(Boolean(lock));
        return lock ? new Promise<void>((release) => locks.set(clientKey, release)) : undefined;
      })
      .catch(() => resolve(true));
  });
}

export function keepFile({ archivo, vista: _view, preparando: _preparing, progreso: _progress, fallo: _failure, ...rest }: ArchivoPendiente): void {
  if (!owner) return;
  void hold(rest.clientKey);
  const kept: KeptFile = { ...rest, type: archivo.type, stamp: archivo instanceof File ? stampOfFile(archivo) : undefined };
  void watchKeeping(rest.clientKey, 'file', keepAside(owner, FILE_PREFIX + rest.clientKey, kept, archivo));
}

export function dropFile(clientKey: string): void {
  markSafe(clientKey);
  if (owner) void dropAside(owner, FILE_PREFIX + clientKey);
  locks.get(clientKey)?.();
  locks.delete(clientKey);
}

function pendingOf({ key, info, blob }: AsideEntry): ArchivoPendiente[] {
  if (!key.startsWith(FILE_PREFIX) || !blob) return [];
  const { type, stamp, ...rest } = info as KeptFile;
  const file = new File([blob], rest.nombre, { type });
  return [{ ...rest, archivo: stamp ? withStamp(file, stamp) : file, vista: null, preparando: true }];
}

/** What an earlier page left unsent and no other tab is sending, in the order it was sent. */
export async function filesLeft(userId: string): Promise<ArchivoPendiente[]> {
  const left = (await readAside(nombreDeLaBase(userId))).flatMap(pendingOf);
  const mine = await Promise.all(left.map(async (one) => ((await hold(one.clientKey)) ? [one] : [])));
  return mine.flat().sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

type FileQueue = { configurar(options: { alConfirmar: (message: ChatMessage) => void }): void; retomar(files: ArchivoPendiente[]): Promise<void>; signalReturned(): Promise<void>; vaciar(): void };

/** Where the confirmed message goes and, once per person, what was left from before. */
export function useUnsentFiles(queue: FileQueue, { jwt, userId, base }: { jwt: string; userId: string; base: BaseLocal | null }): void {
  useEffect(() => {
    queue.configurar({ alConfirmar: (message) => base && void aplicarEntrante(base, message) });
  }, [queue, base]);
  useEffect(() => {
    const stop = onSignalReturn(() => void queue.signalReturned());
    return stop;
  }, [queue]);
  const signedIn = Boolean(jwt);
  useEffect(() => {
    const name = nombreDeLaBase(userId);
    if (!signedIn || owner === name) return;
    // Someone else used this tab before: their files are not mine to send.
    if (owner) {
      queue.vaciar();
      dictations.forget();
      recordingKinds.forget();
      lilaChats.forget();
    }
    owner = name;
    void filesLeft(userId).then((files) => (owner === name ? queue.retomar(files) : undefined));
  }, [queue, signedIn, userId]);
}
