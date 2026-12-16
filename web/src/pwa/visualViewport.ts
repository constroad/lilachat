/** Less than this is a browser bar coming and going, not a keyboard. */
const KEYBOARD_MIN_PX = 120;
/** A shorter «keyboard» is a toolbar (a stylus, a physical keyboard): the emoji panel does not take its height, as in the app. */
const PANEL_MIN_KEYBOARD_PX = 200;
const NO_ZOOM_MAX_SCALE = 1.01;
/** A keyboard that slides in passes through every height: only the one it rests at is remembered. */
const REST_MS = 250;
const KEYBOARD_HEIGHT_KEY = 'lilachat.teclado.alto';

type Viewport = Pick<VisualViewport, 'height' | 'scale'>;
type ViewportState = { height: number; keyboardOpen: boolean; keyboard: number };

/** `null` under a pinch zoom: the viewport shrinks too and the app must stay as it is. */
export function viewportState(viewport: Viewport, layoutHeight: number): ViewportState | null {
  if (viewport.scale > NO_ZOOM_MAX_SCALE) return null;
  const covered = Math.round(layoutHeight - viewport.height);
  const keyboardOpen = covered > KEYBOARD_MIN_PX;
  return { height: Math.round(viewport.height), keyboardOpen, keyboard: keyboardOpen ? covered : 0 };
}

const openings = new Set<() => void>();
/** Tells each time a keyboard comes up. Returns the unsubscribe. */
export function onKeyboardOpen(listener: () => void): () => void {
  openings.add(listener);
  return () => void openings.delete(listener);
}

/**
 * The keyboard in a phone's browser (spec §3.3, the worst failure for a chat):
 * Safari shrinks `visualViewport` and leaves the layout as it was, so the
 * composer stays under the keyboard. The app's height follows it through
 * `--app-height`; `data-keyboard` drops the home bar's padding meanwhile.
 *
 * `--keyboard-now` is what the keyboard covers, written in the same step, and
 * `--keyboard-last` the height it last rested at: with both, the emoji panel
 * takes the keyboard's place without moving the writing bar (`.emoji-dock`).
 */
export function followVisualViewport(): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => undefined;
  const root = document.documentElement;
  const remembered = readKeyboardHeight();
  if (remembered) root.style.setProperty('--keyboard-last', `${remembered}px`);
  let rest: ReturnType<typeof setTimeout> | undefined;
  let wasOpen = false;
  const apply = () => {
    const state = viewportState(viewport, window.innerHeight);
    if (!state) return;
    root.style.setProperty('--app-height', `${state.height}px`);
    root.style.setProperty('--keyboard-now', `${state.keyboard}px`);
    root.toggleAttribute('data-keyboard', state.keyboardOpen);
    if (window.scrollY !== 0) window.scrollTo(0, 0);
    clearTimeout(rest);
    if (state.keyboard >= PANEL_MIN_KEYBOARD_PX) rest = setTimeout(() => rememberKeyboardHeight(root, state.keyboard), REST_MS);
    if (state.keyboardOpen && !wasOpen) openings.forEach((listener) => listener());
    wasOpen = state.keyboardOpen;
  };
  viewport.addEventListener('resize', apply);
  viewport.addEventListener('scroll', apply);
  apply();
  return () => {
    clearTimeout(rest);
    viewport.removeEventListener('resize', apply);
    viewport.removeEventListener('scroll', apply);
  };
}

function rememberKeyboardHeight(root: HTMLElement, height: number): void {
  root.style.setProperty('--keyboard-last', `${height}px`);
  try {
    window.localStorage.setItem(KEYBOARD_HEIGHT_KEY, String(height));
  } catch {
    // Private mode: it is remembered until the page closes.
  }
}

function readKeyboardHeight(): number | null {
  try {
    const saved = Number(window.localStorage.getItem(KEYBOARD_HEIGHT_KEY));
    return saved >= PANEL_MIN_KEYBOARD_PX ? saved : null;
  } catch {
    return null;
  }
}
