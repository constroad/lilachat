import { DispatchDesk, dispatchToolsPath, driveFileRefusal, limaDay, nameInMoment, ownRefusalOf, resumeDispatches, stampFieldsOf, temperatureReading, type DispatchPlace, type DispatchPort, type DriveUpload, type KeptUpload, type ShotMoment, type UploadAsked, waitedSince } from '@lilachat/shared';
import { api } from '../../api';
import { fetchUpload } from '../../signalReturn';
import { stampOfFile, withStamp } from '../../chat/camera/shotStamp';
import { prepared, sendFor } from '../clients/useDriveUpload';
import { offlinePlant, plantsWaiting } from './plantMemory';
import { shelfHere } from './uploadShelf';

/** A little over what our server waits for Portal; past it, it is a wifi that does not answer. */
const ANSWER_MS = 20_000;
function limit(): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ANSWER_MS);
  return controller.signal;
}

/** Our server's answer, also a refusal of its own (`status` 403 or 404 bring their code); null when nothing came back. */
const portOf = ({ jwt, spaceId, chatId }: DispatchPlace): DispatchPort => ({
  async send(tool, args, requestId, doneAt) {
    const reply = await api<unknown>(dispatchToolsPath(spaceId), { jwt, signal: limit(), body: { tool, args, request_id: requestId, ...waitedSince(doneAt), ...(chatId ? { chat_id: chatId } : {}) } });
    return reply.ok ? reply.data : ownRefusalOf(reply.status, reply.message);
  },
  newId: () => crypto.randomUUID(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

export const openDesk = (place: DispatchPlace): DispatchDesk => new DispatchDesk(offlinePlant(place.spaceId, portOf(place)), limaDay(Date.now()));

const HTTP_OK_FROM = 200;
const HTTP_OK_TO = 300;
const accepted = (status?: number) => status !== undefined && status >= HTTP_OK_FROM && status < HTTP_OK_TO;

/** Opened without signal there is no token yet: the open screen goes on with the one that came. */
export const renewDesk = (place: DispatchPlace): void => void offlinePlant(place.spaceId, portOf(place));

/** A file of the phone on its way to Portal, small and with its stamp when the camera put one. */
export function uploadOf(place: DispatchPlace, file: File, thermometer: boolean, moment?: ShotMoment): UploadAsked {
  const shelf = shelfHere();
  return {
    kind: file.type.startsWith('video/') ? 'video' : 'photo',
    thermometer,
    ...(moment ? { moment } : {}),
    preview: URL.createObjectURL(file),
    keep: (id, dispatchId) => shelf.keep({ id, spaceId: place.spaceId, dispatchId, thermometer, ...(moment ? { moment } : {}), keptAt: Date.now(), source: { file, stamp: stampOfFile(file) } }),
    forget: (id) => shelf.drop(id),
    async send(upload: DriveUpload, clientUploadId: string) {
      const { source, facts } = await prepared(file);
      const refusal = driveFileRefusal(upload, facts);
      if (refusal) return { ok: false, message: refusal };
      const sent = await sendFor({ jwt: place.jwt, chatId: place.chatId ?? '', spaceId: place.spaceId })(upload, { ...source, name: nameInMoment(source.name, moment) }, clientUploadId);
      return accepted(sent.status) ? { ok: true, ...(sent.mediaId ? { fileId: sent.mediaId } : {}) } : { ok: false, ...(sent.message ? { message: sent.message } : {}), ...(sent.status === undefined ? { unanswered: true as const } : {}) };
    },
  };
}

/** What an earlier visit to this screen left without sending, each shot with its stamp again. */
export const keptUploads = async (place: DispatchPlace): Promise<KeptUpload[]> =>
  (await shelfHere().waiting(place.spaceId)).map(({ id, dispatchId, thermometer, moment, source }) => ({
    id, dispatchId, asked: uploadOf(place, source.stamp ? withStamp(source.file, source.stamp) : source.file, thermometer, moment),
  }));

/** The network came back, or the page did: what waits leaves by itself, also with «Despachos» closed. */
export async function sendWaitingDispatches(jwt: string): Promise<void> {
  if (!jwt || !navigator.onLine) return;
  const spaces = new Set([...(await plantsWaiting()), ...(await shelfHere().spaces())]);
  await resumeDispatches([...spaces].map((spaceId) => ({ jwt, spaceId })), openDesk, keptUploads);
}

/** The photo that starts the production, kept in Obrix: our server hands Portal its signed address. */
export async function keepPhoto(place: DispatchPlace, file: File): Promise<{ photoId: string } | { message: string }> {
  const { source } = await prepared(file);
  const body = new FormData();
  body.append('file', source.blob, source.name);
  if (place.chatId) body.append('chat_id', place.chatId);
  Object.entries(stampFieldsOf(source.stamp)).forEach(([name, value]) => body.append(name, value));
  try {
    const response = await fetchUpload(`/api/workspaces/${place.spaceId}/dispatch/photo`, { method: 'POST', headers: { Authorization: `Bearer ${place.jwt}` }, body });
    const said = (await response.json().catch(() => ({}))) as { fileId?: string; message?: string };
    return response.ok && said.fileId ? { photoId: said.fileId } : { message: said.message ?? 'No se pudo subir la foto. Inténtalo de nuevo.' };
  } catch {
    return { message: 'Sin conexión. Inténtalo de nuevo.' };
  }
}

/**
 * What the thermometer says, as a proposal; null: it is written by hand. Never with the stamp, which would cover the number.
 * Each photo asks: agentes says `unavailable` also when one took too long (16/12).
 */
export async function readTemperature(place: DispatchPlace, file: File): Promise<{ value: number | null; message: string }> {
  const kept = await keepPhoto(place, new File([file], file.name, { type: file.type }));
  if (!('photoId' in kept)) return temperatureReading(null);
  const said = await api<{ reason?: string }>(`/workspaces/${place.spaceId}/dispatch/thermometer`, { jwt: place.jwt, body: { photo_id: kept.photoId, ...(place.chatId ? { chat_id: place.chatId } : {}) } });
  return temperatureReading(said.ok ? said.data : null);
}
