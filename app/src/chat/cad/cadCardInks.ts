/**
 * The CAD card's inks (design A, José 30/12, prototype `cad-card-v2`): it sits in my bubble (graphite in light, white
 * in dark), in someone else's, or on the WhatsApp tab's surface (the other bubble's color). In mine every piece takes
 * my bubble's ink, «Ver plano» too: the accent does not read on graphite or on white. Literal class strings, so
 * NativeWind sees them. `glyph`: the file's document glyph (react-native-svg), a theme color at two opacities.
 */
type InkColor = 'on-burbuja-propia' | 'on-burbuja-ajena' | 'on-burbuja-propia-suave' | 'on-surface-variant' | 'primary';

export type CadCardInks = {
  /** The file's name and «Convertir a PDF». */
  text: string;
  color: InkColor;
  /** The size and AutoCAD line, the chevron. */
  muted: string;
  mutedColor: InkColor;
  /** «Ver plano». */
  action: string;
  actionColor: InkColor;
  /** The line over the actions and the one between them. */
  hairline: string;
  pressed: string;
  glyph: { color: InkColor; sheet: number; fold: number; label: string };
};

const MINE: CadCardInks = {
  text: 'text-on-burbuja-propia',
  color: 'on-burbuja-propia',
  muted: 'text-on-burbuja-propia-suave',
  mutedColor: 'on-burbuja-propia-suave',
  action: 'text-on-burbuja-propia',
  actionColor: 'on-burbuja-propia',
  hairline: 'border-on-burbuja-propia/15',
  pressed: 'active:bg-on-burbuja-propia/10',
  glyph: { color: 'on-burbuja-propia', sheet: 0.14, fold: 0.28, label: 'text-on-burbuja-propia-suave' },
};

const OTHER: CadCardInks = {
  text: 'text-on-burbuja-ajena',
  color: 'on-burbuja-ajena',
  muted: 'text-on-surface-variant',
  mutedColor: 'on-surface-variant',
  action: 'text-primary',
  actionColor: 'primary',
  hairline: 'border-outline/20',
  pressed: 'active:bg-on-burbuja-ajena/[0.06]',
  glyph: { color: 'on-burbuja-ajena', sheet: 0.07, fold: 0.16, label: 'text-on-surface-variant' },
};

export function cadCardInksOf(mine: boolean): CadCardInks {
  return mine ? MINE : OTHER;
}
