import { useEffect, useState } from 'react';
import { heldForm, holdForm, type EphemeralAnswer } from '@lilachat/shared';

/** The answers of one place and its open form. A form by steps outlives its screen: turning the phone mounts it again (José 16/12). */
export function useHeldAnswers(key: string, hold?: 'chat' | 'space') {
  const place = hold && key ? `${hold}:${key}` : '';
  const kept = () => heldForm(place);
  const listOf = (open: EphemeralAnswer | undefined) => (open ? [open] : []);
  const [answers, setAnswers] = useState<EphemeralAnswer[]>(() => listOf(kept()));
  const [openFormId, setOpenFormId] = useState<string | null>(() => kept()?.commandId ?? null);
  useEffect(() => {
    setAnswers(listOf(kept()));
    setOpenFormId(kept()?.commandId ?? null);
  }, [key]);
  const openForm = answers.find((entry) => entry.commandId === openFormId && entry.state === 'form') ?? null;
  useEffect(() => {
    holdForm(place, openForm);
  }, [place, openForm]);
  return { answers, setAnswers, openForm, setOpenFormId };
}
