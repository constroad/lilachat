import type { DebtProof } from '@lilachat/shared';
import type { MensajeEnPantalla } from '../types';

const PROOF_KINDS: ReadonlySet<string> = new Set<DebtProof['kind']>(['image', 'video', 'file']);

/** A file of the chat as a proof; `null` for anything else, or a file still going up. */
export function proofOf(message: MensajeEnPantalla): DebtProof | null {
  const url = message.media?.url;
  if (!url || message.deletedAt || message.estado || !PROOF_KINDS.has(message.kind)) return null;
  return { seq: message.seq, kind: message.kind as DebtProof['kind'], name: message.media?.fileName ?? 'Archivo del chat', url, ...(message.media?.thumbUrl ? { thumbUrl: message.media.thumbUrl } : {}) };
}
