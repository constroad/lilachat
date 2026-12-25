import type { BotMarks, DriveCopy, LinkCard, ReportCopy } from '@lilachat/shared';
import type { ServerMessage } from './socketClient';

/** What `msg.edited` brings: the new text and, from a bot, its card, album, place or the visit it points to. */
export type MessageEdit = { body: string; editedAt?: string; card?: ServerMessage['card']; files?: ServerMessage['files']; location?: ServerMessage['location']; clientRef?: ServerMessage['clientRef'] };
/** What `msg.link` brings (José 18/11): a notes chat's link card, read, sorted or moved. The text does not change. */
export type LinkChange = { link: LinkCard };

/** What `msg.driveCopy` brings (José 22/12): where its photo went in a service's Drive, and how it is going. */
export type DriveCopyChange = { driveCopy: DriveCopy | null };
/** What `msg.reportCopy` brings (José 23/12): the draft reports its photo is in, the whole list. */
export type ReportCopiesChange = { reportCopies: ReportCopy[] };

/** What `msg.botMarks` brings (José 25/12): the bots' status marks on it, the whole map; null takes them away. */
export type BotMarksChange = { botMarks: BotMarks | null };
export type MessageChange = MessageEdit | LinkChange | DriveCopyChange | ReportCopiesChange | BotMarksChange;

/** The message after an edit: what the edit brings replaces, what it does not bring stays. */
export function editedMessageOf<M extends Partial<ServerMessage>>(message: M, change: MessageChange): M {
  if ('botMarks' in change) return { ...message, botMarks: change.botMarks ?? undefined };
  if ('reportCopies' in change) return { ...message, reportCopies: change.reportCopies.length ? change.reportCopies : undefined };
  if ('driveCopy' in change) return { ...message, driveCopy: change.driveCopy ?? undefined };
  if (!('body' in change)) return { ...message, link: change.link };
  const { body, editedAt, card, files, location, clientRef } = change;
  return { ...message, body, ...(editedAt ? { editedAt } : {}), ...(card ? { card } : {}), ...(files ? { files } : {}), ...(location ? { location } : {}), ...(clientRef ? { clientRef } : {}) };
}
