import { shrinkPhotoBuffer, type ShrunkPhoto } from '../photoShrink.js';
import { layerCornersOn, PANEL_FONT_SHARE, timemarkLayoutOf, timemarkLogoBoxOf, zoneBurnLabels, zonePanelBox, zoneStampLines, type ShotLabel, type Timemark, type ZonePhotoLayer } from '@lilachat/shared';

/** The band takes this share of the height, and the text this share of the width (readable on a phone). */
const BAND_SHARE = 0.17;
const FONT_SHARE = 0.042;
const MIN_FONT_PX = 12;
/** The band's share is for this many lines: a single one takes half. */
const FULL_BAND_LINES = 2;

const escapeXml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function bandSvg(width: number, height: number, lines: readonly string[]): Buffer {
  const font = Math.max(MIN_FONT_PX, Math.round(width * FONT_SHARE));
  const left = Math.round(font * 0.8);
  const firstLine = lines.length < FULL_BAND_LINES ? (height + font * 0.7) / 2 : height * 0.42;
  const rows = lines.map((text, index) => `<text x="${left}" y="${Math.round(firstLine + index * font * 1.3)}" font-family="Helvetica, Arial, sans-serif" font-size="${font}" font-weight="${index === 0 ? 700 : 500}" fill="#ffffff">${escapeXml(text)}</text>`);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000000" fill-opacity="0.55"/>${rows.join('')}</svg>`);
}

/**
 * The date, the hour and the place burned into a form's photo (pending 94,
 * José 23/10): a dark band at the bottom with one or two lines. The photo is turned
 * upright first (a phone saves it sideways with an EXIF flag) and sized with
 * Portal's ladder, like every photo (28/10). Throws on a file that is not an
 * image; the caller sends it without the stamp.
 */
export async function stampPhoto(bytes: Buffer, lines: readonly string[]): Promise<ShrunkPhoto> {
  const overlay = ({ width, height }: { width: number; height: number }) => [{ input: bandSvg(width, Math.max(MIN_FONT_PX * 3, Math.round((height * BAND_SHARE * lines.length) / FULL_BAND_LINES)), lines), gravity: 'south' }];
  const stamped = await shrinkPhotoBuffer({ bytes, mimeType: 'image/jpeg', fileName: 'selfie.jpg' }, { force: true, overlay });
  if (!stamped) throw new Error('No se pudo leer la foto para sellarla.');
  return stamped;
}

/** The space's logo, ready to sit at the top right of the frame: a PNG as a data URI, or nothing. */
export type StampLogo = { dataUri: string } | null;

/** «07:42» in Helvetica Bold: four digits of 0.556 em and a colon of 0.333 em; the bar goes after it. */
const HOUR_WIDTH_EM = 2.6;
const SHADE_SHARE = 0.42;
const ACCENT = '#8b5cf6';

/** The Timemark-like stamp as an SVG the size of the photo (design cam-01/cam-02): the lines bottom left over a soft shade, the logo top right (José 13/11). */
/** A side's meters as a dark pill at its middle; it covers the side number the AR drew there. */
function labelPillsSvg(width: number, height: number, labels: readonly ShotLabel[], size: number): string {
  const pad = Math.round(size * 0.55);
  const tall = Math.round(size * 1.7);
  return labels.map((label) => {
    const wide = Math.round(label.text.length * size * 0.58 + pad * 2);
    const x = Math.round(Math.min(Math.max(label.x * width - wide / 2, 0), Math.max(0, width - wide)));
    const y = Math.round(Math.min(Math.max(label.y * height - tall / 2, 0), Math.max(0, height - tall)));
    return `<rect x="${x}" y="${y}" width="${wide}" height="${tall}" rx="${Math.round(tall / 2)}" fill="#111111" fill-opacity="0.85" stroke="#ffffff" stroke-opacity="0.9" stroke-width="${Math.max(1, Math.round(size / 12))}"/><text x="${x + wide / 2}" y="${Math.round(y + tall / 2 + size * 0.36)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="700" fill="#ffffff">${escapeXml(label.text)}</text>`;
  }).join('');
}

/** An AR zone's marks (José 15/11): each side's meters on the photo and the figures in a corner. */
export type ShotMarks = { labels?: readonly ShotLabel[]; panel?: readonly string[]; zone?: ZonePhotoLayer };

const LAYER_COLOR = '#c4b3ff';
const PILL_HEIGHT_EM = 1.7;

/**
 * José 22/12 (Aucallama, «los chips tapan el bache»): the zone's outline and corners always, with a
 * dark edge so it reads on dirt; each side's meters OUTSIDE the zone with a leader line, only while
 * «Mostrar medidas» is on, clear of the stamp and the logo.
 */
function zoneLayerSvg(width: number, height: number, zone: ZonePhotoLayer, size: number): string {
  const corners = layerCornersOn(zone.corners, { width, height }, { scale: 1, ox: 0, oy: 0 });
  const line = Math.max(2, Math.round(size / 6));
  const ring = corners.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ');
  const outline = `<polygon points="${ring}" fill="none" stroke="#000000" stroke-opacity="0.5" stroke-width="${line + 3}" stroke-linejoin="round"/><polygon points="${ring}" fill="none" stroke="${LAYER_COLOR}" stroke-width="${line}" stroke-linejoin="round"/>`;
  const dots = corners.map((p) => `<circle cx="${Math.round(p.x)}" cy="${Math.round(p.y)}" r="${line * 1.6}" fill="#ffffff" stroke="${LAYER_COLOR}" stroke-width="${line * 0.7}"/>`).join('');
  if (!zone.showMeasures) return outline + dots;
  // The same places Portal reads from the layer (`zoneBurnLabels`): one layout, wherever it is drawn.
  const placed = zoneBurnLabels(zone, { width, height });
  const leaders = placed.filter((label) => label.leader).map(({ anchor, end }) => `<line x1="${Math.round(anchor.x)}" y1="${Math.round(anchor.y)}" x2="${Math.round(end.x)}" y2="${Math.round(end.y)}" stroke="#000000" stroke-opacity="0.55" stroke-width="${line + 1.5}"/><line x1="${Math.round(anchor.x)}" y1="${Math.round(anchor.y)}" x2="${Math.round(end.x)}" y2="${Math.round(end.y)}" stroke="#ffffff" stroke-width="${Math.max(1, line / 2)}"/>`).join('');
  // The pill's type comes from its own box (1.7 em tall), the size the layout measured it at.
  const pills = placed.map(({ box, text }) => {
    const font = Math.round(box.height / PILL_HEIGHT_EM);
    return `<rect x="${Math.round(box.x)}" y="${Math.round(box.y)}" width="${Math.round(box.width)}" height="${Math.round(box.height)}" rx="${Math.round(box.height / 2)}" fill="#111111" fill-opacity="0.85" stroke="#ffffff" stroke-opacity="0.9" stroke-width="${Math.max(1, Math.round(font / 12))}"/><text x="${Math.round(box.x + box.width / 2)}" y="${Math.round(box.y + box.height / 2 + font * 0.36)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${font}" font-weight="700" fill="#ffffff">${escapeXml(text)}</text>`;
  }).join('');
  return outline + leaders + dots + pills;
}

/** The figures at the top right, under the logo when there is one, like José's reference app. */
/**
 * The zone's panel at the top left, as Portal draws it (23/12): the figures always, the coordinates by
 * their switch. Burned only when Portal will not draw it (the layer did not fit in its geometry).
 */
function zonePanelSvg(width: number, height: number, zone: ZonePhotoLayer): string {
  const box = zonePanelBox(zone, { width, height });
  if (!box) return '';
  const font = Math.round(width * PANEL_FONT_SHARE);
  const inset = Math.round(width * 0.025);
  const perRow = Math.max(8, Math.floor((width * 0.78 - font * 1.4) / (font * 0.56)));
  const rows = zoneStampLines(zone).flatMap((line) => line.match(new RegExp(`.{1,${perRow}}(\\s|$)`, 'g')) ?? [line]).map((row) => row.trim());
  const text = rows.map((row, index) => `<text x="${inset + Math.round(font * 0.7)}" y="${Math.round(inset + font * 0.7 + font * (index + 0.95) * 1.25)}" font-family="Helvetica, Arial, sans-serif" font-size="${font}" font-weight="700" fill="${index === 0 ? '#e3d9ff' : '#ffffff'}">${escapeXml(row)}</text>`).join('');
  return `<rect x="${inset}" y="${inset}" width="${Math.round(box.width - inset - font * 0.5)}" height="${Math.round(box.height - inset - font * 0.5)}" rx="${Math.round(font * 0.6)}" fill="#101012" fill-opacity="0.78"/>${text}`;
}

function panelSvg(width: number, top: number, lines: readonly string[], size: number, margin: number): string {
  if (!lines.length) return '';
  const pad = Math.round(size * 0.7);
  const row = Math.round(size * 1.45);
  const wide = Math.round(Math.max(...lines.map((line) => line.length)) * size * 0.6 + pad * 2);
  const x = Math.max(0, width - margin - wide);
  const rows = lines.map((line, index) => `<text x="${x + pad}" y="${Math.round(top + pad + size * 0.85 + index * row)}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="${index === 0 ? 700 : 600}" fill="#ffffff">${escapeXml(line)}</text>`);
  return `<rect x="${x}" y="${top}" width="${wide}" height="${pad * 2 + row * (lines.length - 1) + size}" rx="${Math.round(size * 0.6)}" fill="#111111" fill-opacity="0.8"/>${rows.join('')}`;
}

export function timemarkSvg(width: number, height: number, stamp: Timemark, logo: StampLogo, marks: ShotMarks = {}): Buffer {
  const look = timemarkLayoutOf(width, height);
  // A zone's own lines (its coordinates and figures, each with its switch) replace the stamp's fallback coordinates.
  // A zone's figures and coordinates go in its own panel at the top left (José 23/12), not under the place.
  const lines = (marks.zone ? [stamp.address] : [stamp.address, stamp.coords]).filter((line): line is string => Boolean(line));
  const left = look.margin;
  const box = timemarkLogoBoxOf(width, height);
  const bottom = height - look.margin;
  const placeHeight = lines.length * look.lineSize * 1.35;
  const hourBase = bottom - placeHeight - look.lineSize * 0.4;
  const barX = left + look.hourSize * HOUR_WIDTH_EM + look.margin / 3;
  const text = (x: number, y: number, size: number, weight: number, body: string, opacity = 1) => `<text x="${Math.round(x)}" y="${Math.round(y)}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="#ffffff" fill-opacity="${opacity}">${escapeXml(body)}</text>`;
  const parts = [
    `<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.6"/></linearGradient><clipPath id="logo"><rect x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}" rx="${box.radius}"/></clipPath></defs>`,
    `<rect x="0" y="${Math.round(height * (1 - SHADE_SHARE))}" width="${width}" height="${Math.round(height * SHADE_SHARE)}" fill="url(#shade)"/>`,
    text(left, hourBase, look.hourSize, 700, stamp.hour),
    `<rect x="${Math.round(barX)}" y="${Math.round(hourBase - look.hourSize * 0.72)}" width="${look.bar}" height="${Math.round(look.hourSize * 0.72)}" fill="${ACCENT}"/>`,
    text(barX + look.bar * 3, hourBase - look.hourSize * 0.4, look.lineSize, 700, stamp.date),
    text(barX + look.bar * 3, hourBase - look.hourSize * 0.02, look.lineSize, 500, stamp.weekday, 0.85),
    ...lines.map((line, index) => text(left, hourBase + look.lineSize * 1.35 * (index + 1), index === 0 ? look.lineSize : look.smallSize, index === 0 ? 600 : 500, line, index === 0 ? 1 : 0.85)),
    marks.zone ? '' : panelSvg(width, logo ? box.y + box.size + Math.round(look.margin / 2) : look.margin, marks.panel ?? [], look.lineSize, look.margin),
    marks.zone ? '' : labelPillsSvg(width, height, marks.labels ?? [], look.lineSize),
    marks.zone ? zoneLayerSvg(width, height, marks.zone, look.lineSize) : '',
    marks.zone ? zonePanelSvg(width, height, marks.zone) : '',
    logo ? `<image x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}" href="${logo.dataUri}" preserveAspectRatio="xMidYMid slice" clip-path="url(#logo)"/>` : '',
  ];
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">${parts.join('')}</svg>`);
}

/**
 * The report camera's stamp burned into the photo (José 12/11): the same one the camera showed
 * live, with the logo when its chip was on. Upright first (EXIF), so a photo taken sideways gets
 * it at the bottom left of the sideways frame. Throws on a file that is not an image.
 */
export async function stampTimemark(bytes: Buffer, stamp: Timemark, logo: StampLogo, marks: ShotMarks = {}): Promise<ShrunkPhoto> {
  const overlay = ({ width, height }: { width: number; height: number }) => [{ input: timemarkSvg(width, height, stamp, logo, marks), top: 0, left: 0 }];
  const stamped = await shrinkPhotoBuffer({ bytes, mimeType: 'image/jpeg', fileName: 'foto.jpg' }, { force: true, overlay });
  if (!stamped) throw new Error('No se pudo leer la foto para sellarla.');
  return stamped;
}
