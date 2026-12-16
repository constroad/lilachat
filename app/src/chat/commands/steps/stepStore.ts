import { useEffect, useState, useSyncExternalStore } from 'react';
import { keptSession, recentPicks, rememberPicks, type EphemeralAnswer, type RecentPicks, type StepSession, type StepSessionState } from '@lilachat/shared';
import { createPrefStore } from '../../../ui/prefStore';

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
  return { session, state: useSyncExternalStore(session.subscribe, session.snapshot) };
}

const parsePicks = (stored: string | null): RecentPicks => {
  try {
    const picks: unknown = JSON.parse(stored ?? '{}');
    return picks && typeof picks === 'object' ? (picks as RecentPicks) : {};
  } catch {
    return {};
  }
};
const store = createPrefStore<RecentPicks>('lilachat:form-recents', parsePicks, {}, JSON.stringify);

/** What this phone used last in a form of this app: «El último que usaste». */
export function useRecentPicks(answer: EphemeralAnswer): { of: (field: string) => string[]; remember: (session: StepSession) => void } {
  const memory = store.use();
  const key = `${answer.appName}:${answer.response!.form!.id}`;
  return {
    of: (field) => recentPicks(memory, key, field),
    remember: (session) => store.set(rememberPicks(store.get(), key, session.state.values, session.steps.filter((step) => step.recent).map((step) => step.key))),
  };
}
