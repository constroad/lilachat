import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import tailwindConfig from './tailwind.config.js';

/**
 * The APK's plan viewer page (José 29/12): the web's `PlanViewer` built alone into `dist-plan/`, which
 * `scripts/build-plan-page.mjs` folds into one HTML string for the APK (`app/src/chat/plan/generated/`). Its CSS
 * holds only the classes the viewer uses, and `@lilachat/shared` is only its plan part (`shared/src/plan/index.ts`).
 */
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@lilachat/shared': fileURLToPath(new URL('../shared/src/plan/index.ts', import.meta.url)) } },
  publicDir: false,
  css: { postcss: { plugins: [tailwindcss({ ...tailwindConfig, content: ['./src/plan/**/*.{ts,tsx}'] }), autoprefixer()] } },
  build: {
    outDir: 'dist-plan',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { input: fileURLToPath(new URL('./plan-viewer.html', import.meta.url)), output: { inlineDynamicImports: true } },
  },
});
