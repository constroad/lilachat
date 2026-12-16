import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { DispatchDesk, dispatchToolsPath, DRIVE_VIDEO_SECONDS, driveFileRefusal, limaDay, ownRefusalOf, type DispatchPlace, type DispatchPort, type KeptUpload, type UploadAsked } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { jsonCall } from '../../api/jsonCall';
import { openCamera } from '../../chat/camara/cameraRequests';
import { prepared, preparedShot, sendToDrive } from '../clients/useDriveUpload';
import { dropEvidence, evidenceWaiting, isVideoSource, keepEvidence, keptSource, uriOf, type EvidenceSource } from './uploadShelf';

const portOf = ({ jwt, spaceId, chatId }: DispatchPlace): DispatchPort => ({
  async send(tool, args, requestId) {
    const reply = await jsonCall<unknown>(`${BASE_URL}/api${dispatchToolsPath(spaceId)}`, jwt, { method: 'POST', body: JSON.stringify({ tool, args, request_id: requestId, ...(chatId ? { chat_id: chatId } : {}) }) });
    return reply.ok ? reply.data : ownRefusalOf(reply.status, reply.message);
  },
  newId: () => Crypto.randomUUID(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

export const openDesk = (place: DispatchPlace): DispatchDesk => new DispatchDesk(portOf(place), limaDay(Date.now()));

const CREATED = 201;
const OK = 200;

/** One photo or video, with its own copy on the phone until it lands: closing the app loses none. */
function uploadOf(place: DispatchPlace, source: EvidenceSource, thermometer: boolean): UploadAsked {
  return {
    kind: isVideoSource(source) ? 'video' : 'photo',
    thermometer,
    preview: uriOf(source),
    keep: (id, dispatchId) => keepEvidence({ id, spaceId: place.spaceId, dispatchId, thermometer, keptAt: Date.now(), source }),
    forget: (id) => dropEvidence({ id, source }),
    async send(upload, clientUploadId, onProgress) {
      const { source: file, facts } = await ('shot' in source ? preparedShot(source.shot) : prepared(source.asset));
      const refusal = driveFileRefusal(upload, facts);
      if (refusal) return { ok: false, message: refusal };
      const sent = await sendToDrive(upload, file, clientUploadId, onProgress, { jwt: place.jwt, chatId: place.chatId ?? '', spaceId: place.spaceId });
      return sent.status === OK || sent.status === CREATED ? { ok: true } : { ok: false, ...(sent.message ? { message: sent.message } : {}) };
    },
  };
}

/** Its copy, or itself when the phone has no room for one. */
const copyOf = (source: EvidenceSource): Promise<EvidenceSource> => keptSource(source).catch(() => source);

/** What an earlier visit to this screen left without sending. */
export const keptUploads = async (place: DispatchPlace): Promise<KeptUpload[]> =>
  (await evidenceWaiting(place.spaceId)).map(({ id, dispatchId, thermometer, source }) => ({ id, dispatchId, asked: uploadOf(place, source, thermometer) }));

/** Obrix's camera, with the hour and the place burned by the server. False: closed, or without its permission. */
export async function shootEvidence(desk: DispatchDesk, place: DispatchPlace, thermometer: boolean): Promise<boolean> {
  const shot = await openCamera(thermometer ? { title: 'Foto del termómetro' } : { title: 'Evidencia del despacho', video: { maxSeconds: DRIVE_VIDEO_SECONDS } });
  if (shot === 'denied') desk.say({ message: 'Obrix necesita permiso para usar la cámara.', failed: true });
  if (!shot || shot === 'denied') return false;
  void desk.upload(uploadOf(place, await copyOf({ shot }), thermometer));
  return true;
}

const GALLERY_MAX = 10;
export async function pickEvidence(desk: DispatchDesk, place: DispatchPlace): Promise<void> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: GALLERY_MAX });
  if (picked.canceled) return;
  for (const { uri, type, mimeType, fileName, fileSize, duration, width, height } of picked.assets) {
    void desk.upload(uploadOf(place, await copyOf({ asset: { uri, type, mimeType, fileName, fileSize, duration, width, height } }), false));
  }
}
