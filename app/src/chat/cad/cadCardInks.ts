/**
 * The CAD card's inks (One UI, José 30/12): it sits in my bubble (graphite in light, white in dark), in someone
 * else's, or on the WhatsApp tab's surface (the other bubble's color). In mine every piece takes my bubble's ink, the
 * file's tile too: the accent does not read on graphite or on white. Literal class strings, so NativeWind sees them.
 */
export type CadCardInks = {
  text: string;
  muted: string;
  soft: string;
  tile: string;
  tileText: string;
  color: 'on-burbuja-propia' | 'on-burbuja-ajena';
  mutedColor: 'on-burbuja-propia-suave' | 'on-surface-variant';
};

const MINE: CadCardInks = {
  text: 'text-on-burbuja-propia',
  muted: 'text-on-burbuja-propia-suave',
  soft: 'bg-on-burbuja-propia/15',
  tile: 'bg-on-burbuja-propia/15',
  tileText: 'text-on-burbuja-propia',
  color: 'on-burbuja-propia',
  mutedColor: 'on-burbuja-propia-suave',
};

const OTHER: CadCardInks = {
  text: 'text-on-burbuja-ajena',
  muted: 'text-on-surface-variant',
  soft: 'bg-on-burbuja-ajena/[0.08]',
  tile: 'bg-primary/10',
  tileText: 'text-primary',
  color: 'on-burbuja-ajena',
  mutedColor: 'on-surface-variant',
};

export function cadCardInksOf(mine: boolean): CadCardInks {
  return mine ? MINE : OTHER;
}
