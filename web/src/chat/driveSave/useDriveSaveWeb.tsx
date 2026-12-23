import { useCallback, useEffect, useMemo, useState } from 'react';
import { canSeeDrive, isDriveSavable, type DriveCopy, type DrivePlace } from '@lilachat/shared';
import { useClientOfChat } from '../../spaces/clients/useSpaceClients';
import type { MensajeEnPantalla } from '../types';
import type { DriveChipWebValue } from './DriveChipWeb';
import { DriveSaveSheetWeb } from './DriveSaveSheetWeb';
import { drainDriveSaves, queueDriveSave, readDriveMemory, rememberDrivePlace, subscribeDriveRefusal } from './driveSaveStore';

/**
 * «Guardar en el Drive» of a client's channel on the web (José 22/12): the menu's and the selection's action, the
 * bubble's chip and the sheet. Nothing for a chat that is not a client's, nor for who does not see its Drive.
 */
type Params = { chatId: string; spaceId: string | undefined; jwt: string; me: string; messages: readonly MensajeEnPantalla[] | null; encrypted: boolean; onNotice: (text: string) => void };

/** An album is one card on the web: its menu saves every photo of it. */
function withAlbums(chosen: readonly MensajeEnPantalla[], messages: readonly MensajeEnPantalla[]): MensajeEnPantalla[] {
  const albums = new Set(chosen.map((one) => one.media?.album).filter(Boolean));
  const extra = albums.size ? messages.filter((one) => one.media?.album && albums.has(one.media.album)) : [];
  return [...new Map([...chosen, ...extra].map((one) => [one.seq, one])).values()].sort((a, b) => a.seq - b.seq);
}

const useOnline = () => {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
};

export function useDriveSaveWeb({ chatId, spaceId, jwt, me, messages, encrypted, onNotice }: Params) {
  const client = useClientOfChat(chatId);
  const online = useOnline();
  const [openSeqs, setOpenSeqs] = useState<number[] | null>(null);
  const allowed = Boolean(!encrypted && spaceId && client && client.services.length && canSeeDrive(client.access));
  useEffect(() => subscribeDriveRefusal(onNotice), [onNotice]);
  // Back online (the socket may not have dropped): what waited goes now.
  useEffect(() => {
    if (online && jwt) void drainDriveSaves(jwt);
  }, [online, jwt]);
  const open = useCallback((seqs: number[]) => setOpenSeqs(seqs), []);
  const chip = useMemo<DriveChipWebValue | null>(() => (allowed && client ? { services: client.services, open } : null), [allowed, client, open]);
  const items = useMemo(() => (openSeqs && messages ? messages.filter((one) => openSeqs.includes(one.seq) && !one.estado).sort((a, b) => a.seq - b.seq) : []), [openSeqs, messages]);
  /** Offered only when every one is a photo, video or document. */
  const offerFor = useCallback(
    (chosen: readonly MensajeEnPantalla[]) => {
      const all = withAlbums(chosen, messages ?? []);
      return allowed && all.length > 0 && all.every((one) => !one.estado && isDriveSavable(one)) ? () => open(all.map((one) => one.seq)) : undefined;
    },
    [allowed, open, messages]
  );
  const save = (place: DrivePlace, names: string[]) => {
    if (!client || !spaceId || !items.length) return;
    const previous: Record<string, DriveCopy | null> = Object.fromEntries(items.map((one) => [String(one.seq), one.driveCopy ?? null]));
    const seqs = items.map((one) => one.seq);
    queueDriveSave({ spaceId, clientId: client.id, chatId, request: { seqs, serviceId: place.serviceId, folder: place.folder, names, key: `ds-${chatId.slice(-8)}-${seqs[0]}-${Date.now()}` }, previous, jwt, me });
    rememberDrivePlace(client.id, place);
    if (!online) onNotice('En cola: se guarda en el Drive al volver la señal.');
    setOpenSeqs(null);
  };
  const sheet = allowed && client && spaceId && items.length ? <DriveSaveSheetWeb key={items.map((one) => one.seq).join('-')} items={items} client={client} target={{ jwt, spaceId, clientId: client.id }} online={online} memory={readDriveMemory(client.id)} onClose={() => setOpenSeqs(null)} onSave={save} /> : null;
  return { chip, offerFor, sheet };
}
