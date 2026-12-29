import { useEffect, useState } from 'react';
import { CAD_PLAN_TEXT, PLAN_GENERATING_TRIES, planOutcomeOf, untilPdfReady, type PlanLoadState } from '@lilachat/shared';
import type { ChatPlan } from './planSource';

/**
 * The plan model of the open plan (José 29/12), as the JSON text the WebView page reads: asked again while the server
 * answers 202, for up to a few minutes. The APK never parses a model that came whole (it can be megabytes): the page
 * does. A failure keeps the server's own words.
 */
export type PlanModelState = PlanLoadState | { state: 'ready'; json: string };

const NETWORK_FAILED = 0;
const HTTP_OK = 200;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const LOADING: PlanModelState = { state: 'loading', message: CAD_PLAN_TEXT.preparing };

async function fetchModel(plan: ChatPlan): Promise<PlanModelState> {
  let last: Response | null = null;
  const readiness = await untilPdfReady(async () => {
    last = await fetch(plan.url, { headers: plan.headers }).catch(() => null);
    return { status: last?.status ?? NETWORK_FAILED, retryAfter: last?.headers.get('Retry-After') };
  }, pause, PLAN_GENERATING_TRIES);
  const response = last as Response | null;
  if (response?.status === HTTP_OK) return { state: 'ready', json: await response.text() };
  const body: unknown = response ? await response.json().catch(() => null) : null;
  const outcome = planOutcomeOf({ readiness: readiness === 'ready' ? 'failed' : readiness, status: response?.status ?? NETWORK_FAILED, body });
  return outcome.state === 'ready' ? { state: 'failed', message: CAD_PLAN_TEXT.unopenable, canRetry: false } : outcome;
}

/** `attempt` changes to ask again after a failure. */
export function usePlanModel(plan: ChatPlan | null, attempt: number): PlanModelState {
  const [state, setState] = useState<PlanModelState>(LOADING);
  useEffect(() => {
    if (!plan) return;
    let alive = true;
    setState(LOADING);
    void fetchModel(plan).then((next) => alive && setState(next), () => alive && setState({ state: 'failed', message: CAD_PLAN_TEXT.unopenable, canRetry: true }));
    return () => {
      alive = false;
    };
  }, [plan, attempt]);
  return state;
}
