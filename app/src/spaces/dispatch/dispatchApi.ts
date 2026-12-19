import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import { DispatchDesk, dispatchToolsPath, nameInMoment, saveMeasured, DRIVE_VIDEO_SECONDS, driveFileRefusal, limaDay, ownRefusalOf, resumeDispatches, stampFieldsOf, temperatureReading, type DispatchPlace, type DispatchPort, type KeptUpload, type ShotMoment, type TemperatureDraft, type ThermometerShot, type UploadAsked, waitedSince } from '@lilachat/shared';
import { loadCredential } from '../../auth/credentialStore';
import { BASE_URL } from '../../api/client';
import { jsonCall } from '../../api/jsonCall';
import { shrinkPhotoFile } from '../../chat/shrinkPhoto';
import { subirPorXhr } from '../../chat/subidaXhr';
import { openCamera, type CameraAsk, type CapturedShot } from '../../chat/camara/cameraRequests';
import { pickDriveFiles, prepared, preparedShot, sendToDrive } from '../clients/useDriveUpload';
import { watchDeskUploads } from './deskUploads';
import { offlinePlant, plantsWaiting } from './plantMemory';
import { dropEvidence, evidenceSpaces, evidenceWaiting, isVideoSource, keepEvidence, keptSource, uriOf, type EvidenceSource } from './uploadShelf';

const portOf = ({ jwt, spaceId, chatId }: DispatchPlace): DispatchPort => ({
  async send(tool, args, requestId, doneAt) {
    const reply = await jsonCall<unknown>(`${BASE_URL}/api${dispatchToolsPath(spaceId)}`, jwt, { method: 'POST', body: JSON.stringify({ tool, args, request_id: requestId, ...waitedSince(doneAt), ...(chatId ? { chat_id: chatId } : {}) }) });
    return reply.ok ? reply.data : ownRefusalOf(reply.status, reply.message);
  },
  newId: () => Crypto.randomUUID(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

export const openDesk = (place: DispatchPlace): DispatchDesk => watchDeskUploads(new DispatchDesk(offlinePlant(place.spaceId, portOf(place)), limaDay(Date.now())));

const CREATED = 201;
const OK = 200;

/** One photo or video, with its own copy on the phone until it lands: closing the app loses none. */
export function uploadOf(place: DispatchPlace, source: EvidenceSource, thermometer: boolean, moment?: ShotMoment): UploadAsked {
  return {
    kind: isVideoSource(source) ? 'video' : 'photo',
    thermometer,
    ...(moment ? { moment } : {}),
    preview: uriOf(source),
    keep: (id, dispatchId) => keepEvidence({ id, spaceId: place.spaceId, dispatchId, thermometer, ...(moment ? { moment } : {}), keptAt: Date.now(), source }),
    forget: (id) => dropEvidence({ id, source }),
    async send(upload, clientUploadId, onProgress) {
      const { source: file, facts } = await ('shot' in source ? preparedShot(source.shot) : prepared(source.asset));
      const refusal = driveFileRefusal(upload, facts);
      if (refusal) return { ok: false, message: refusal };
      const sent = await sendToDrive(upload, { ...file, name: nameInMoment(file.name, moment) }, clientUploadId, onProgress, { jwt: place.jwt, chatId: place.chatId ?? '', spaceId: place.spaceId });
      return sent.status === OK || sent.status === CREATED ? { ok: true, ...(sent.mediaId ? { fileId: sent.mediaId } : {}) } : { ok: false, ...(sent.message ? { message: sent.message } : {}), ...(sent.status === undefined ? { unanswered: true as const } : {}) };
    },
  };
}

/** Its copy, or itself when the phone has no room for one. */
export const copyOf = (source: EvidenceSource): Promise<EvidenceSource> => keptSource(source).catch(() => source);

/** A shot of the camera that stays open: its upload is drawn now, and everything else waits for its copy. */
export function burstUploadOf(place: DispatchPlace, source: EvidenceSource, moment: ShotMoment): UploadAsked {
  const copied = copyOf(source).then((copy) => uploadOf(place, copy, false, moment));
  return {
    ...uploadOf(place, source, false, moment),
    keep: async (id, dispatchId) => (await copied).keep?.(id, dispatchId),
    forget: async (id) => (await copied).forget?.(id),
    send: async (...sent) => (await copied).send(...sent),
  };
}

/** What an earlier visit to this screen left without sending. */
export const keptUploads = async (place: DispatchPlace): Promise<KeptUpload[]> =>
  (await evidenceWaiting(place.spaceId)).map(({ id, dispatchId, thermometer, moment, source }) => ({ id, dispatchId, asked: uploadOf(place, source, thermometer, moment) }));

/** Spaces with photos or changes of a truck still on this phone. */
export const dispatchesOnDisk = async (): Promise<string[]> => [...new Set([...(await plantsWaiting()), ...(await evidenceSpaces())])];

/** The signal came back: what waits leaves by itself, also with «Despachos» closed. */
export async function sendWaitingDispatches(): Promise<void> {
  const credential = await loadCredential();
  if (!credential) return;
  await resumeDispatches((await dispatchesOnDisk()).map((spaceId) => ({ jwt: credential.jwt, spaceId })), openDesk, keptUploads);
}

const ASKS = {
  arrival: { title: 'Ingreso', video: { maxSeconds: DRIVE_VIDEO_SECONDS } },
  exit: { title: 'Salida', video: { maxSeconds: DRIVE_VIDEO_SECONDS } },
  other: { title: 'Otras fotos', video: { maxSeconds: DRIVE_VIDEO_SECONDS } },
  thermometer: { title: 'Temperatura de salida', hint: 'Encuadra el número' },
  laboratory: { title: 'Fotos de laboratorio', video: { maxSeconds: DRIVE_VIDEO_SECONDS } },
  production: { title: 'Foto del inicio de producción' },
} as const;

/** Obrix's camera, with the hour and the place burned by the server; still in its cache. Null: closed, or without its permission. */
export async function shoot(desk: DispatchDesk, what: keyof typeof ASKS, more: Pick<CameraAsk, 'burst' | 'measure' | 'onGallery'> = {}): Promise<EvidenceSource | null> {
  const shot = await openCamera({ ...ASKS[what], ...more });
  if (shot === 'denied') desk.say({ message: 'Obrix necesita permiso para usar la cámara.', failed: true });
  return shot && shot !== 'denied' ? { shot } : null;
}
/** The unit's photos and videos, one after another without leaving the camera (José 17/12); each goes up as it is taken. */
export async function shootEvidence(desk: DispatchDesk, place: DispatchPlace, moment: ShotMoment): Promise<void> {
  const onShot = (shot: CapturedShot) => desk.uploadForBurst(burstUploadOf(place, { shot }, moment));
  await shoot(desk, moment, { burst: { onShot }, onGallery: () => void pickEvidence(desk, place, moment) });
}

/** The thermometer's photo counts as evidence too, but only the one whose number is confirmed. */
const readingOf = (desk: DispatchDesk, place: DispatchPlace, shot: CapturedShot): ThermometerShot => {
  const source = { shot };
  // The upload deletes its copy once it lands: the camera and the reading stay with its own.
  return { preview: shot.uri, reading: readTemperature(place, source), keep: () => void copyOf(source).then((copy) => desk.upload(uploadOf(place, copy, true))) };
};
/** A thermometer photo from the gallery is read like a shot of the camera, over the same panel where the number is corrected (José 18/12). */
export async function measureFromGallery(desk: DispatchDesk, place: DispatchPlace, saved: number | null): Promise<void> {
  const [asset] = await pickDriveFiles(1);
  if (!asset) return;
  if (asset.type === 'video') return desk.say({ message: 'El termómetro va con una foto, no con un video.', failed: true });
  const { uri, type, mimeType, fileName, fileSize, duration, width, height } = asset;
  const source: EvidenceSource = { asset: { uri, type, mimeType, fileName, fileSize, duration, width, height } };
  const given: ThermometerShot = { preview: uri, reading: readTemperature(place, source), keep: () => void copyOf(source).then((copy) => desk.upload(uploadOf(place, copy, true))) };
  await openCamera({ ...ASKS.thermometer, measure: { saved, picture: uri, given, read: (shot) => readingOf(desk, place, shot), save: (draft, kept) => saveMeasured(desk, draft, kept) } });
}

/** Taken, read, corrected and saved in the camera itself (José 17/12); over `picture`, the one it already has. False: no permission for the camera. The gallery button reads a photo of the phone the same way. */
export async function measureTemperature(desk: DispatchDesk, place: DispatchPlace, saved: number | null, picture?: string): Promise<boolean> {
  const measure = { saved, ...(picture ? { picture } : {}), read: (shot: CapturedShot) => readingOf(desk, place, shot), save: (draft: TemperatureDraft, shot: ThermometerShot | null) => saveMeasured(desk, draft, shot) };
  return (await openCamera({ ...ASKS.thermometer, measure, onGallery: () => void measureFromGallery(desk, place, saved) })) !== 'denied';
}

const PHOTO_TIMEOUT_MS = 60_000;
/** A photo kept in Obrix (the one that starts the production): our server hands Portal its signed address. */
export async function keepPhoto(place: DispatchPlace, source: EvidenceSource, stamped = true): Promise<{ photoId: string } | { message: string }> {
  const uri = uriOf(source);
  const photo = await shrinkPhotoFile({ uri, mimeType: 'shot' in source ? source.shot.mime : 'image/jpeg', fileName: 'foto.jpg' });
  const form = new FormData();
  form.append('file', { uri: photo.uri, name: photo.fileName, type: photo.mimeType } as unknown as Blob);
  if (place.chatId) form.append('chat_id', place.chatId);
  if (stamped && 'shot' in source) Object.entries(stampFieldsOf(source.shot.stamp)).forEach(([name, value]) => form.append(name, value));
  const reply = await subirPorXhr({ url: `${BASE_URL}/api/workspaces/${place.spaceId}/dispatch/photo`, token: place.jwt, form, timeoutMs: PHOTO_TIMEOUT_MS });
  if (photo.temporary) await FileSystem.deleteAsync(photo.uri, { idempotent: true }).catch(() => undefined);
  if (reply.tipo === 'fallo') return { message: reply.motivo };
  const { fileId, message } = reply.payload;
  return typeof fileId === 'string' ? { photoId: fileId } : { message: typeof message === 'string' ? message : 'No se pudo subir la foto. Inténtalo de nuevo.' };
}

/**
 * What the thermometer says, as a proposal; null: it is written by hand. Never with the stamp, which would cover the number.
 * Each photo asks: agentes says `unavailable` also when one took too long (16/12).
 */
async function readTemperature(place: DispatchPlace, source: EvidenceSource): Promise<{ value: number | null; message: string }> {
  const kept = await keepPhoto(place, source, false).catch(() => null);
  if (!kept || !('photoId' in kept)) return temperatureReading(null);
  const said = await jsonCall<{ reason?: string }>(`${BASE_URL}/api/workspaces/${place.spaceId}/dispatch/thermometer`, place.jwt, { method: 'POST', body: JSON.stringify({ photo_id: kept.photoId, ...(place.chatId ? { chat_id: place.chatId } : {}) }) });
  return temperatureReading(said.ok ? said.data : null);
}

const GALLERY_MAX = 10;
export async function pickEvidence(desk: DispatchDesk, place: DispatchPlace, moment: ShotMoment): Promise<void> {
  for (const { uri, type, mimeType, fileName, fileSize, duration, width, height } of await pickDriveFiles(GALLERY_MAX)) {
    void desk.upload(uploadOf(place, await copyOf({ asset: { uri, type, mimeType, fileName, fileSize, duration, width, height } }), false, moment));
  }
}
