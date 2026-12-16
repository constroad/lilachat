import type { Types } from 'mongoose';
import { validateListingChange, type ProspectListing } from '@lilachat/shared';
import { ChatModel } from '../chatModels.js';
import { ReminderModel } from '../eventModels.js';
import { ProspectChannelModel, type ProspectChannel } from './botProspects.js';
import { deskOf, invalidRequest, stale, staleNow, tellAgentes, viewOf, writeIfCurrent } from './prospectDesk.js';

/**
 * «No es cliente» and its «Deshacer» (José 16/12, via agentes): a seller takes a person who is not a lead out of the
 * inbox (`listing: 'chat'`) or brings them back. Lilachat keeps it in this same request, so the row never waits for
 * agentes, and tells them with `prospect.listing.requested`; their next PUT confirms it (`listingPending`).
 */
export async function setListing(workspaceId: string, prospectId: string, userId: Types.ObjectId, raw: unknown) {
  const valid = validateListingChange(raw);
  if (!valid.ok) return invalidRequest(valid.message);
  const { version, listing } = valid.change;
  const desk = await deskOf(workspaceId, prospectId, userId);
  if ('error' in desk) return desk;
  const { doc, member } = desk;
  if ((doc.version ?? 0) !== version) return stale(doc, member);
  const updated = await writeIfCurrent(doc, await updateFor(doc, listing));
  if (!updated) return staleNow(doc, member);
  await Promise.all([quietChat(updated), quietReminder(doc, listing)]);
  await tellAgentes(updated, 'prospect.listing.requested', { listing }, member);
  return { prospect: viewOf(updated, member.admin) };
}

async function updateFor(doc: ProspectChannel, listing: ProspectListing) {
  if (listing === 'prospect') return { $set: { listing, listingPending: true }, $unset: { quietSeq: 1 as const } };
  const chat = await ChatModel.findById(doc.chatId).select('lastSeq').lean();
  return { $set: { listing, listingPending: true, quietSeq: chat?.lastSeq ?? 0 } };
}

/** The chat carries the same mark: the chat list and the spaces' badges count from it without reading the prospects. */
async function quietChat(doc: ProspectChannel): Promise<void> {
  const update = doc.quietSeq === undefined ? { $unset: { quietSeq: 1, quietAsleep: 1 } } : { $set: { quietSeq: doc.quietSeq, quietAsleep: true } };
  await ChatModel.updateOne({ _id: doc.chatId }, update);
}

/** The next action's reminder does not ring for someone who is not a client; the undo wakes up the one this put to sleep. */
async function quietReminder(before: ProspectChannel, listing: ProspectListing): Promise<void> {
  const id = before.nextAction?.reminderId;
  if (!id) return;
  if (listing === 'prospect') {
    if (before.reminderPaused) await ReminderModel.updateOne({ _id: id }, { $set: { active: true } });
    await ProspectChannelModel.updateOne({ _id: before._id }, { $unset: { reminderPaused: 1 } });
    return;
  }
  const paused = await ReminderModel.updateOne({ _id: id, active: true }, { $set: { active: false } });
  if (paused.modifiedCount) await ProspectChannelModel.updateOne({ _id: before._id }, { $set: { reminderPaused: true } });
}
