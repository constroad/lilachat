import { Link2 } from 'lucide-react';
import { markFeedback, type WorkspacePreview } from '@lilachat/shared';
import { ObrixMark, type MarkAnswer } from '../ui/ObrixMark';
import { SpaceLogo } from './SpaceLogo';

const SIZE = 72;
const LINK = 34;
const GAP = 12;
/** The mark alone is in the middle; with the company beside it, the middle is the link. */
const MARK_SHIFT = (SIZE + LINK) / 2 + GAP;

const joins = (ms: number, delay: number, fromX: number, fromScale: number) =>
  ms > 0 ? { animation: `obrix-join ${ms}ms cubic-bezier(.2,.9,.25,1) ${delay}ms both`, ['--obrix-join-x' as string]: `${fromX}px`, ['--obrix-join-scale' as string]: fromScale } : undefined;

/** The company of a good code comes in beside the Obrix mark (José 16/12, prototype `unirse`). */
export function SpacePair({ space, answer }: { space: WorkspacePreview | null; answer: MarkAnswer }) {
  const { pair } = markFeedback({ reducedMotion: Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) });
  return (
    <span className="flex items-center" style={{ gap: GAP }}>
      <span style={space && pair.ms > 0 ? { animation: `obrix-aside ${pair.ms}ms cubic-bezier(.2,.9,.25,1)`, ['--obrix-aside-x' as string]: `${MARK_SHIFT}px` } : undefined}><ObrixMark size={SIZE} draw answer={answer} /></span>
      {space ? (
        <>
          <span aria-hidden className="grid place-items-center rounded-full bg-primary/10 text-primary" style={{ width: LINK, height: LINK, ...joins(pair.ms / 2, pair.linkDelay, 0, pair.fromScale) }}><Link2 size={20} /></span>
          <span data-testid="logo-de-la-empresa" style={joins(pair.ms, 0, pair.fromX, pair.fromScale)}><SpaceLogo space={space} size={SIZE} /></span>
        </>
      ) : null}
    </span>
  );
}
