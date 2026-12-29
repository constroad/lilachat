import { escapeHtml } from './officeHtml.js';

/**
 * The drawing of a CAD plan as a page to print (José 29/12). ezdxf draws the model space as an SVG on a white page;
 * here its light colors are darkened (a yellow axis is invisible on paper) and it is wrapped in an HTML page of the
 * same size, which Chrome prints. PURE.
 */
export type CadPage = { widthMm: number; heightMm: number };

const HEX_COLOR = /#([0-9a-f]{6}|[0-9a-f]{3})\b/gi;
const STYLE_BLOCK = /<style>[\s\S]*?<\/style>/g;
const SHORT_HEX_LENGTH = 3;
const CHANNEL_MAX = 255;
/** Brighter than this is hard to see on white (perceived brightness, 0 to 1). */
const LIGHT_THRESHOLD = 0.6;
/** What a light color is darkened to: still its hue, read like a pencil line. */
const TARGET_BRIGHTNESS = 0.45;
const BRIGHTNESS_WEIGHTS = [0.299, 0.587, 0.114] as const;

function channelsOf(hex: string): number[] {
  const full = hex.length === SHORT_HEX_LENGTH ? [...hex].map((char) => char + char).join('') : hex;
  return [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16));
}

function darkened(hex: string): string {
  const channels = channelsOf(hex);
  const brightness = channels.reduce((sum, value, index) => sum + value * BRIGHTNESS_WEIGHTS[index]!, 0) / CHANNEL_MAX;
  if (brightness <= LIGHT_THRESHOLD) return `#${hex}`;
  const factor = TARGET_BRIGHTNESS / brightness;
  return `#${channels.map((value) => Math.round(value * factor).toString(16).padStart(2, '0')).join('')}`;
}

/** The drawing's line and fill colors (its `<style>` rules) readable on white; the page behind is left white. */
export const readableOnWhite = (svg: string): string =>
  svg.replace(STYLE_BLOCK, (block) => block.replace(HEX_COLOR, (_match, hex: string) => darkened(hex.toLowerCase())));

/** The page the drawing was fitted to, from its `width="420mm" height="297mm"`; null when it has none. */
export function svgPageOf(svg: string): CadPage | null {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const width = /\swidth="([\d.]+)mm"/.exec(root)?.[1];
  const height = /\sheight="([\d.]+)mm"/.exec(root)?.[1];
  return width && height ? { widthMm: Number(width), heightMm: Number(height) } : null;
}

/** One page of the drawing's size, no margin (ezdxf left its own), and the same closed policy as the office pages. */
export function cadPrintableHtml(params: { title: string; svg: string; page: CadPage }): string {
  const { widthMm, heightMm } = params.page;
  const style = `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; } html, body { margin: 0; background: #fff; } svg { display: block; width: ${widthMm}mm; height: ${heightMm}mm; }`;
  return [
    '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:">`,
    `<title>${escapeHtml(params.title)}</title><style>${style}</style></head>`,
    `<body>${params.svg.replace(/^<\?xml[^>]*\?>\s*/, '')}</body></html>`,
  ].join('');
}
