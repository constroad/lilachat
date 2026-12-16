import { DispatchDesk, dispatchToolsPath, driveFileRefusal, limaDay, ownRefusalOf, type DispatchPlace, type DispatchPort, type DriveUpload, type KeptUpload, type UploadAsked } from '@lilachat/shared';
import { api } from '../../api';
import { stampOfFile, withStamp } from '../../chat/camera/shotStamp';
import { prepared, sendFor } from '../clients/useDriveUpload';
import { shelfHere } from './uploadShelf';

/** Our server's answer, also a refusal of its own (`status` 403 or 404 bring their code); null when nothing came back. */
const portOf = ({ jwt, spaceId, chatId }: DispatchPlace): DispatchPort => ({
  async send(tool, args, requestId) {
    const reply = await api<unknown>(dispatchToolsPath(spaceId), { jwt, body: { tool, args, request_id: requestId, ...(chatId ? { chat_id: chatId } : {}) } });
    return reply.ok ? reply.data : ownRefusalOf(reply.status, reply.message);
  },
  newId: () => crypto.randomUUID(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

export const openDesk = (place: DispatchPlace): DispatchDesk => new DispatchDesk(portOf(place), limaDay(Date.now()));

const HTTP_OK_FROM = 200;
const HTTP_OK_TO = 300;
const accepted = (status?: number) => status !== undefined && status >= HTTP_OK_FROM && status < HTTP_OK_TO;

/** A file of the phone on its way to Portal, small and with its stamp when the camera put one. */
export function uploadOf(place: DispatchPlace, file: File, thermometer: boolean): UploadAsked {
  const shelf = shelfHere();
  return {
    kind: file.type.startsWith('video/') ? 'video' : 'photo',
    thermometer,
    preview: URL.createObjectURL(file),
    keep: (id, dispatchId) => shelf.keep({ id, spaceId: place.spaceId, dispatchId, thermometer, keptAt: Date.now(), source: { file, stamp: stampOfFile(file) } }),
    forget: (id) => shelf.drop(id),
    async send(upload: DriveUpload, clientUploadId: string) {
      const { source, facts } = await prepared(file);
      const refusal = driveFileRefusal(upload, facts);
      if (refusal) return { ok: false, message: refusal };
      const sent = await sendFor({ jwt: place.jwt, chatId: place.chatId ?? '', spaceId: place.spaceId })(upload, source, clientUploadId);
      return accepted(sent.status) ? { ok: true } : { ok: false, ...(sent.message ? { message: sent.message } : {}) };
    },
  };
}

/** What an earlier visit to this screen left without sending, each shot with its stamp again. */
export const keptUploads = async (place: DispatchPlace): Promise<KeptUpload[]> =>
  (await shelfHere().waiting(place.spaceId)).map(({ id, dispatchId, thermometer, source }) => ({
    id, dispatchId, asked: uploadOf(place, source.stamp ? withStamp(source.file, source.stamp) : source.file, thermometer),
  }));
