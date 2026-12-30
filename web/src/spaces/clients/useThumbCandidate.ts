import { useState } from 'react';
import { NO_THUMB, nextThumbIndex, thumbCandidates, type ThumbSource } from '@lilachat/shared';

/**
 * The picture a tile shows now (José 30/12: black PDFs with a broken-image icon): the first real candidate, the
 * next one when it fails, and `null` for the file-type placeholder. Another file starts again from the first.
 */
export function useThumbCandidate(file: ThumbSource): { src: string | null; onError: () => void } {
  const candidates = thumbCandidates(file);
  const key = candidates.join('\n');
  const [failed, setFailed] = useState<{ key: string; index: number }>({ key, index: 0 });
  const index = failed.key === key ? failed.index : 0;
  const src = index === NO_THUMB ? null : (candidates[index] ?? null);
  return { src, onError: () => setFailed({ key, index: nextThumbIndex(index, candidates.length) }) };
}
