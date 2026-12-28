/**
 * E2E of the IAA zone photo (José 28/12: «quita el chip con la medida en cm… solo deja las líneas y vértices»).
 * Against a running harness (`E2E_OUT_DIR=… npx tsx scripts/e2e-dali.ts`), it sends an AR zone photo through the
 * real `POST /api/stamped-forward` twice, as the APK does: with the layer (APK 0.1.199+) and with each side's
 * meters and the figures (an APK older than the layer). Each lands whole in `<E2E_OUT_DIR>/iaa/` (`e2eArea.ts`).
 * A third one goes with the plain stamp, as the baseline: against it, the layer's photo may differ only on its
 * outline and corners, and the old APK's not at all (José 28/12: no pill, no panel).
 *
 *   E2E_API_PORT=4053 E2E_OUT_DIR=<dir> npx tsx scripts/e2eAreaPhoto.ts
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { arShotLabels, arShotPanel, layerCornersOn, stampFieldsOf, zoneBurnLabels, zonePanelBox, zoneStampLayer, type ArSide, type LayerRect, type ZonePhotoLayer } from '../shared/src/index.js';
import { QA_PORTAL } from './e2eDispatch.js';
import { AREA_UPLOAD_PATH } from './e2eArea.js';

const OUT_DIR = process.env.E2E_OUT_DIR ?? '';
const API = `http://127.0.0.1:${Number(process.env.E2E_API_PORT) || 4003}/api`;
/** The AR frame's own size (`FrameShot.kt`: the long side at 1600). */
const FRAME = { width: 738, height: 1600 };
/** Zone 4 of the IAA of Aucallama (6b2aff8f…): 0,80 m², four sides. */
const ZONE: ZonePhotoLayer = { corners: [{ x: 0.36, y: 0.5 }, { x: 0.64, y: 0.48 }, { x: 0.68, y: 0.63 }, { x: 0.33, y: 0.66 }], texts: ['1 · 1,34 m', '2 · 1,11 m', '3 · 1,40 m', '4 · 1,08 m'], summary: 'Área 0,80 m² · Perímetro 4,93 m', coords: '−11,56312, −77,17024 · ±4 m', showMeasures: true, showCoords: true, aspect: FRAME.width / FRAME.height };
/** A region's mean brightness may move this much from the baseline (JPEG noise); a dark pill moves it by 40+. */
const SAME = 8;

async function sessionJwt(): Promise<{ jwt: string; chatId: string }> {
  const session = JSON.parse(readFileSync(path.join(OUT_DIR, 'session.json'), 'utf8')) as { credential: { deviceId: string; deviceSecret: string }; quotesChatId: string };
  const reply = await fetch(`${API}/auth/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(session.credential) });
  const body = (await reply.json()) as { jwt?: string; token?: string };
  const jwt = body.jwt ?? body.token;
  if (!jwt) throw new Error(`Sin sesión: ${reply.status}`);
  return { jwt, chatId: session.quotesChatId };
}

/** Grey asphalt with grain, the size of an AR frame. */
const asphalt = () => sharp({ create: { ...FRAME, channels: 3, background: '#5a5a5a', noise: { type: 'gaussian', mean: 95, sigma: 18 } } }).jpeg({ quality: 90 }).toBuffer();

async function send(photo: Buffer, stampFields: Record<string, string>, label: string, who: { jwt: string; chatId: string }): Promise<void> {
  const form = new FormData();
  form.append('target', `${QA_PORTAL}${AREA_UPLOAD_PATH}${label}`);
  form.append('fileField', 'file');
  form.append('fields', JSON.stringify({ captura: 'true' }));
  form.append('clientUploadId', `e2e-${label}`);
  form.append('chatId', who.chatId);
  Object.entries(stampFields).forEach(([name, value]) => form.append(name, value));
  form.append('file', new Blob([new Uint8Array(photo)], { type: 'image/jpeg' }), `zona-ar-${label}.jpg`);
  const reply = await fetch(`${API}/stamped-forward`, { method: 'POST', headers: { Authorization: `Bearer ${who.jwt}` }, body: form });
  if (reply.status >= 300) throw new Error(`${label}: ${reply.status} ${await reply.text()}`);
}

async function grey(bytes: Buffer) {
  const { data, info } = await sharp(bytes).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { info, mean: (box: LayerRect) => {
    let sum = 0;
    let count = 0;
    for (let y = Math.max(0, Math.round(box.y)); y < Math.min(info.height, Math.round(box.y + box.height)); y++) for (let x = Math.max(0, Math.round(box.x)); x < Math.min(info.width, Math.round(box.x + box.width)); x++) (sum += data[y * info.width + x]!, count++);
    return count ? sum / count : NaN;
  } };
}

const around = (p: { x: number; y: number }, r: number): LayerRect => ({ x: p.x - r, y: p.y - r, width: r * 2, height: r * 2 });

const landedFile = (name: string) => readdirSync(path.join(OUT_DIR, 'iaa')).find((one) => one.endsWith(`zona-ar-${name}.jpg`));

async function check(name: string, keep: LayerRect[], drawn: LayerRect[]): Promise<boolean> {
  const file = landedFile(name);
  const base = landedFile('base');
  if (!file || !base) return (console.log(`✗ ${name}: no llegó al boleto del IAA`), false);
  const [before, after] = await Promise.all([grey(readFileSync(path.join(OUT_DIR, 'iaa', base))), grey(readFileSync(path.join(OUT_DIR, 'iaa', file)))]);
  const moved = (box: LayerRect) => Math.abs(after.mean(box) - before.mean(box));
  const clean = keep.every((box) => moved(box) < SAME);
  const outline = drawn.every((box) => moved(box) >= SAME);
  console.log(`${clean && outline ? '✓' : '✗'} ${name}: ${after.info.width}×${after.info.height}, ${keep.length} lugares de píldora/panel sin tocar=${clean}${drawn.length ? `, contorno quemado=${outline}` : ''} → ${path.join(OUT_DIR, 'iaa', file)}`);
  return clean && outline;
}

async function main() {
  if (!OUT_DIR) throw new Error('Falta E2E_OUT_DIR: la carpeta de scripts/e2e-dali.ts.');
  const who = await sessionJwt();
  const photo = await asphalt();
  await send(photo, stampFieldsOf({ timemark: true, point: null, logo: false }), 'base', who);
  // APK 0.1.199+: the clean frame and the layer, as `ArZoneScreen` sends it.
  await send(photo, stampFieldsOf({ timemark: true, point: null, logo: false, zone: zoneStampLayer(ZONE) }), 'capa', who);
  // An APK older than the layer: each side's meters at its middle and the figures, as it sent them (fields `labels`, `panel`).
  const pixels = layerCornersOn(ZONE.corners, FRAME, { scale: 1, ox: 0, oy: 0 });
  const sides: ArSide[] = [1.34, 1.11, 1.4, 1.08].map((meters, index) => ({ index, arMeters: meters, meters, source: 'escala', flag: 'ok' }));
  const labels = arShotLabels(pixels.map((p) => ({ ...p, visible: true })), FRAME, sides);
  const panel = arShotPanel({ areaM2: 0.8, perimeterM: 4.93 });
  await send(photo, { ...stampFieldsOf({ timemark: true, point: null, logo: false }), labels: JSON.stringify(labels), panel: JSON.stringify(panel) }, 'apk-viejo', who);
  await new Promise((done) => setTimeout(done, 500));
  // Where the layer's pills and panel would sit, where the old APK's pills went, and the panel's top right corner.
  const pills = zoneBurnLabels(ZONE, FRAME).map((label) => label.box);
  const layerPanel = zonePanelBox(ZONE, FRAME)!;
  const oldPills = labels.map((label) => around({ x: label.x * FRAME.width, y: label.y * FRAME.height }, 14));
  const oldPanel = { x: FRAME.width * 0.6, y: 40, width: FRAME.width * 0.35, height: 90 };
  const corners = pixels.map((p) => around(p, 6));
  const ok = [await check('capa', [...pills, layerPanel], corners), await check('apk-viejo', [...oldPills, oldPanel], [])];
  console.log(ok.every(Boolean) ? 'E2E IAA: en verde' : 'E2E IAA: en rojo');
  process.exit(ok.every(Boolean) ? 0 : 1);
}

void main().catch((error: unknown) => (console.error(error), process.exit(1)));
