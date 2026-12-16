import { useSyncExternalStore } from 'react';
import * as Notifications from 'expo-notifications';
import { reportarError } from '../ui/reportarError';
import { answeredNotices } from './answeredNotices';

/**
 * A tap on «Ana quiere unirse» (José 16/12): the space whose requests open.
 * It waits here until the spaces are loaded: at a cold start the tap comes first.
 */
let asked: string | null = null;
const listeners = new Set<() => void>();

export function askForRequests(workspaceId: string | null): void {
  asked = workspaceId;
  listeners.forEach((listener) => listener());
}

export const useAskedRequests = (): string | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => asked
  );

/** Answered here or on another device: its notice goes when the app knows. Never throws. */
export async function clearRequestsNotices(answeredSpaces: readonly string[]): Promise<void> {
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(answeredNotices(shown, answeredSpaces).map((identifier) => Notifications.dismissNotificationAsync(identifier)));
  } catch (error) {
    reportarError('clearRequestsNotices', error);
  }
}
