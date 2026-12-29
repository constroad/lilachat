import { planInk, textSizeClass, type PlanModel, type PlanText } from '@lilachat/shared';

/**
 * The plan as SVG markup, built once as a string (José 29/12, prototype `visor-cad`): one group per layer with its
 * fills, its lines (one path per color, in chunks) and its texts grouped by color and size, so a layer is switched
 * with one class and texts too small to read are hidden by size. Each color carries both inks (`--d` on the dark
 * background, `--p` on paper): «Fondo» only changes a class. Shared by the web and the APK's WebView page.
 */
export type PlanSvgPalette = { paperInk: string };

/** A cap height is about 0.7 of the font size of a sans serif. */
const CAP_TO_FONT = 1 / 0.7;
/**
 * Every text is drawn at this font size and scaled to its own: Chrome clamps a font size (to 5000 px, seen 29/12),
 * and a plan's texts are tens of thousands of plan units tall.
 */
const BASE_FONT = 100;
const DEGREES = Math.PI / 180;
const fixed = (value: number) => Number(value.toFixed(4));
/** A plan heavier than this (characters of path data) opens with a fade instead of layers rising one by one. */
export const RISE_MAX_PATH_CHARS = 1_500_000;

const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inks = (color: string, palette: PlanSvgPalette) => `--d:${planInk(color, 'dark', palette.paperInk)};--p:${planInk(color, 'light', palette.paperInk)}`;

function textElement(text: PlanText): string {
  const [, , x, y, height, angle, content] = text;
  const scale = (height * CAP_TO_FONT) / BASE_FONT;
  const [cos, sin] = [Math.cos(angle * DEGREES) * scale, Math.sin(angle * DEGREES) * scale];
  return `<text transform="matrix(${fixed(cos)} ${fixed(sin)} ${fixed(-sin)} ${fixed(cos)} ${x} ${y})">${escapeText(content)}</text>`;
}

/** The texts of one layer, one group per color and size class. */
function textGroups(texts: readonly PlanText[], palette: PlanSvgPalette): string {
  const groups = new Map<string, string[]>();
  for (const text of texts) {
    const key = `${text[1]}|${textSizeClass(text[4])}`;
    const list = groups.get(key);
    if (list) list.push(textElement(text));
    else groups.set(key, [textElement(text)]);
  }
  return [...groups].map(([key, elements]) => {
    const [color = '#ffffff', size = '0'] = key.split('|');
    return `<g class="pt" data-size="${size}" font-size="${BASE_FONT}" style="${inks(color, palette)}">${elements.join('')}</g>`;
  }).join('');
}

function layerMarkup(model: PlanModel, layer: number, textsByLayer: Map<number, PlanText[]>, palette: PlanSvgPalette, order: number): string {
  const fills = model.fills.filter((fill) => fill.l === layer).map((fill) => fill.d.map((d) => `<path class="pf" d="${d}" style="${inks(fill.c, palette)};fill-opacity:${fill.o}"/>`).join('')).join('');
  const strokes = model.strokes.filter((stroke) => stroke.l === layer).map((stroke) => stroke.d.map((d) => `<path class="ps" d="${d}" style="${inks(stroke.c, palette)}"/>`).join('')).join('');
  const texts = textGroups(textsByLayer.get(layer) ?? [], palette);
  return `<g class="plan-layer${model.layers[layer]?.on === false ? ' off' : ''}" data-layer="${layer}" style="--n:${order}">${fills}${strokes}${texts}</g>`;
}

/** The whole plan's markup, layers in the file's order; then the selection and the measure on top. */
export function planSvgMarkup(model: PlanModel, palette: PlanSvgPalette): string {
  const textsByLayer = new Map<number, PlanText[]>();
  for (const text of model.texts) {
    const list = textsByLayer.get(text[0]);
    if (list) list.push(text);
    else textsByLayer.set(text[0], [text]);
  }
  const layers = model.layers.map((_, index) => layerMarkup(model, index, textsByLayer, palette, index)).join('');
  return `<g class="plan-scene">${layers}</g><g class="plan-sel"></g><g class="plan-measure"></g>`;
}

/** How much path data the plan has: a heavy one skips the layer-by-layer opening. */
export const pathCharsOf = (model: PlanModel): number =>
  [...model.strokes, ...model.fills].reduce((sum, group) => sum + group.d.reduce((chunks, d) => chunks + d.length, 0), 0);
