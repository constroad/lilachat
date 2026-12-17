import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { LOGO, claimOpeningDraw, hopPieceOf, markAnimations, markFeedback, markTimeline, PIECE_SIDES, type MarkFeedback } from '@lilachat/shared';
import { useDarkClass } from './useDarkClass';

type Props = {
  size: number;
  /** The pieces come in and fit (sign-in, loading). `opening`: only the first header of this page load. Static otherwise. */
  draw?: boolean | 'opening';
  /** After fitting they part, turn and fit again while the app waits; it stops by itself. */
  waits?: boolean;
  /** Without its tile, on the page's background (the loading screen). */
  bare?: boolean;
  /** How long ago it began: the page drew it before its script came. */
  startedMs?: number;
  /** On the way in (José 16/12): two waves once it fits, a piece per digit, the wait while it validates, a shake on a wrong code. */
  answer?: MarkAnswer;
  label?: string;
};
export type MarkAnswer = { digits?: number; busy?: boolean; failed?: boolean };

const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const ms = (value: number) => `${value}ms`;
const CENTRE: CSSProperties = { transformOrigin: 'center' };

/** The piece that the last digit made jump; it goes back to rest when a digit is erased. */
function useHop(digits: number): number | null {
  const before = useRef(digits);
  const [hop, setHop] = useState<number | null>(null);
  useEffect(() => {
    if (digits !== before.current) setHop(hopPieceOf({ before: before.current, digits }));
    before.current = digits;
  }, [digits]);
  return hop;
}

/** The waves around the tile and its shake; without an answer asked for, the bare logo. */
function Answering({ size, color, feedback, failed, children }: { size: number; color: string; feedback: MarkFeedback | null; failed: boolean; children: ReactNode }) {
  if (!feedback) return <>{children}</>;
  const { shake, waves } = feedback;
  const shaking = failed && shake.ms > 0;
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size, ...(shaking ? { animation: `obrix-shake ${ms(shake.ms)} ease-in-out`, ['--obrix-shake-a' as string]: `${shake.offsets[0]}px`, ['--obrix-shake-b' as string]: `${shake.offsets[1]}px` } : {}) }}>
      {waves.map((wave) => (
        <i
          key={wave.delay}
          data-wave
          aria-hidden
          className="absolute inset-0 opacity-0"
          style={{ borderRadius: `${(LOGO.tileRadius / LOGO.viewBox) * 100}%`, boxShadow: `0 0 0 2px ${color}`, animation: `obrix-wave ${ms(wave.ms)} ease-out ${ms(wave.delay)}`, ['--obrix-wave-from' as string]: wave.fromScale, ['--obrix-wave-to' as string]: wave.toScale, ['--obrix-wave-opacity' as string]: wave.opacity }}
        />
      ))}
      <span className="relative block">{children}</span>
    </span>
  );
}

/**
 * The Obrix mark (José 17/12/2026, «Dos piezas»): the SAME geometry as the icons (`shared/marca.ts`) and the
 * timeline the APK uses too (`shared/markMotion.ts`). Its keyframes are in the page itself (`vite.config.ts`),
 * and reduced motion shows it still.
 */
export function ObrixMark({ size, draw = false, waits = false, bare = false, startedMs, answer, label = 'Obrix' }: Props) {
  const tone = useDarkClass() ? 'oscuro' : 'claro';
  const colors = bare ? LOGO.bare[tone] : LOGO.tonos[tone];
  const [drawing] = useState(() => (draw === 'opening' ? claimOpeningDraw() : draw));
  const reducedMotion = prefersReducedMotion();
  const timeline = markTimeline({ reducedMotion });
  const feedback = answer ? markFeedback({ reducedMotion }) : null;
  const hop = useHop(answer?.digits ?? 0);
  const busy = answer?.busy ?? false;
  const moves = markAnimations(timeline, { enters: drawing, waits: waits || busy, startedMs });
  const apart = bare ? timeline.loop.apartBare : timeline.loop.apartOnTile;
  const hopStyle = (index: number): CSSProperties | undefined =>
    feedback && hop === index && feedback.hop.ms > 0 && !busy ? { ...CENTRE, animation: `obrix-hop ${ms(feedback.hop.ms)} ease-out`, ['--obrix-hop' as string]: feedback.hop.scale } : undefined;
  return (
    <Answering size={size} color={colors.accent} feedback={feedback} failed={answer?.failed ?? false}>
      <svg width={size} height={size} viewBox={`0 0 ${LOGO.viewBox} ${LOGO.viewBox}`} role="img" aria-label={label} data-testid={drawing ? 'obrix-mark-animada' : undefined} style={bare ? { overflow: 'visible' } : undefined}>
        {bare ? null : <rect width={LOGO.viewBox} height={LOGO.viewBox} rx={LOGO.tileRadius} fill={LOGO.tonos[tone].tile} />}
        <g style={moves.turn ? { ...CENTRE, animation: moves.turn } : undefined}>
          {LOGO.pieces.map((piece, index) => (
            <g key={piece} data-piece style={hopStyle(index)}>
              <path d={piece} fill={index === 0 ? colors.piece : colors.accent} style={moves.piece ? { animation: moves.piece, ['--s' as string]: PIECE_SIDES[index], ['--apart' as string]: `${apart}px` } : undefined} />
            </g>
          ))}
        </g>
      </svg>
    </Answering>
  );
}
