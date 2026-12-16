import { useCallback, useEffect, useState } from 'react';
import { changeOutcomeOf, type ChangeAnswer, type ChangeOutcome, type ProspectListing, type ProspectView, type SellerPatch } from '@lilachat/shared';
import { approveFollowUp, changeProspect, confirmProspectField, fetchProspectOfChat, handBackToDali, listProspectAs } from './prospectsApi';
import { echoProspect, useProspectEcho } from './prospectEcho';
import { useProspectsPulse } from './useProspects';

export type { ChangeOutcome, SellerPatch } from '@lilachat/shared';

/** A change that took shows at once everywhere it is on screen. */
function outcomeOf(answer: ChangeAnswer): ChangeOutcome {
  const outcome = changeOutcomeOf(answer);
  if (outcome.ok) echoProspect(outcome.prospect);
  return outcome;
}

/** Every change goes with the version the seller saw: if someone was first, the server says so and nothing changes. */
export const sendChange = async (jwt: string, spaceId: string, prospect: ProspectView, patch: SellerPatch): Promise<ChangeOutcome> =>
  outcomeOf(await changeProspect(jwt, spaceId, prospect.id, { version: prospect.version, ...patch }));

export const sendFieldConfirmation = async (jwt: string, spaceId: string, prospect: ProspectView, key: string, value?: string): Promise<ChangeOutcome> =>
  outcomeOf(await confirmProspectField(jwt, spaceId, prospect.id, { version: prospect.version, key, ...(value === undefined ? {} : { value }) }));

export const sendFollowUp = async (jwt: string, spaceId: string, prospect: ProspectView, text: string): Promise<ChangeOutcome> =>
  outcomeOf(await approveFollowUp(jwt, spaceId, prospect.id, prospect.version, text));

export const sendHandBack = async (jwt: string, spaceId: string, prospect: ProspectView): Promise<ChangeOutcome> =>
  outcomeOf(await handBackToDali(jwt, spaceId, prospect.id, prospect.version));

/** Without the echo: `dismissProspect` decides what shows, so an undo tapped meanwhile is not painted over. */
export const sendListing = async (jwt: string, spaceId: string, prospect: ProspectView, listing: ProspectListing): Promise<ChangeOutcome> =>
  changeOutcomeOf(await listProspectAs(jwt, spaceId, prospect.id, prospect.version, listing));

/**
 * The prospect of an open channel, read by its chat (the strip and the ficha); `null` for a chat that is not a
 * prospect's, or while it loads. Read again when a prospect of the space changes.
 */
export function useProspectOfChat(jwt: string, spaceId: string, chatId: string | null) {
  const [prospect, setProspect] = useState<ProspectView | null>(null);
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((value) => value + 1), []);
  useEffect(() => {
    setProspect(null);
  }, [chatId]);
  useEffect(() => {
    if (!chatId) return;
    const controller = new AbortController();
    void fetchProspectOfChat(jwt, spaceId, chatId, controller.signal).then((answer) => {
      if (!controller.signal.aborted && answer.ok) setProspect(answer.data.prospect);
    });
    return () => controller.abort();
  }, [jwt, spaceId, chatId, round]);
  useProspectsPulse(spaceId, reload);
  useProspectEcho(useCallback((changed: ProspectView) => setProspect((current) => (current?.id === changed.id ? changed : current)), []));
  return { prospect, setProspect, reload };
}
