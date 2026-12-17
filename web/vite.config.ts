import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { bootMark } from '../shared/src/markMotion';
import { vividPulse } from '../shared/src/tokens';

/**
 * El dev server hace de proxy a Express: así el navegador ve UN solo origen y
 * no hay CORS ni cookies de terceros que resolver — que es exactamente cómo va
 * a correr en producción, donde Express sirve el bundle.
 */
/**
 * The version the web shows in Ajustes (José, 21/10): the product's version
 * (the app's `app.json`), the commit and when it was built.
 */
function webBuild(): { version: string; commit: string; builtAt: string } {
  return { version: productVersion(), commit: shortCommit(), builtAt: new Date().toISOString() };
}

/** The build never fails over it: a release tree without `app/` says «dev». */
function productVersion(): string {
  try {
    const appJson = JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url), 'utf8')) as { expo?: { version?: string } };
    return appJson.expo?.version ?? 'dev';
  } catch {
    return 'dev';
  }
}

/**
 * The short commit. Torre builds from `git archive` (no `.git`) in a release
 * folder named `20261021-210455-a236fc2`: its suffix is the commit. Neither
 * one, the label goes without it.
 */
function shortCommit(): string {
  const repoDir = fileURLToPath(new URL('..', import.meta.url));
  try {
    return execSync('git rev-parse --short HEAD', { cwd: repoDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return /^\d{8}-\d{6}-([0-9a-f]{7,})$/.exec(basename(repoDir.replace(/\/$/, '')))?.[1] ?? '';
  }
}

/** The color of the phone's bars before any script runs: the background of each mode, from the tokens. */
function themeColors(): Plugin {
  const { colors } = JSON.parse(readFileSync(new URL('../shared/tokens.json', import.meta.url), 'utf8')) as { colors: Record<'light' | 'dark', { background: string }> };
  return {
    name: 'theme-colors',
    transformIndexHtml: (html) => html.replace('%THEME_COLOR_LIGHT%', colors.light.background).replace('%THEME_COLOR_DARK%', colors.dark.background),
  };
}

/** The mark moving in the page itself while the script is on its way (José 17/12). */
function bootScreen(): Plugin {
  const boot = bootMark({ light: vividPulse.colors.light.background, dark: vividPulse.colors.dark.background });
  // After Vite's own steps: they would take the style out to a file that arrives late.
  return { name: 'boot-screen', transformIndexHtml: { order: 'post', handler: (html) => ({ html: html.replace('%BOOT_MARK%', boot.html), tags: [{ tag: 'style', children: boot.css, injectTo: 'head' }] }) } };
}

/** The Express the dev server proxies to; another port when 4003 is taken (`LILACHAT_API_PORT=4033`). */
const API_TARGET = `http://127.0.0.1:${process.env.LILACHAT_API_PORT || 4003}`;

export default defineConfig({
  plugins: [react(), themeColors(), bootScreen()],
  define: { __WEB_VERSION__: JSON.stringify(webBuild()) },
  resolve: {
    alias: {
      // Al FUENTE, no al `dist`.
      //
      // Sin esto, `tsc` resuelve `@lilachat/shared` por el `paths` del
      // tsconfig —que apunta a `src`— y Vite por node_modules —que apunta al
      // `dist` compilado—. Las dos vistas discrepan apenas se agrega algo a
      // shared sin recompilar: el typecheck pasa y el navegador tira «does not
      // provide an export named X». Pasó con `mergeIncoming`.
      '@lilachat/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
    },
  },
  server: {
    port: 4004,
    proxy: {
      '/api': API_TARGET,
      '/socket.io': { target: API_TARGET, ws: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Las librerías en piezas propias (W2): cambian poco, así que el
        // navegador las guarda entre versiones y cada deploy baja solo la app.
        // Los íconos NO van acá: forzarlos en una pieza mete los 1500 de lucide.
        // ONE piece on purpose: with three, `datos` took React from `interfaz`
        // and `interfaz` a helper from `datos`, and the web loaded blank (05/11).
        manualChunks: {
          vendor: ['react', 'react-dom/client', 'dexie', 'dexie-react-hooks', 'socket.io-client', '@radix-ui/react-dropdown-menu', '@tanstack/react-virtual'],
        },
      },
    },
  },
  test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.ts', testTimeout: 30_000, hookTimeout: 30_000 },
});
