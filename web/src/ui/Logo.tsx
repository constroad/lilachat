import { useDarkClass } from './useDarkClass';
import { LOGO } from '@lilachat/shared';

/**
 * The Obrix mark (15/12/2026): the SAME geometry as the app icon and the app's
 * `<Logo>` (`shared/marca.ts`), with the dark variant's tones in dark mode.
 */
export function Logo({ size = 28 }: { size?: number }) {
  const tones = useDarkClass() ? LOGO.tonos.oscuro : LOGO.tonos.claro;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${LOGO.viewBox} ${LOGO.viewBox}`} role="img" aria-label="Obrix">
      <rect width={LOGO.viewBox} height={LOGO.viewBox} rx={LOGO.tileRadius} fill={tones.tile} />
      {LOGO.blocks.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={LOGO.block} height={LOGO.block} fill={tones.block} />
      ))}
      <rect x={LOGO.accentBlock[0]} y={LOGO.accentBlock[1]} width={LOGO.block} height={LOGO.block} fill={tones.accent} />
    </svg>
  );
}
