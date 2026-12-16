import Svg, { Rect } from 'react-native-svg';
import { LOGO } from '@lilachat/shared';
import { useTema } from './tema';

/**
 * The Obrix mark (15/12/2026): the graphite tile with four blocks, the SAME
 * geometry as the icon (`shared/src/marca.ts`, `scripts/iconos-de-la-app.mts`).
 * In dark mode it uses the light tile of the dark variant.
 */
export function Logo({ tamano = 28 }: { tamano?: number }) {
  const { oscuro } = useTema();
  const tones = oscuro ? LOGO.tonos.oscuro : LOGO.tonos.claro;
  return (
    <Svg width={tamano} height={tamano} viewBox={`0 0 ${LOGO.viewBox} ${LOGO.viewBox}`} accessibilityLabel="Obrix">
      <Rect width={LOGO.viewBox} height={LOGO.viewBox} rx={LOGO.tileRadius} fill={tones.tile} />
      {LOGO.blocks.map(([x, y]) => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={LOGO.block} height={LOGO.block} fill={tones.block} />
      ))}
      <Rect x={LOGO.accentBlock[0]} y={LOGO.accentBlock[1]} width={LOGO.block} height={LOGO.block} fill={tones.accent} />
    </Svg>
  );
}
