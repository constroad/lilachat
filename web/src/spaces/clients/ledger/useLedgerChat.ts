import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ledgerDeskOf, ledgerHooks } from '@lilachat/shared';
import { spaceCommands } from '../../../chat/commands/commandsApi';
import { useAppAnswers } from '../../../chat/commands/useAppAnswers';

export const { useLedgerRows, useSeconds } = ledgerHooks({ useEffect, useState }, spaceCommands);

export type LedgerChatProps = { jwt: string; spaceId: string; serviceId: string; /** After a registration: the figures are asked again. */ onSaved: () => void };

/**
 * Obrix in a service's «Cuenta» on the web (José 18/12): the desk of `@lilachat/shared` with Portal's own forms behind it.
 * The forms run from the space, so their answers are private («Solo tú lo ves»), as the payment's button always was.
 */
export function useLedgerChat({ jwt, spaceId, serviceId, onSaved }: LedgerChatProps) {
  const rows = useLedgerRows(jwt, spaceId);
  const scope = useMemo(() => ({ workspaceId: spaceId }), [spaceId]);
  const answers = useAppAnswers({ jwt, scope });
  // The desk holds one set of ports for its whole life; these always point at the latest.
  const live = useRef({ rows, answers, onSaved });
  live.current = { rows, answers, onSaved };
  const desk = useMemo(() => ledgerDeskOf<File>(live, serviceId), [serviceId]);

  // Leaving the screen, or changing service: what was left open goes.
  useEffect(() => () => desk.close(), [desk]);
  const view = useSyncExternalStore(desk.subscribe, desk.now);
  // Portal's own cards (the payment registered, who did it); the open forms are not drawn here.
  const cards = answers.answers.filter((answer) => answer.state !== 'form' && answer.state !== 'pending');
  return { desk, view, rows, answers, cards };
}
