import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { DispatchDesk, dispatchToolsPath, DRIVE_VIDEO_SECONDS, driveFileRefusal, limaDay, ownRefusalOf, type DispatchPlace, type DispatchPort, type DriveFileFacts, type UploadAsked } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { jsonCall } from '../../api/jsonCall';
import { openCamera, type CapturedShot } from '../../chat/camara/cameraRequests';
import { prepared, preparedShot, sendToDrive, type DriveFile } from '../clients/useDriveUpload';

const portOf = ({ jwt, spaceId, chatId }: DispatchPlace): DispatchPort => ({
  async send(tool, args, requestId) {
    const reply = await jsonCall<unknown>(`${BASE_URL}/api${dispatchToolsPath(spaceId)}`, jwt, { method: 'POST', body: JSON.stringify({ tool, args, request_id: requestId, ...(chatId ? { chat_id: chatId } : {}) }) });
    return reply.ok ? reply.data : ownRefusalOf(reply.status, reply.message);
  },
  newId: () => Crypto.randomUUID(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

export const openDesk = (place: DispatchPlace): DispatchDesk => new DispatchDesk(portOf(place), limaDay(Date.now()));

type Ready = { source: DriveFile; facts: DriveFileFacts };
const CREATED = 201;
const OK = 200;

function uploadOf(place: DispatchPlace, preview: string, video: boolean, thermometer: boolean, ready: () => Promise<Ready>): UploadAsked {
  return {
    kind: video ? 'video' : 'photo',
    thermometer,
    preview,
    async send(upload, clientUploadId, onProgress) {
      const { source, facts } = await ready();
      const refusal = driveFileRefusal(upload, facts);
      if (refusal) return { ok: false, message: refusal };
      const sent = await sendToDrive(upload, source, clientUploadId, onProgress, { jwt: place.jwt, chatId: place.chatId ?? '', spaceId: place.spaceId });
      return sent.status === OK || sent.status === CREATED ? { ok: true } : { ok: false, ...(sent.message ? { message: sent.message } : {}) };
    },
  };
}

/** The camera writes to the cache, which Android may empty: the shot is kept until it lands. */
async function keptShot(shot: CapturedShot): Promise<CapturedShot> {
  const uri = `${FileSystem.documentDirectory}dispatch-${Crypto.randomUUID()}.${shot.mime.split('/')[1]}`;
  await FileSystem.copyAsync({ from: shot.uri, to: uri });
  return { ...shot, uri };
}

/** Obrix's camera, with the hour and the place burned by the server. False: closed, or without its permission. */
export async function shootEvidence(desk: DispatchDesk, place: DispatchPlace, thermometer: boolean): Promise<boolean> {
  const shot = await openCamera(thermometer ? { title: 'Foto del termómetro' } : { title: 'Evidencia del despacho', video: { maxSeconds: DRIVE_VIDEO_SECONDS } });
  if (shot === 'denied') desk.say({ message: 'Obrix necesita permiso para usar la cámara.', failed: true });
  if (!shot || shot === 'denied') return false;
  const kept = await keptShot(shot);
  void desk.upload(uploadOf(place, kept.uri, kept.mime.startsWith('video/'), thermometer, () => preparedShot(kept))).then((landed) => (landed ? FileSystem.deleteAsync(kept.uri, { idempotent: true }) : undefined));
  return true;
}

const GALLERY_MAX = 10;
export async function pickEvidence(desk: DispatchDesk, place: DispatchPlace): Promise<void> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: GALLERY_MAX });
  if (picked.canceled) return;
  picked.assets.forEach((asset) => void desk.upload(uploadOf(place, asset.uri, asset.type === 'video', false, () => prepared(asset))));
}
