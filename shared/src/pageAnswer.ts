import type { CommandResponse, EphemeralAnswer, FileTap, OpenPage } from './botCommands.js';
import { viewableLinkOf } from './fileViewer.js';

/**
 * An action of the ⚡ whose answer is only a page of the app (agentes' `x-link`:
 * «Cubicar») opens it in one tap (José 16/12/2026): until then it left a card
 * with a button that opened it. PURE: the app and the web open what this says.
 */

/** Later than this after the tap the person is doing something else: the answer stays as a card. */
export const PAGE_TAP_FRESH_MS = 15_000;

const stillOpens = (page: OpenPage, now: number): boolean => !page.expiresAt || Date.parse(page.expiresAt) > now;

/**
 * The page an answer is: the one it says (`open`, still valid), or the link of a card with nothing
 * else in it to read or touch; a file is the viewer's (`tappedFile`).
 */
export function pageOnlyOf(response: CommandResponse | undefined, now = Date.now()): string | null {
  if (response?.open && !response.form) return stillOpens(response.open, now) ? response.open.url : null;
  const card = response?.card;
  if (!card?.link || response?.text || response?.form) return null;
  if (card.subtitle || card.detail || card.footer || card.fields?.length || card.blocks?.length || card.actions?.length) return null;
  return card.link.url.startsWith('https://') && !viewableLinkOf(card.link) ? card.link.url : null;
}

export function pageToOpen(answer: Pick<EphemeralAnswer, 'state' | 'response'>, tap: FileTap | undefined, now: number): string | null {
  if (!tap?.page || answer.state !== 'answered' || now - tap.at > PAGE_TAP_FRESH_MS) return null;
  return pageOnlyOf(answer.response, now);
}

/** A browser's tab opened on the tap itself, empty until the address comes: later, the browser would refuse it. `go`: false when the person closed it. */
export type PreparedPage = { go(url: string): boolean; close(): void };

/**
 * Opens the page of an action, never over another place than the one it was
 * asked from (`place`, empty once it closed). False: nothing opened, its card
 * stays with the link.
 */
export class PageOpener {
  place = '';
  onOpened: (() => void) | undefined;
  private prepared: PreparedPage | null = null;
  constructor(private readonly open: (url: string) => boolean | Promise<boolean>) {}

  /** For the action just tapped; an earlier one that was still waiting is closed. */
  prepare(page: PreparedPage | null): void {
    this.giveUp();
    this.prepared = page;
    if (page) setTimeout(() => this.prepared === page && this.giveUp(), PAGE_TAP_FRESH_MS);
  }

  /** Nothing came to open: its empty tab does not stay. */
  giveUp(): void {
    this.prepared?.close();
    this.prepared = null;
  }

  private go(url: string): boolean | Promise<boolean> {
    const page = this.prepared;
    this.prepared = null;
    return page ? page.go(url) : this.open(url);
  }

  async follow(answer: Pick<EphemeralAnswer, 'state' | 'response'> | null, tap: FileTap | undefined, askedFrom = this.place): Promise<boolean> {
    const page = answer && this.place && askedFrom === this.place ? pageToOpen(answer, tap, Date.now()) : null;
    if (!page && answer?.state !== 'pending') this.giveUp();
    if (!page || !(await this.go(page))) return false;
    this.onOpened?.();
    return true;
  }
}
