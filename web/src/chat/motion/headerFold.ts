import { headerFoldLook, headerFoldProgress } from '@lilachat/shared';

/**
 * The chat header folds on the web as in the app (CHAT-MOTION b): the list says
 * how far it is from the newest message and the look of `headerFoldLook` goes
 * to CSS variables on the conversation, which `.motion-fold-*` (index.css)
 * read. Written straight to the element: a scroll never draws React again.
 */
const FOLD_ROOT = '[data-chat-fold]';

/** The variables at a fold progress: 0 open, 1 folded. PURE. */
export function foldVariables(progress: number): Record<string, string> {
  const look = headerFoldLook(progress);
  return {
    '--fold-line-opacity': String(look.subtitleOpacity),
    '--fold-line-shift': `${look.subtitleShiftDp}px`,
    '--fold-title-scale': String(look.titleScale),
    '--fold-title-shift': `${look.titleShiftDp}px`,
    '--fold-picture-scale': String(look.pictureScale),
    '--fold-divider': String(look.dividerOpacity),
  };
}

const lastFold = new WeakMap<HTMLElement, number>();

function writeFold(list: HTMLElement, progress: number): void {
  const root = list.closest<HTMLElement>(FOLD_ROOT);
  if (!root || (lastFold.get(root) ?? 0) === progress) return;
  lastFold.set(root, progress);
  for (const [name, value] of Object.entries(foldVariables(progress))) root.style.setProperty(name, value);
}

/** On every scroll of the conversation. */
export function foldHeaderTo(list: HTMLElement): void {
  writeFold(list, headerFoldProgress(list.scrollHeight - list.scrollTop - list.clientHeight));
}

/** The list leaves (another chat, another tab of the client): the header opens whole. */
export function openHeader(root: HTMLElement | null): void {
  if (root) writeFold(root, 0);
}

export const foldRootOf = (list: HTMLElement | null): HTMLElement | null => list?.closest<HTMLElement>(FOLD_ROOT) ?? null;
