import { Types } from 'mongoose';
import { timemarkOf } from '@lilachat/shared';
import { ChatModel } from './chatModels.js';
import { placeOfShot } from './bots/stampAsked.js';
import { stampTimemark, type ShotMarks } from './bots/photoStamp.js';
import { spaceStampLogo } from './bots/spaceStampLogo.js';
import type { PhotoStampAsked } from './bots/botForms.js';
import { stampVideo } from './videoStamp.js';

export type ChatFile = { bytes: Buffer; mimeType: string; fileName: string };
const MP4 = 'video/mp4';

const baseName = (fileName: string) => fileName.replace(/\.\w+$/, '');

const spaceOf = async (chatId: string, spaceId: string | undefined): Promise<Types.ObjectId | undefined> =>
  spaceId ? new Types.ObjectId(spaceId) : ((await ChatModel.findById(chatId).select('workspaceId').lean())?.workspaceId as Types.ObjectId | undefined);

/**
 * A photo or a video from the chat's camera with the Timemark-like stamp (José 12/11, designs
 * cam-01 and cam-05): the hour it was taken, the date, the address and the space's logo when its
 * chip was on. It is burned once, in the pass that compresses it; the phone sent it whole.
 * Null when it cannot be burned: the caller sends the file as it came.
 */
export async function stampedChatMedia(file: ChatFile, kind: 'image' | 'video', asked: PhotoStampAsked, chatId: string, marks: ShotMarks & { /** Taken from a space's own screen, with no chat. */ spaceId?: string } = {}): Promise<ChatFile | null> {
  const place = await placeOfShot(asked);
  const logo = await spaceStampLogo(asked.timemark?.logo ? await spaceOf(chatId, marks.spaceId) : undefined);
  const stamp = timemarkOf({ at: asked.takenAt ?? new Date(), point: asked.location ?? null, place });
  try {
    if (kind === 'video') {
      const video = await stampVideo(file.bytes, stamp, logo);
      return video ? { bytes: video, mimeType: MP4, fileName: `${baseName(file.fileName)}.mp4` } : null;
    }
    const photo = await stampTimemark(file.bytes, stamp, logo, marks);
    return { bytes: photo.bytes, mimeType: photo.mimeType, fileName: `${baseName(file.fileName)}.jpg` };
  } catch (error) {
    console.warn('[media] sin sello:', error instanceof Error ? error.message.slice(0, 200) : error);
    return null;
  }
}
