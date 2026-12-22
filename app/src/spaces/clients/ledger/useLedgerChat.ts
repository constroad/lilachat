import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ledgerDeskOf, ledgerHooks, type LedgerRows } from '@lilachat/shared';
import { spaceCommands } from '../../../chat/commands/commandsApi';
import { actionsWithCopy } from '../../../chat/commands/offline/formDeskStore';
import { useAppAnswers } from '../../../chat/commands/useAppAnswers';

/** A voucher's photo as the phone holds it: on disk, with its type. */
export type LedgerPhoto = { uri: string; mime: string; /** A PDF's name, for the bubble. */ name?: string };

/** What the space offers, kept for a «Cuenta» opened without signal; its forms are kept ahead too, as the ⚡ keeps them (José 22/12). */
async function keptSpaceCommands(jwt: string, spaceId: string, place: 'space') {
  const groups = await actionsWithCopy({ workspaceId: spaceId }, await spaceCommands(jwt, spaceId, place));
  return groups ? { ok: true as const, data: { groups } } : { ok: false as const };
}

export const { useLedgerRows, useSeconds } = ledgerHooks({ useEffect, useState }, keptSpaceCommands);

export type LedgerChatProps = { jwt: string; spaceId: string; serviceId: string; /** What this person may run from the space: the page asks once, to know whether it draws the button. */ rows: LedgerRows | null; /** After a registration: the figures are asked again. */ onSaved: () => void };

/**
 * Obrix in a service's «Cuenta» in the app (José 18/12), the twin of the web's `useLedgerChat`: the desk of `@lilachat/shared`
 * with Portal's own forms behind it. The forms run from the space, so their answers are private («Solo tú lo ves»), as the
 * payment's button always was; a form that also works without signal still does (`formDesk`).
 */
export function useLedgerChat({ jwt, spaceId, serviceId, rows, onSaved }: LedgerChatProps) {
  const scope = useMemo(() => ({ workspaceId: spaceId }), [spaceId]);
  const answers = useAppAnswers({ jwt, scope });
  // The desk holds one set of ports for its whole life; these always point at the latest.
  const live = useRef({ rows, answers, onSaved });
  live.current = { rows, answers, onSaved };
  const desk = useMemo(() => ledgerDeskOf<LedgerPhoto>(live, serviceId), [serviceId]);

  // Leaving the screen, or changing service: what was left open goes.
  useEffect(() => () => desk.close(), [desk]);
  const view = useSyncExternalStore(desk.subscribe, desk.now);
  // Portal's own confirmation card is not drawn: the thread has Obrix's card of what was written (`LedgerCard`), and a refusal is said by Obrix.
  return { desk, view, rows, answers };
}
