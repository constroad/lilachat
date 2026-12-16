import { answerTextShown, type CommandResponse, type EphemeralAnswer } from './botCommands.js';
import { viewableLinkOf, type ViewableFile } from './fileViewer.js';

/**
 * A card's button whose answer is only a file opens it in one tap (José
 * 16/12/2026: «Ver PDF» of a quote opened a panel below, and only a second
 * tap there opened the PDF). PURE: both viewers follow `tappedFileOf`.
 */

/** A button that promised no file opens one by itself only this soon after the tap; later it would land over something else. */
export const FILE_TAP_FRESH_MS = 15_000;

/** The button's own words say it opens a PDF («Ver PDF»): the viewer can open before the answer. */
export const promisesPdf = (label: string | undefined): boolean => /\bpdf\b/i.test(label ?? '');

/** The file an answer is, when there is nothing else in it to read or touch; null otherwise. */
export function fileOnlyOf(response: CommandResponse | undefined): ViewableFile | null {
  const card = response?.card;
  if (!card || response.form || answerTextShown(response)) return null;
  if (card.blocks?.length || card.fields?.length || card.actions?.length || card.detail) return null;
  const file = viewableLinkOf(card.link);
  return file ? { ...file, name: card.title } : null;
}

export type TappedFile = { kind: 'waiting'; commandId: string; at: number } | { kind: 'file'; commandId: string; at: number; file: ViewableFile };

function tappedFileIn(answer: EphemeralAnswer, now: number, closedAt: number | null): TappedFile | null {
  const tap = answer.fileTap;
  // `closedAt`: the tap whose viewer the person closed before its file came.
  if (!tap || tap.at === closedAt) return null;
  if (answer.state === 'pending') return tap.promised ? { kind: 'waiting', commandId: answer.commandId, at: tap.at } : null;
  const file = answer.state === 'answered' ? fileOnlyOf(answer.response) : null;
  if (!file || (!tap.promised && now - tap.at > FILE_TAP_FRESH_MS)) return null;
  return { kind: 'file', commandId: answer.commandId, at: tap.at, file };
}

/** What the viewer shows for the last tap: waiting for its PDF, the file, or nothing (the panel answers as always). */
export function tappedFileOf(answers: readonly EphemeralAnswer[], now: number, closedAt: number | null = null): TappedFile | null {
  const last = answers.filter((answer) => answer.fileTap).at(-1);
  return last ? tappedFileIn(last, now, closedAt) : null;
}

/** The panel's answers: all but the one the viewer is showing. */
export function withoutTappedFile(answers: readonly EphemeralAnswer[], now: number, closedAt: number | null = null): EphemeralAnswer[] {
  const shown = tappedFileOf(answers, now, closedAt);
  return shown ? answers.filter((answer) => answer.commandId !== shown.commandId) : [...answers];
}

/** The viewer of the app or of the web, as `useFileViewer` and `usePortalFileViewer` give it. */
export type TappedFileViewer = { open: (file: ViewableFile) => void; awaitPdf: (pdf: { name: string; onClose: () => void } | null) => void };

/** The name the viewer shows until the answer brings the file's own. */
const PDF_NAME = 'PDF';

/** Changes only when the viewer has something new to do: an answer that changes id keeps its tap's step. */
export const tappedFileStep = (tapped: TappedFile | null): string => (tapped ? `${tapped.kind}:${tapped.at}` : '');

/** Puts the viewer where the tap is. A shown file leaves the answers: closing the viewer leaves nothing behind. */
export function followTappedFile(tapped: TappedFile | null, viewer: TappedFileViewer, onDismiss: (commandId: string) => void, onClosed: (at: number) => void): void {
  if (!tapped) return viewer.awaitPdf(null);
  if (tapped.kind === 'waiting') return viewer.awaitPdf({ name: PDF_NAME, onClose: () => onClosed(tapped.at) });
  viewer.open(tapped.file);
  onDismiss(tapped.commandId);
}
