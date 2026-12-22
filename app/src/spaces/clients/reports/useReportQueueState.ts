import { useSyncExternalStore } from 'react';
import type { QueueState } from '@lilachat/shared';
import { reportQueue } from './reportQueueStore';

/** The report queue as the screen sees it: its saves, and a revision that moves when something reached Portal. */
export const useReportQueueState = (): QueueState => useSyncExternalStore(reportQueue.subscribe, reportQueue.snapshot);
