import { useCallback, useMemo, useState } from 'react';
import { ToastAndroid } from 'react-native';
import { canSeeDrive, withAlbumMates, type DriveCopy, type DrivePlace, type DriveSaveMemory, type SpaceClient } from '@lilachat/shared';
import { useIsOffline } from '../useOpeningHold';
import type { ChatMessage } from '../useChat';
import type { DriveChipContextValue } from './DriveChip';
import { DriveSaveSheet } from './DriveSaveSheet';
import { queueDriveSave, readDriveMemory, rememberDrivePlace } from './driveSaveStore';

/**
 * «Guardar en el Drive» in a client's channel (José 22/12): the selection bar's action, the bubble's chip and the
 * sheet. Nothing for a chat that is not a client's, nor for who does not see its Drive.
 */
type Params = { client: SpaceClient | null; spaceId: string | undefined; jwt: string; chatId: string; me: string; messages: readonly ChatMessage[] };

export function useDriveSave({ client, spaceId, jwt, chatId, me, messages }: Params) {
  const offline = useIsOffline();
  const [openSeqs, setOpenSeqs] = useState<number[] | null>(null);
  const [memory, setMemory] = useState<DriveSaveMemory | null>(null);
  const allowed = Boolean(spaceId && client && client.services.length && canSeeDrive(client.access));
  const clientId = client?.id;
  // The sheet opens where the last save went: the memory is read first, so its first render already has it.
  const open = useCallback(
    (seqs: number[]) => {
      if (!clientId) return;
      void readDriveMemory(clientId).then((remembered) => {
        setMemory(remembered);
        setOpenSeqs(seqs);
      });
    },
    [clientId]
  );
  const chipContext = useMemo<DriveChipContextValue | null>(() => (allowed && client ? { services: client.services, open } : null), [allowed, client, open]);
  // An album is one card: choosing it by its first photo takes all of them (E2E 22/12: it saved only that one).
  const items = useMemo(() => {
    if (!openSeqs) return null;
    const seqs = withAlbumMates(openSeqs, messages);
    return messages.filter((one) => seqs.includes(one.seq)).sort((a, b) => a.seq - b.seq);
  }, [openSeqs, messages]);
  const save = (place: DrivePlace, names: string[]) => {
    if (!client || !items?.length) return;
    const previous: Record<string, DriveCopy | null> = Object.fromEntries(items.map((one) => [String(one.seq), one.driveCopy ?? null]));
    const seqs = items.map((one) => one.seq);
    const request = { seqs, serviceId: place.serviceId, folder: place.folder, names, key: `ds-${chatId.slice(-8)}-${seqs[0]}-${Date.now()}` };
    void queueDriveSave({ scope: { spaceId: spaceId ?? '', clientId: client.id, serviceId: place.serviceId, chatId }, request, previous, me, online: !offline });
    void rememberDrivePlace(client.id, place);
    if (offline) ToastAndroid.show('En cola: se guarda en el Drive al volver la señal.', ToastAndroid.SHORT);
    setOpenSeqs(null);
  };
  const sheet = allowed && client ? <DriveSaveSheet items={items} client={client} target={{ jwt, spaceId: spaceId ?? '', clientId: client.id }} online={!offline} memory={memory} onClose={() => setOpenSeqs(null)} onSave={save} /> : null;
  return { onSave: allowed ? open : undefined, chipContext, sheet };
}
