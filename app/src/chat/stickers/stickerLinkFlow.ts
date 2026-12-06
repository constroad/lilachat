import { stickerLinkRefusalText, type StickerLinkJobView, type StickerLinkSource } from '@lilachat/shared';

/**
 * The flow of a sticker from a link (José 06/12: «es solo copiar link y
 * pegarlo»): «Hacer sticker» → «Preparando» (sl-04, an error is ONE line
 * there) → «Recortar» (sl-07) → the sticker editor that already exists. PURE:
 * the store only feeds it what the server says.
 */
export type LinkFlowAsk = { jwt: string; chatId: string; source: StickerLinkSource };

export type LinkFlowState =
  | { kind: 'idle' }
  | { kind: 'preparing'; ask: LinkFlowAsk; job: StickerLinkJobView | null; hidden: boolean }
  | { kind: 'failed'; ask: LinkFlowAsk; job: StickerLinkJobView | null; message: string }
  | { kind: 'trimming'; ask: LinkFlowAsk; job: StickerLinkJobView };

export type LinkFlowEvent =
  | { type: 'open'; ask: LinkFlowAsk }
  | { type: 'job'; job: StickerLinkJobView }
  | { type: 'refused'; message: string }
  | { type: 'hide' }
  | { type: 'close' };

export const IDLE: LinkFlowState = { kind: 'idle' };

/** A job's news: ready opens the trim, failed shows its line, anything else is progress. Old jobs are ignored. */
function onJob(state: LinkFlowState, job: StickerLinkJobView): LinkFlowState {
  if (state.kind !== 'preparing') return state;
  if (state.job && state.job.id !== job.id) return state;
  if (job.stage === 'ready' && job.preview) return { kind: 'trimming', ask: state.ask, job };
  if (job.stage === 'failed') return { kind: 'failed', ask: state.ask, job, message: job.error?.message ?? stickerLinkRefusalText('failed') };
  return { ...state, job };
}

export function linkFlowReducer(state: LinkFlowState, event: LinkFlowEvent): LinkFlowState {
  switch (event.type) {
    case 'open':
      return { kind: 'preparing', ask: event.ask, job: null, hidden: false };
    case 'job':
      return onJob(state, event.job);
    case 'refused':
      return state.kind === 'preparing' ? { kind: 'failed', ask: state.ask, job: state.job, message: event.message } : state;
    case 'hide':
      // «Puedes seguir en el chat»: the job goes on; the trim opens by itself when it is ready.
      return state.kind === 'preparing' ? { ...state, hidden: true } : state.kind === 'failed' ? IDLE : state;
    case 'close':
      return IDLE;
  }
}

export type PreparingStep = { key: 'leer' | 'traer' | 'miniaturas'; label: string; status: 'done' | 'active' | 'pending'; percent: number | null };

const ORDER = ['probing', 'fetching', 'thumbs', 'ready'] as const;

/** The three rows of sl-04: done, the one running (with its %), and the ones still pending. */
export function preparingSteps(job: StickerLinkJobView | null): PreparingStep[] {
  const at = job ? ORDER.indexOf(job.stage === 'failed' ? 'probing' : job.stage) : 0;
  const status = (index: number): PreparingStep['status'] => (index < at ? 'done' : index === at ? 'active' : 'pending');
  return [
    { key: 'leer', label: 'Leer el enlace', status: status(0), percent: null },
    { key: 'traer', label: 'Traer una vista previa liviana', status: status(1), percent: at === 1 ? (job?.percent ?? 0) : null },
    { key: 'miniaturas', label: 'Preparar las miniaturas', status: status(2), percent: null },
  ];
}

/** «Obras Lima · 2:47» under the title of the link card in sl-04. */
export function linkCardLine(job: StickerLinkJobView | null, label: string): string {
  const total = job?.totalMs ? formatMinutes(job.totalMs) : null;
  return [job?.author ?? label, total].filter(Boolean).join(' · ');
}

/** «2:47» or «1:02:05». */
export function formatMinutes(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
