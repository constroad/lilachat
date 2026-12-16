import { useState, type CSSProperties } from 'react';
import { LOGO, blockOutlines, claimOpeningDraw, markTimeline, MARK_STROKE, type BlockMotion, type BlockOutline } from '@lilachat/shared';
import { useDarkClass } from './useDarkClass';

type Props = {
  size: number;
  /** Trace the blocks and show the accent (sign-in, loading). `opening`: only the first header of this page load. Static otherwise. */
  draw?: boolean | 'opening';
  /** After drawing, a short pulse that stops by itself (the loading splash). */
  pulse?: boolean;
  label?: string;
};

const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const ms = (value: number) => `${value}ms`;
const OUTLINES = blockOutlines();

/** One plain block: its outline traced, then its fill. Static without motion. */
function Block({ x, y, color, outline, motion }: { x: number; y: number; color: string; outline?: BlockOutline; motion?: BlockMotion }) {
  const traced = motion && outline && motion.drawMs > 0;
  return (
    <g>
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
export function ObrixMark({ size, draw = false, pulse = false, label = 'Obrix' }: Props) {
  const tones = useDarkClass() ? LOGO.tonos.oscuro : LOGO.tonos.claro;
  const [drawing] = useState(() => (draw === 'opening' ? claimOpeningDraw() : draw));
  const timeline = drawing ? markTimeline({ reducedMotion: prefersReducedMotion() }) : null;
  const pulseStyle: CSSProperties | undefined =
    timeline && pulse && timeline.pulse.cycles > 0
      ? { animation: `obrix-pulse ${ms(timeline.pulse.ms)} ease-in-out ${ms(timeline.pulse.delay)} ${timeline.pulse.cycles}`, ['--obrix-pulse-min' as string]: timeline.pulse.minOpacity }
      : undefined;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${LOGO.viewBox} ${LOGO.viewBox}`} role="img" aria-label={label} data-testid={drawing ? 'obrix-mark-animada' : undefined} style={pulseStyle}>
      <rect width={LOGO.viewBox} height={LOGO.viewBox} rx={LOGO.tileRadius} fill={tones.tile} />
      {LOGO.blocks.map(([x, y], index) => (
        <Block key={`${x}-${y}`} x={x} y={y} color={tones.block} outline={OUTLINES[index]} motion={timeline?.blocks[index]} />
      ))}
      <rect
        x={LOGO.accentBlock[0]}
        y={LOGO.accentBlock[1]}
        width={LOGO.block}
        height={LOGO.block}
        fill={tones.accent}
        style={timeline && timeline.accent.ms > 0 ? { transformBox: 'fill-box', transformOrigin: 'center', animation: `obrix-pop ${ms(timeline.accent.ms)} ease-out ${ms(timeline.accent.delay)} both`, ['--obrix-from' as string]: timeline.accent.fromScale } : undefined}
      />
    </svg>
  );
}
