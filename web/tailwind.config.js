/**
 * Vivid Pulse for the web, light and dark (José, 21/10: the web had no dark
 * mode). No hex lives here: they come from `shared/tokens.json`, generated from
 * `shared/src/tokens.ts` (the only source, like the app). Each color is a CSS
 * variable in `rgb(… / alpha)`: `.dark` on `<html>` switches the palette and
 * the opacities (`bg-primary/10`) keep working.
 * After changing the tokens: `npm run emit-tokens` at the root.
 */
import { createRequire } from 'node:module';
import plugin from 'tailwindcss/plugin';
const require = createRequire(import.meta.url);
const { colors, radius, typography } = require('../shared/tokens.json');

/** Tailwind name → token name. */
const PALETTE = {
  primary: 'primary',
  'primary-container': 'primaryContainer',
  'primary-brand': 'brandPrimary',
  secondary: 'secondary',
  'secondary-brand': 'brandSecondary',
  background: 'background',
  surface: 'surfaceContainerLowest',
  'surface-variant': 'surfaceVariant',
  'on-surface': 'onSurface',
  'on-surface-variant': 'onSurfaceVariant',
  outline: 'outline',
  error: 'error',
  'on-primary': 'onPrimary',
  'chat-bg': 'chatBackground',
  list: 'listBackground',
  'en-linea': 'online',
  // Read checks (José, 22/10: in dark mode «read» looked like «delivered»): the app's blue, light and dark.
  'check-leido': 'readTick',
  // The app's bubble colors (José 25/11: dark mode like WhatsApp and Telegram, a full color on each side).
  'burbuja-propia': 'bubbleOwn',
  'on-burbuja-propia': 'onBubbleOwn',
  'burbuja-ajena': 'bubbleOther',
  'on-burbuja-ajena': 'onBubbleOther',
  warning: 'warning',
  'autor-1': 'author1',
  'autor-2': 'author2',
  'autor-3': 'author3',
  'autor-4': 'author4',
  'autor-5': 'author5',
  'autor-6': 'author6',
  // The tones of an avatar without a photo, the APK's (FL13); a channel wears one too (José 15/12).
  'avatar-1': 'avatar1',
  'avatar-2': 'avatar2',
  'avatar-3': 'avatar3',
  'avatar-4': 'avatar4',
  'avatar-5': 'avatar5',
  'avatar-6': 'avatar6',
  'on-avatar': 'onAvatar',
  // A panel that floats over a chat (stickers).
  sheet: 'sheet',
  // A call's own dark ground, the same in both modes (José 16/12): `callTile1` → `call-tile-1`.
  ...Object.fromEntries(Object.keys(colors.light).filter((token) => /^(call|onCall)/.test(token)).map((token) => [token.replace(/([A-Z]|\d+)/g, '-$1').toLowerCase(), token])),
  // The read tick over my own bubble.
  'check-leido-propio': 'readTickOwn',
  // The prototype's `--badge` (One UI, 16/12): filled round buttons and unread counts.
  badge: 'badge',
  'on-badge': 'onBadge',
};

const channels = (hex) => {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? [...value].map((digit) => digit + digit).join('') : value.slice(0, 6);
  return [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16)).join(' ');
};
const variablesOf = (palette) => Object.fromEntries(Object.entries(PALETTE).map(([name, token]) => [`--c-${name}`, channels(palette[token])]));
const color = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
/**
 * The plan viewer's two backgrounds (José 29/12, «Fondo»), the same in both themes: the dark one is the dark theme's
 * chat background and ink, the paper one the light theme's surface and ink; the accent is each theme's primary.
 */
const planVariables = () => ({
  '--plan-dark-paper': channels(colors.dark.chatBackground),
  '--plan-dark-ink': channels(colors.dark.onSurface),
  '--plan-dark-accent': channels(colors.dark.primary),
  '--plan-light-paper': channels(colors.light.surfaceContainerLowest),
  '--plan-light-ink': channels(colors.light.onSurface),
  '--plan-light-accent': channels(colors.light.primary),
});

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  // `.dark` goes on <html> from code (`ui/tema.ts`): without this, Tailwind drops the dark palette as unused.
  safelist: ['dark'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: color('primary'), container: color('primary-container'), brand: color('primary-brand') },
        secondary: { DEFAULT: color('secondary'), brand: color('secondary-brand') },
        ...Object.fromEntries(Object.keys(PALETTE).filter((name) => !name.startsWith('primary') && !name.startsWith('secondary')).map((name) => [name, color(name)])),
      },
      borderRadius: { lg: `${radius.lg}px`, xl: `${radius.xl}px`, card: `${radius.card}px`, thumb: `${radius.thumb}px` },
      fontFamily: { sans: [typography.fontFamily, 'system-ui', '-apple-system', 'sans-serif'] },
      // La barra del QR (W5): se vacía hasta el próximo token.
      keyframes: { vaciar: { from: { transform: 'scaleX(1)' }, to: { transform: 'scaleX(0)' } }, 'prompt-rise': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } }, 'prompt-sink': { to: { opacity: '0', transform: 'translateY(8px)' } } },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({ ':root': { ...variablesOf(colors.light), ...planVariables(), colorScheme: 'light' } });
      addBase({ 'html.dark': { ...variablesOf(colors.dark), colorScheme: 'dark' } });
    }),
  ],
};
