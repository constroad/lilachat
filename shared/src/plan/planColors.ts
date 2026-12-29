/**
 * The file's colors on the viewer's two backgrounds (José 29/12, «Fondo»): CAD colors are made for a dark screen and
 * stay as they are there, except those too dark to see; on paper, white turns into the ink and light colors are
 * darkened to read like a pencil line (the PDF's rule, `server/src/officePdf/cadSvg.ts`, with a lower threshold: on
 * screen pure green, ACI 3, read too faint on white). PURE.
 */
export type PlanPaper = 'dark' | 'light';

const CHANNEL_MAX = 255;
const BRIGHTNESS_WEIGHTS = [0.299, 0.587, 0.114] as const;
/** Brighter than this is the ink itself on paper (white, ACI 7). */
const WHITE_THRESHOLD = 0.9;
/** Brighter than this is hard to see on white. */
const LIGHT_THRESHOLD = 0.5;
const PAPER_TARGET = 0.45;
/** Darker than this is hard to see on the dark background (ACI 5, pure blue). */
const DARK_THRESHOLD = 0.3;
const DARK_TARGET = 0.55;
const HEX = /^#([0-9a-f]{6})$/i;

const channelsOf = (hex: string): [number, number, number] => {
  const value = HEX.exec(hex)?.[1] ?? 'ffffff';
  return [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16)) as [number, number, number];
};
const brightnessOf = (channels: readonly number[]) => channels.reduce((sum, value, index) => sum + value * BRIGHTNESS_WEIGHTS[index]!, 0) / CHANNEL_MAX;
const hexOf = (channels: readonly number[]) => `#${channels.map((value) => Math.round(Math.min(CHANNEL_MAX, Math.max(0, value))).toString(16).padStart(2, '0')).join('')}`;

/** Mixed toward white until it is as bright as `target`. */
function lightened(channels: readonly number[], brightness: number, target: number): string {
  const share = (target - brightness) / (1 - brightness);
  return hexOf(channels.map((value) => value + (CHANNEL_MAX - value) * share));
}

/**
 * The color to draw `hex` with on `paper`; `ink` is the theme's text color for paper (white lines become it).
 * Anything that is not `#rrggbb` is drawn as white.
 */
export function planInk(hex: string, paper: PlanPaper, ink: string): string {
  const channels = channelsOf(hex);
  const brightness = brightnessOf(channels);
  if (paper === 'dark') return brightness < DARK_THRESHOLD ? lightened(channels, brightness, DARK_TARGET) : hexOf(channels);
  if (brightness > WHITE_THRESHOLD) return ink;
  if (brightness <= LIGHT_THRESHOLD) return hexOf(channels);
  return hexOf(channels.map((value) => value * (PAPER_TARGET / brightness)));
}
