import { useEffect, useState } from 'react';
import { changePlace, holdForm, openFormOf, startOfPlace } from '@lilachat/shared';

/** The answers of one place and its open form. A form by steps outlives its screen: turning the phone mounts it again (José 16/12). */
export function useHeldAnswers(key: string, hold?: 'chat' | 'space') {
  const place = hold && key ? `${hold}:${key}` : '';
  const [answers, setAnswers] = useState(() => startOfPlace(place).answers);
  const [openFormId, setOpenFormId] = useState(() => startOfPlace(place).openFormId);
  useEffect(() => { changePlace(place, setAnswers, setOpenFormId); }, [key]);
  const openForm = openFormOf(answers, openFormId);
  useEffect(() => { holdForm(place, openForm); }, [place, openForm]);
  return { answers, setAnswers, openForm, setOpenFormId };
}
