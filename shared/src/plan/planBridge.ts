/**
 * What the APK and the plan viewer's page inside its WebView tell each other (José 29/12). The page draws everything
 * and never reaches the network; the APK brings the model, the theme and the phone's margins, and does what needs the
 * phone: «Atrás», download, open with another app, convert to PDF. Every message is JSON and is checked on arrival:
 * anything else is dropped. PURE.
 */
export type PlanHeader = { name: string; meta: string; viewOnly: boolean };
export type PlanTheme = { dark: boolean; top: number; bottom: number };
export type PlanLoadState = { state: 'loading'; message: string } | { state: 'failed'; message: string; canRetry: boolean } | { state: 'empty'; message: string };

/** From the APK to the page. `chunk` carries a piece of the model's JSON; `model` says it is all there. */
export type PlanHostMessage =
  | { type: 'header'; header: PlanHeader }
  | { type: 'theme'; theme: PlanTheme }
  | { type: 'load'; load: PlanLoadState }
  | { type: 'chunk'; text: string }
  | { type: 'model' }
  | { type: 'toast'; text: string; busy: boolean }
  | { type: 'back' };

/** From the page to the APK. */
export type PlanPageMessage = { type: 'ready' } | { type: 'close' } | { type: 'convert' } | { type: 'download' } | { type: 'outside' } | { type: 'retry' } | { type: 'shown' };

const PAGE_TYPES = new Set(['ready', 'close', 'convert', 'download', 'outside', 'retry', 'shown']);
/** A piece of the model the APK injects at a time (characters): big enough to be quick, small enough for Android. */
export const PLAN_CHUNK_CHARS = 256 * 1024;

type Loose = Record<string, unknown>;
const parsed = (raw: string): Loose | null => {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Loose) : null;
  } catch {
    return null;
  }
};

/** What the page said, checked; null for anything it would not say. */
export function planPageMessageOf(raw: string): PlanPageMessage | null {
  const message = parsed(raw);
  return message && typeof message.type === 'string' && PAGE_TYPES.has(message.type) ? ({ type: message.type } as PlanPageMessage) : null;
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function headerOf(value: unknown): PlanHeader | null {
  const header = value as Loose | null;
  return header && isText(header.name) && isText(header.meta) && typeof header.viewOnly === 'boolean' ? { name: header.name, meta: header.meta, viewOnly: header.viewOnly } : null;
}

function themeOf(value: unknown): PlanTheme | null {
  const theme = value as Loose | null;
  return theme && typeof theme.dark === 'boolean' && isNumber(theme.top) && isNumber(theme.bottom) ? { dark: theme.dark, top: theme.top, bottom: theme.bottom } : null;
}

function loadOf(value: unknown): PlanLoadState | null {
  const load = value as Loose | null;
  if (!load || !isText(load.message)) return null;
  if (load.state === 'loading' || load.state === 'empty') return { state: load.state, message: load.message };
  return load.state === 'failed' ? { state: 'failed', message: load.message, canRetry: load.canRetry === true } : null;
}

/** What the APK said, checked on the page's side. */
export function planHostMessageOf(raw: string): PlanHostMessage | null {
  const message = parsed(raw);
  if (!message) return null;
  switch (message.type) {
    case 'header': {
      const header = headerOf(message.header);
      return header ? { type: 'header', header } : null;
    }
    case 'theme': {
      const theme = themeOf(message.theme);
      return theme ? { type: 'theme', theme } : null;
    }
    case 'load': {
      const load = loadOf(message.load);
      return load ? { type: 'load', load } : null;
    }
    case 'chunk':
      return isText(message.text) ? { type: 'chunk', text: message.text } : null;
    case 'toast':
      return isText(message.text) ? { type: 'toast', text: message.text, busy: message.busy === true } : null;
    case 'model':
    case 'back':
      return { type: message.type };
    default:
      return null;
  }
}

/** The model's JSON cut into the pieces the APK injects, in order. */
export function planChunksOf(json: string, size = PLAN_CHUNK_CHARS): string[] {
  const chunks: string[] = [];
  for (let at = 0; at < json.length; at += size) chunks.push(json.slice(at, at + size));
  return chunks;
}

/** The script the APK injects to hand the page one message (`window.obrixPlan.receive`). */
export const planInjection = (message: PlanHostMessage): string => `window.obrixPlan&&window.obrixPlan.receive(${JSON.stringify(JSON.stringify(message))});true;`;
