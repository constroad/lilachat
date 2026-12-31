/**
 * The web/PWA with no connection, from the chats to the work map (José 31/12). Against the harness, which serves the
 * BUILT web with its service worker (`npm run build --workspace=web` first, then the harness: the server reads
 * `index.html` once when it starts):
 *
 *   E2E_API_PORT=4153 E2E_HOOK_PORT=4163 E2E_PLANTA=1 E2E_PLANTA_MAP=<folder outside the repo> npx tsx scripts/e2e-dali.ts
 *   node scripts/e2e-web-offline-map.mjs
 *
 * Online: the harness session, the «Dali · Constroad QA» space, the client's channel, «Servicios», the service, «Mapa»
 * and «Bajar mapa para usar sin señal». Then every tab closed, the browser offline, and a new tab opens the app cold
 * and walks the same path: the service must say «Sin conexión · datos guardados» and the map must be drawn.
 * Screenshots in OUT. The repo has no Playwright: PW_CORE names a folder whose node_modules has playwright-core (the
 * Playwright MCP's), CHROME a Chrome binary. Headless Chrome gets WebGL only from the Mac's GPU (`--use-angle=metal`).
 */
import { mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PW_CORE = process.env.PW_CORE ?? `${process.env.HOME}/.npm/_npx/9833c18b2d85bc59/`;
const CHROME = process.env.CHROME ?? `${process.env.HOME}/.cache/puppeteer/chrome/mac_arm-121.0.6167.85/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const BASE = process.env.BASE ?? `http://localhost:${process.env.E2E_API_PORT ?? 4153}`;
const SESSION_URL = `http://127.0.0.1:${process.env.E2E_HOOK_PORT ?? 4163}/session`;
const OUT = process.env.OUT ?? path.join(tmpdir(), 'lilachat-e2e-web-offline');
const CLIENT = 'CORPORACIÓN QA-PLANTA';
const SERVICE = '64b7f0c2a1b2c3d4e5f60a18';
const { chromium } = createRequire(path.join(PW_CORE, 'node_modules/'))('playwright-core');

const log = (...args) => console.log(new Date().toISOString().slice(11, 19), ...args);
let step = 'start';
const at = (name) => { step = name; log('→', name); };

async function walkToMap(page, tag) {
  at(`${tag}-chats`);
  const switcher = page.getByRole('button', { name: 'Cambiar de espacio' });
  await switcher.waitFor({ timeout: 30000 });
  const welcome = page.getByRole('button', { name: 'Entendido' });
  if (await welcome.isVisible().catch(() => false)) await welcome.click();
  if (!(await switcher.innerText()).includes('Dali')) {
    await switcher.click();
    await page.getByRole('dialog').getByText('Dali · Constroad QA').first().click({ timeout: 15000 });
  }
  await page.getByText(CLIENT).first().waitFor({ timeout: 30000 });
  // The client sits in «Clientes» with its services, also with no connection (not as a padlocked channel).
  await page.getByText(/servicio en curso/).first().waitFor({ timeout: 15000 });
  await page.screenshot({ path: `${OUT}/${tag}-1-chats.png` });
  at(`${tag}-channel`);
  await page.getByText(CLIENT).first().click();
  await page.getByTestId('pestana-canal-services').click({ timeout: 30000 });
  await page.getByTestId(`abrir-servicio-${SERVICE}`).waitFor({ timeout: 30000 });
  await page.screenshot({ path: `${OUT}/${tag}-2-servicios.png` });
  at(`${tag}-service`);
  await page.getByTestId(`abrir-servicio-${SERVICE}`).click();
  await page.getByTestId('pestana-detalle-map').waitFor({ timeout: 30000 });
  // With no connection the service is the copy the browser kept, and it says so over its first tab.
  if (tag === 'off') await page.getByText(/Sin conexión · datos guardados el/).first().waitFor({ timeout: 15000 });
  await page.screenshot({ path: `${OUT}/${tag}-3-servicio.png` });
  at(`${tag}-map`);
  await page.getByTestId('pestana-detalle-map').click();
  await page.getByTestId('mapa-mas').waitFor({ timeout: 60000 });
  // The base map's tiles and the tramos take a few seconds to draw.
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/${tag}-4-mapa.png` });
}

async function keepBaseMap(page) {
  at('download');
  await page.getByTestId('mapa-mas').click();
  await page.getByTestId('mapa-sin-senal').click({ timeout: 15000 });
  await page.getByTestId('mapa-sin-senal-bajar').click({ timeout: 15000 });
  await page.getByText('Listo para usar sin señal').first().waitFor({ timeout: 180000 });
  log('sheet:', (await page.getByTestId('mapa-sin-senal-hoja').innerText()).replace(/\s+/g, ' '));
  await page.screenshot({ path: `${OUT}/on-5-mapa-bajado.png` });
  await page.getByTestId('mapa-sin-senal-cerrar').click();
}

async function checkOffline(page) {
  at('off-check');
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const problems = [
    text.includes('Sin conexión') ? null : 'no «Sin conexión» banner',
    text.includes('Algo falló') ? 'the app failed to render' : null,
    (await page.locator('canvas.maplibregl-canvas').count()) ? null : 'no map drawn',
  ].filter(Boolean);
  if (problems.length) throw new Error(problems.join('; '));
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const launch = () => chromium.launchPersistentContext(path.join(OUT, 'profile'), { executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'], viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'allow' });

/** Chrome 121 headless sometimes dies on the first load of a fresh profile (SIGTRAP): up to three launches. */
async function signedIn() {
  for (let attempt = 1; ; attempt++) {
    const opened = await launch();
    const tab = opened.pages()[0] ?? (await opened.newPage());
    try {
      at('session');
      await tab.goto(BASE);
      const session = await (await fetch(SESSION_URL)).json();
      await tab.evaluate((s) => {
        localStorage.setItem('lilachat.perfil', JSON.stringify(s.perfil));
        localStorage.setItem('lilachat.credential', JSON.stringify(s.credential));
      }, session);
      await tab.goto(BASE);
      return { context: opened, page: tab };
    } catch (error) {
      await opened.close().catch(() => undefined);
      rmSync(path.join(OUT, 'profile'), { recursive: true, force: true });
      if (attempt === 3) throw error;
      log('the browser died on its first load; again');
    }
  }
}

const { context, page: first } = await signedIn();
let page = first;
try {
  await walkToMap(page, 'on');
  await keepBaseMap(page);
  at('off-open');
  await page.close();
  await context.setOffline(true);
  page = await context.newPage();
  await page.goto(BASE);
  if (await page.evaluate(() => fetch('/api/health').then(() => true, () => false))) throw new Error('the page still reaches the server');
  await walkToMap(page, 'off');
  await checkOffline(page);
  log(`ok: the whole way with no connection; screenshots in ${OUT}`);
} catch (error) {
  log('FAIL at', step, String(error).replace(/\s+/g, ' ').slice(0, 600));
  await page.screenshot({ path: `${OUT}/fail-${step}.png` }).catch(() => undefined);
  process.exitCode = 1;
}
await context.close().catch(() => undefined);
