import { Suspense } from 'react';
import type { CharacterWink } from '@lilachat/shared';
import { lazyChunk } from '../ui/lazyChunk';

/**
 * The wink characters' art is a fifth of the web's main script (José 17/12: the PWA took 4 s to start on his
 * phone): it comes in its own piece the first time a tile is drawn, with an empty square of the same size meanwhile.
 */
const WinkCharacterArt = lazyChunk(() => import('./WinkCharacterArt'));

export function WinkCharacter({ wink, size }: { wink: CharacterWink; size: number }) {
  return (
    <Suspense fallback={<span className="inline-block" style={{ width: size, height: size }} aria-hidden="true" />}>
      <WinkCharacterArt wink={wink} size={size} />
    </Suspense>
  );
}
