import { formatClock, formatDayLabel } from '../chatDisplay.js';
import type { PdfReadiness } from '../fileViewer.js';
import { formatBytes } from '../media.js';
import { CAD_PLAN_TEXT } from '../officeDocs.js';
import type { PlanLoadState } from './planBridge.js';
import { isEmptyPlan, planModelOf, type PlanModel } from './planModel.js';

/**
 * How the plan viewer waits for the server and says what came (José 29/12): the server answers 202 while it prepares
 * the plan, so the viewer asks again for up to about four minutes (each ask waits 8 s there, plus `Retry-After`), then
 * says honestly that it is still being prepared. PURE, for the web and the APK.
 */
export const PLAN_GENERATING_TRIES = 24;
/** The viewer shows this extra line when the wait is long: a big plan takes a while the first time only. */
export const PLAN_SLOW_AFTER_MS = 12_000;
export const PLAN_SLOW_TEXT = 'Un plano grande tarda hasta unos minutos la primera vez. Después abre al instante.';
const NETWORK_FAILED = 'No se pudo traer el plano. Revisa tu conexión y prueba de nuevo.';
const HTTP_TOO_MANY = 429;
const HTTP_SERVER_ERROR = 500;

export type PlanOutcome = { state: 'ready'; model: PlanModel } | Exclude<PlanLoadState, { state: 'loading' }>;

/** What the viewer shows once the asking is over: the model, its empty state, or the failure and whether to retry. */
export function planOutcomeOf(answer: { readiness: PdfReadiness; status: number; body: unknown }): PlanOutcome {
  const message = typeof (answer.body as { message?: unknown } | null)?.message === 'string' ? String((answer.body as { message: string }).message) : '';
  if (answer.readiness === 'generating') return { state: 'failed', message: CAD_PLAN_TEXT.stillPreparing, canRetry: true };
  if (answer.readiness !== 'ready') {
    if (message === CAD_PLAN_TEXT.empty) return { state: 'empty', message };
    if (answer.status === 0) return { state: 'failed', message: NETWORK_FAILED, canRetry: true };
    const canRetry = answer.status === HTTP_TOO_MANY || answer.status >= HTTP_SERVER_ERROR || answer.readiness === 'expired';
    return { state: 'failed', message: message || CAD_PLAN_TEXT.unopenable, canRetry };
  }
  const model = planModelOf(answer.body);
  if (!model) return { state: 'failed', message: CAD_PLAN_TEXT.unopenable, canRetry: false };
  return isEmptyPlan(model) ? { state: 'empty', message: CAD_PLAN_TEXT.empty } : { state: 'ready', model };
}

/** «Plano CAD · 2.4 MB · hoy 12:40». */
export function planHeaderMeta(sizeBytes: number | undefined, at: string | undefined, now = new Date()): string {
  const when = at ? `${formatDayLabel(at, now).toLowerCase()} ${formatClock(at)}`.trim() : '';
  return ['Plano CAD', sizeBytes !== undefined ? formatBytes(sizeBytes) : '', when].filter(Boolean).join(' · ');
}
