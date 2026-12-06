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
