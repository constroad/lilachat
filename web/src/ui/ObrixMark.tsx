import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { LOGO, blockOutlines, claimOpeningDraw, hopBlockOf, markFeedback, markTimeline, MARK_STROKE, type BlockMotion, type BlockOutline, type MarkFeedback } from '@lilachat/shared';
import { useDarkClass } from './useDarkClass';

type Props = {
  size: number;
  /** Trace the blocks and show the accent (sign-in, loading). `opening`: only the first header of this page load. Static otherwise. */
  draw?: boolean | 'opening';
  /** After drawing, a short pulse that stops by itself (the loading splash). */
  pulse?: boolean;
  /** On the way in (José 16/12): two waves after the drawing, a block per digit, the blocks while it validates, a shake on a wrong code. */
  answer?: MarkAnswer;
  label?: string;
};
export type MarkAnswer = { digits?: number; busy?: boolean; failed?: boolean };

const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const ms = (value: number) => `${value}ms`;
const OUTLINES = blockOutlines();

const AROUND_ITS_CENTRE: CSSProperties = { transformBox: 'fill-box', transformOrigin: 'center' };

/** The block that the last digit made jump; it goes back to rest when a digit is erased. */
function useHop(digits: number): number | null {
  const before = useRef(digits);
  const [hop, setHop] = useState<number | null>(null);
  useEffect(() => {
    if (digits !== before.current) setHop(hopBlockOf({ before: before.current, digits }));
    before.current = digits;
  }, [digits]);
  return hop;
}

/** What block `index` plays now: its turn while it validates, or its jump. */
function beatOf(index: number, feedback: MarkFeedback | null, busy: boolean, hop: number | null): CSSProperties | undefined {
  if (!feedback) return undefined;
  const { busy: run } = feedback;
  if (busy && run.cycles > 0) {
    return { ...AROUND_ITS_CENTRE, animation: `obrix-busy ${ms(run.ms)} ease-in-out ${ms(run.delays[index] ?? 0)} ${run.cycles}`, ['--obrix-busy-scale' as string]: run.minScale, ['--obrix-busy-opacity' as string]: run.minOpacity };
  }
  if (hop === index && feedback.hop.ms > 0) return { ...AROUND_ITS_CENTRE, animation: `obrix-hop ${ms(feedback.hop.ms)} ease-out`, ['--obrix-hop' as string]: feedback.hop.scale };
  return undefined;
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

/** One plain block: its outline traced, then its fill. Static without motion. */
function Block({ x, y, color, outline, motion, beat }: { x: number; y: number; color: string; outline?: BlockOutline; motion?: BlockMotion; beat?: CSSProperties }) {
  const traced = motion && outline && motion.drawMs > 0;
  return (
    <g style={beat}>
      {traced ? (
        <path
          d={outline.d}
          fill="none"
          stroke={color}
          strokeWidth={MARK_STROKE}
          strokeDasharray={outline.length}
          style={{ animation: `obrix-draw ${ms(motion.drawMs)} ease-in-out ${ms(motion.drawDelay)} both`, ['--obrix-len' as string]: outline.length }}
        />
      ) : null}
      <rect x={x} y={y} width={LOGO.block} height={LOGO.block} fill={color} style={traced ? { animation: `obrix-fade ${ms(motion.fillMs)} ease-out ${ms(motion.fillDelay)} both` } : undefined} />
    </g>
  );
}

/**
 * The Obrix mark (José 15/12/2026): the graphite tile with four blocks, the SAME geometry as the
 * icons (`shared/marca.ts`). With `draw` the blocks are traced and filled and the accent appears,
 * on the timeline the APK uses too (`shared/markMotion.ts`); the keyframes live in `index.css`
 * and reduced motion turns them off.
 */
export function ObrixMark({ size, draw = false, pulse = false, answer, label = 'Obrix' }: Props) {
  const tones = useDarkClass() ? LOGO.tonos.oscuro : LOGO.tonos.claro;
  const [drawing] = useState(() => (draw === 'opening' ? claimOpeningDraw() : draw));
  const timeline = drawing ? markTimeline({ reducedMotion: prefersReducedMotion() }) : null;
  const still = prefersReducedMotion();
  const feedback = answer ? markFeedback({ reducedMotion: still }) : null;
  const hop = useHop(answer?.digits ?? 0);
  const beat = (index: number) => beatOf(index, feedback, answer?.busy ?? false, hop);
  const pulseStyle: CSSProperties | undefined =
    timeline && pulse && timeline.pulse.cycles > 0
      ? { animation: `obrix-pulse ${ms(timeline.pulse.ms)} ease-in-out ${ms(timeline.pulse.delay)} ${timeline.pulse.cycles}`, ['--obrix-pulse-min' as string]: timeline.pulse.minOpacity }
      : undefined;
  return (
    <Answering size={size} color={tones.accent} feedback={feedback} failed={answer?.failed ?? false}>
      <svg width={size} height={size} viewBox={`0 0 ${LOGO.viewBox} ${LOGO.viewBox}`} role="img" aria-label={label} data-testid={drawing ? 'obrix-mark-animada' : undefined} style={pulseStyle}>
        <rect width={LOGO.viewBox} height={LOGO.viewBox} rx={LOGO.tileRadius} fill={tones.tile} />
        {LOGO.blocks.map(([x, y], index) => (
          <Block key={`${x}-${y}`} x={x} y={y} color={tones.block} outline={OUTLINES[index]} motion={timeline?.blocks[index]} beat={beat(index)} />
        ))}
        <g style={beat(LOGO.blocks.length)}>
          <rect
            x={LOGO.accentBlock[0]}
            y={LOGO.accentBlock[1]}
            width={LOGO.block}
            height={LOGO.block}
            fill={tones.accent}
            style={timeline && timeline.accent.ms > 0 ? { transformBox: 'fill-box', transformOrigin: 'center', animation: `obrix-pop ${ms(timeline.accent.ms)} ease-out ${ms(timeline.accent.delay)} both`, ['--obrix-from' as string]: timeline.accent.fromScale } : undefined}
          />
        </g>
      </svg>
    </Answering>
  );
}
