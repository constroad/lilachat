import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { clearAnswerTimers, syncAnswerTimers, type AnswerTimers, type EphemeralAnswer } from '@lilachat/shared';

/** An app that never answers is given up (`appAnswerSteps`); the clocks die with the screen. */
export function useAnswerTimeouts(answers: readonly EphemeralAnswer[], setAnswers: Dispatch<SetStateAction<EphemeralAnswer[]>>): void {
  const timers = useRef<AnswerTimers>(new Map());
  useEffect(() => {
    syncAnswerTimers(timers.current, answers, setAnswers);
  }, [answers, setAnswers]);
  useEffect(() => () => clearAnswerTimers(timers.current), []);
}
