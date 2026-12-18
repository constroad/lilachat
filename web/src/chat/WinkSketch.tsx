import { Suspense } from 'react';
import type { Sketch } from '@lilachat/shared';
import { lazyChunk } from '../ui/lazyChunk';

/** A sketch's art comes in its own piece, as the panel's tiles (`WinkCharacter`); nothing shows while it arrives. */
const WinkSketchArt = lazyChunk(() => import('./WinkSketchArt'));

export function WinkSketch({ sketch }: { sketch: Sketch }) {
  return (
    <Suspense fallback={null}>
      <WinkSketchArt sketch={sketch} />
    </Suspense>
  );
}
