/**
 * Android's Back closes what is open on top instead of leaving the chat, as in the app (José 17/12:
 * from a thread it went out to the list). Everything open is a layer here, and the browser's history
 * holds as many entries with the same address as there are layers: `state.over` is how many are open
 * at that entry. Counting them, instead of giving each its own, lets a menu close and its dialog open
 * in the same tap without touching the history.
 */
type Layer = { close: () => void; turn: number };
/** `above`: how many entries there are from this chat down to the list it was opened from. */
type PageState = { over?: number; above?: number } | null;

const layers: Layer[] = [];
let settling: ReturnType<typeof setTimeout> | null = null;
/** We asked the browser to go back ourselves: what comes next closes nothing. */
let goingBack = false;
let listening = false;
/** An address asked for while the browser was still going back. */
let pending: (() => void) | null = null;
let turns = 0;

/** The address is about to change again: the one the browser just went back to is not a chat to show. */
export const isPassing = (): boolean => pending !== null;

const pageState = (): PageState => history.state as PageState;
const depthNow = (): number => pageState()?.over ?? 0;

/** Its place in the pile, taken while drawing: a screen goes under what it draws, though React runs its effect after theirs. */
export const nextTurn = (): number => (turns += 1);

/** A finger or the phone's gesture has Back; a computer keeps its own (a chat to the previous one). */
export const hasPhoneBack = (): boolean => window.matchMedia?.('(pointer: coarse)').matches === true;

/**
 * `steps`: how many Backs it takes to leave it (a folder inside a folder). Each has its entry from the
 * moment the finger opened it: Chrome skips the ones a page adds on its own after a Back.
 */
export function openLayer(close: () => void, steps = 1, turn = nextTurn()): () => void {
  if (!hasPhoneBack()) return () => undefined;
  listen();
  const layer = { close, turn };
  const over = layers.findIndex((one) => one.turn > turn);
  layers.splice(over < 0 ? layers.length : over, 0, ...Array<Layer>(steps).fill(layer));
  settleSoon();
  return () => {
    for (let at = layers.indexOf(layer); at >= 0; at = layers.indexOf(layer)) layers.splice(at, 1);
    settleSoon();
  };
}

/** A moment later: an effect React runs twice, or one layer taking the place of another, changes nothing. */
function settleSoon(waitMs = 0): void {
  if (settling) clearTimeout(settling);
  settling = setTimeout(() => {
    settling = null;
    // The page may be gone by then (a tab closing, a test's window).
    if (typeof history !== 'undefined') settle();
  }, waitMs);
}
/** After a Back, the time to take off the screen what it closed. One still open went back a step (a form's page) and gets its entry again. */
const CLOSING_MS = 120;

function settle(): void {
  if (goingBack) return;
  const depth = depthNow();
  if (layers.length < depth) {
    goingBack = true;
    history.go(layers.length - depth);
  }
  for (let next = depth + 1; next <= layers.length; next += 1) history.pushState({ ...pageState(), over: next }, '', location.href);
}

function onPop(): void {
  if (!goingBack) {
    // From the top down: the dialog before the thread it was opened from.
    for (const layer of layers.slice(depthNow()).reverse()) layer.close();
  }
  settleSoon(goingBack ? 0 : CLOSING_MS);
  goingBack = false;
  const go = pending;
  pending = null;
  go?.();
}

function listen(): void {
  if (listening) return;
  listening = true;
  // The page was reloaded with something open: nothing is open now.
  if (depthNow() > 0) history.replaceState({ ...pageState(), over: 0 }, '', location.href);
  window.addEventListener('popstate', onPop);
}

/**
 * Going to another chat. From a layer (a person of the directory to their chat) it takes the layer's
 * entry, so Back does not pass by it. `fromList`: the list is what was on screen.
 */
export function goToChat(path: string, fromList: boolean): void {
  if (!hasPhoneBack()) return history.pushState(null, '', path);
  listen();
  if (goingBack) {
    pending = () => {
      goToChat(path, fromList);
      window.dispatchEvent(new PopStateEvent('popstate'));
    };
    return;
  }
  const depth = depthNow();
  const under = fromList ? 0 : pageState()?.above;
  const state = under === undefined ? null : { above: under + Math.max(depth, 1) };
  if (depth > 0) history.replaceState(state, '', path);
  else history.pushState(state, '', path);
}

/** The chat's own arrow does what Back does: the list it came from, not one more list over the chat, from which Back would open it again. */
export function goToList(path: string): void {
  if (!hasPhoneBack()) return history.pushState(null, '', path);
  listen();
  const above = pageState()?.above;
  if (above === undefined || goingBack) return history.replaceState(null, '', path);
  goingBack = true;
  history.go(-(above + depthNow()));
}

/** A chat opened by a notice or a link has no list under it: it gets one, so Back goes there as in the app. */
export function putListUnder(listPath: string): void {
  if (!hasPhoneBack() || pageState()?.above !== undefined) return;
  const chat = location.pathname + location.search;
  history.replaceState(null, '', listPath);
  history.pushState({ above: 1 }, '', chat);
}
