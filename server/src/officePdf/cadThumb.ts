import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { cadVersionOf, planInk, planModelOf, type CadThumb, type PlanModel, type PlanPaper } from '@lilachat/shared';
import type { OfficePdfOutcome, OfficeSource } from './officePdfService.js';

/**
 * The picture of a DWG's or DXF's card (José 29/12, prototype `cad-card`: «se ve feo… con imagen rota»): drawn from
 * the plan model the viewer uses (the same read, repair and fit), as a small WebP on each paper, with the AutoCAD that
 * wrote the file. Kept next to the plan for a week. A plan that cannot be drawn is kept without pictures: the card
 * shows a clean tile, never a broken image.
 */
export const THUMB_SIZE = { width: 640, height: 400 } as const;
export const THUMB_CACHE_VERSION = 'thumb-1';
const ASPECT = THUMB_SIZE.width / THUMB_SIZE.height;
const PADDING = 0.06;
const STROKE_PX = 1.4;
const WEBP_QUALITY = 72;
const HEAD_BYTES = 4096;
const CANNOT_DRAW = 422;

export type ThumbInk = { paper: string; ink: string };
export type ThumbPalette = Record<PlanPaper, ThumbInk>;
export type CadThumbDeps = { cacheDir: string; readSource: (url: string) => Promise<Buffer | null>; plan: (source: OfficeSource) => Promise<OfficePdfOutcome>; palette: ThumbPalette };

export const cachedThumbPath = (cacheDir: string, url: string): string =>
  path.join(cacheDir, `${createHash('sha256').update(`${THUMB_CACHE_VERSION}:${url}`).digest('hex').slice(0, 40)}.thumb.json`);

/** The plan's fit grown to 16:10 with a margin, as a viewBox. */
function framedBox(model: PlanModel): [number, number, number, number] {
  const [x0, y0, x1, y1] = model.fit;
  let width = Math.max(1, x1 - x0) * (1 + PADDING * 2);
  let height = Math.max(1, y1 - y0) * (1 + PADDING * 2);
  if (width / height > ASPECT) height = width / ASPECT;
  else width = height * ASPECT;
  return [(x0 + x1) / 2 - width / 2, (y0 + y1) / 2 - height / 2, width, height];
}

/** The plan as an SVG of the card's size: the layers that are on, lines and fills, without texts (unreadable that small). */
export function planThumbSvg(model: PlanModel, paper: PlanPaper, colors: ThumbInk): string {
  const box = framedBox(model);
  const strokeWidth = (STROKE_PX * box[2]) / THUMB_SIZE.width;
  const on = (layer: number) => model.layers[layer]?.on === true;
  const fills = model.fills.filter((fill) => on(fill.l)).map((fill) => `<path d="${fill.d.join('')}" fill="${planInk(fill.c, paper, colors.ink)}" fill-opacity="${fill.o}"/>`);
  const strokes = model.strokes.filter((stroke) => on(stroke.l)).map((stroke) => `<path d="${stroke.d.join('')}" stroke="${planInk(stroke.c, paper, colors.ink)}"/>`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${THUMB_SIZE.width}" height="${THUMB_SIZE.height}" viewBox="${box.join(' ')}">`,
    `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="${colors.paper}"/>`,
    ...fills,
    `<g fill="none" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">`,
    ...strokes,
    '</g></svg>',
  ].join('');
}

async function webpOf(svg: string): Promise<string> {
  const picture = await sharp(Buffer.from(svg), { limitInputPixels: false }).resize(THUMB_SIZE.width, THUMB_SIZE.height).webp({ quality: WEBP_QUALITY }).toBuffer();
  return `data:image/webp;base64,${picture.toString('base64')}`;
}

async function picturesOf(planPath: string, palette: ThumbPalette): Promise<Pick<CadThumb, 'dark' | 'light'>> {
  const model = planModelOf(JSON.parse(gunzipSync(await readFile(planPath)).toString('utf8')));
  if (!model) return { dark: null, light: null };
  const [dark, light] = await Promise.all([webpOf(planThumbSvg(model, 'dark', palette.dark)), webpOf(planThumbSvg(model, 'light', palette.light))]);
  return { dark, light };
}

async function versionOf(source: OfficeSource, deps: CadThumbDeps): Promise<string | null> {
  const bytes = await deps.readSource(source.url);
  return bytes ? cadVersionOf(bytes.subarray(0, HEAD_BYTES).toString('latin1')) : null;
}

async function makeThumb(source: OfficeSource, target: string, deps: CadThumbDeps): Promise<OfficePdfOutcome> {
  const plan = await deps.plan(source);
  if (!plan.ok && plan.status !== CANNOT_DRAW) return plan;
  const pictures = plan.ok ? await picturesOf(plan.path, deps.palette).catch((error: unknown) => {
    console.warn('[cad-thumb] picture failed:', error instanceof Error ? error.message : 'unknown');
    return { dark: null, light: null };
  }) : { dark: null, light: null };
  const thumb: CadThumb = { version: await versionOf(source, deps), ...pictures };
  await mkdir(deps.cacheDir, { recursive: true });
  await writeFile(`${target}.part`, JSON.stringify(thumb));
  await rename(`${target}.part`, target);
  return { ok: true, path: target };
}

const inFlight = new Map<string, Promise<OfficePdfOutcome>>();

/** The card's picture of a DWG or DXF: the kept one, the one being made, or a new one (its plan goes through the queue). */
export async function cadThumbOf(source: OfficeSource, deps: CadThumbDeps): Promise<OfficePdfOutcome> {
  const target = cachedThumbPath(deps.cacheDir, source.url);
  if (await stat(target).then((facts) => facts.size > 0, () => false)) return { ok: true, path: target };
  const running = inFlight.get(target);
  if (running) return running;
  const job = makeThumb(source, target, deps).finally(() => inFlight.delete(target));
  inFlight.set(target, job);
  return job;
}

export const hasCachedThumb = (url: string, cacheDir: string): Promise<boolean> =>
  stat(cachedThumbPath(cacheDir, url)).then((facts) => facts.size > 0, () => false);

type TokenColors = { dark: Record<string, string>; light: Record<string, string> };

/** The viewer's papers and inks, from Obrix's tokens (the same `--plan-*` the web viewer draws with). */
export function tokenPalette(): ThumbPalette {
  const tokensPath = path.join(path.dirname(createRequire(import.meta.url).resolve('@lilachat/shared/package.json')), 'tokens.json');
  const { colors } = JSON.parse(readFileSync(tokensPath, 'utf8')) as { colors: TokenColors };
  return {
    dark: { paper: colors.dark.chatBackground!, ink: colors.dark.onSurface! },
    light: { paper: colors.light.surfaceContainerLowest!, ink: colors.light.onSurface! },
  };
}
