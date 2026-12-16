import type { CommandResponse, EphemeralAnswer, FileTap } from './botCommands.js';
import { viewableLinkOf } from './fileViewer.js';

/**
 * An action of the ⚡ whose answer is only a page of the app (agentes' `x-link`:
 * «Cubicar») opens it in one tap (José 16/12/2026): until then it left a card
 * with a button that opened it. PURE: the app and the web open what this says.
 */

/** Later than this after the tap the person is doing something else: the answer stays as a card. */
export const PAGE_TAP_FRESH_MS = 15_000;

/** The page an answer is, when there is nothing else in it to read or touch; a file is the viewer's (`tappedFile`). */
export function pageOnlyOf(response: CommandResponse | undefined): string | null {
  const card = response?.card;
  if (!card?.link || response?.text || response?.form) return null;
  if (card.subtitle || card.detail || card.footer || card.fields?.length || card.blocks?.length || card.actions?.length) return null;
  return card.link.url.startsWith('https://') && !viewableLinkOf(card.link) ? card.link.url : null;
}

export function pageToOpen(answer: Pick<EphemeralAnswer, 'state' | 'response'>, tap: FileTap | undefined, now: number): string | null {
  if (!tap?.page || answer.state !== 'answered' || now - tap.at > PAGE_TAP_FRESH_MS) return null;
  return pageOnlyOf(answer.response);
}

/**
 * Opens the page of an action, never over another place than the one it was
 * asked from (`place`, empty once it closed). False: nothing opened, its card
 * stays with the link.
 */
export class PageOpener {
  place = '';
  onOpened: (() => void) | undefined;
  constructor(private readonly open: (url: string) => boolean | Promise<boolean>) {}

  async follow(answer: Pick<EphemeralAnswer, 'state' | 'response'> | null, tap: FileTap | undefined, askedFrom = this.place): Promise<boolean> {
    const page = answer && this.place && askedFrom === this.place ? pageToOpen(answer, tap, Date.now()) : null;
    if (!page || !(await this.open(page))) return false;
    this.onOpened?.();
    return true;
  }
}
