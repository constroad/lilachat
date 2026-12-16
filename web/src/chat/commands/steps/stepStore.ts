import { useEffect, useState, useSyncExternalStore } from 'react';
import { keptSession, recentPicks, rememberPicks, type EphemeralAnswer, type RecentPicks, type StepSession, type StepSessionState } from '@lilachat/shared';

/** The open form's session, at the day with what the app sends back: the form again, or what it refuses. */
export function useStepSession(answer: EphemeralAnswer): { session: StepSession; state: StepSessionState } {
  const [session] = useState(() => keptSession(answer));
  const form = answer.response!.form!;
  useEffect(() => {
    session.setForm(form);
  }, [session, form]);
  useEffect(() => {
    if (answer.errors) session.refuse(answer.errors);
  }, [session, answer.errors]);
  return { session, state: useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot) };
}

const PICKS_KEY = 'lilachat:form-recents';
/** The private mode of a browser refuses the storage: then nothing is remembered, and nothing breaks. */
function storedPicks(): RecentPicks {
  try {
    const picks: unknown = JSON.parse(localStorage.getItem(PICKS_KEY) ?? '{}');
    return picks && typeof picks === 'object' ? (picks as RecentPicks) : {};
  } catch {
    return {};
  }
}
function storePicks(picks: RecentPicks): void {
  try {
    localStorage.setItem(PICKS_KEY, JSON.stringify(picks));
  } catch {
    console.warn('[forms] no se pudo recordar lo último que se usó');
  }
}

/** What this browser used last in a form of this app: «El último que usaste». */
export function useRecentPicks(answer: EphemeralAnswer): { of: (field: string) => string[]; remember: (session: StepSession) => void } {
  const [memory] = useState(storedPicks);
  const key = `${answer.appName}:${answer.response!.form!.id}`;
  return {
    of: (field) => recentPicks(memory, key, field),
    remember: (session) => storePicks(rememberPicks(storedPicks(), key, session.state.values, session.steps.filter((step) => step.recent).map((step) => step.key))),
  };
}
