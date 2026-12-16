import { describe, expect, it, vi } from 'vitest';
import { replaceAnswer, withNotice, type CommandNotice, type CommandResponse, type EphemeralAnswer } from './botCommands';
import type { BotCard } from './bots';
import { fileOnlyOf, FILE_TAP_FRESH_MS, followTappedFile, promisesPdf, tappedFileOf, tappedFileStep, withoutTappedFile } from './tappedFile';

const PDF = 'https://portal.constroad.com/api/public/quote-pdf/64a3?token=x';
const quote: BotCard = { title: 'COT-2026-0265 · Globofast', fields: [], url: PDF, link: { label: 'Abrir PDF', url: PDF, style: 'button', mime: 'application/pdf' } };
const said = (response: Partial<CommandResponse>): CommandResponse => ({ responseType: 'ephemeral', ...response }) as CommandResponse;
const NOW = 1_000_000;
const answer = (over: Partial<EphemeralAnswer> = {}): EphemeralAnswer => ({ commandId: 'c1', appName: 'Lila', command: 'cotizacion', state: 'pending', fileTap: { at: NOW, promised: true }, ...over });

/** José 16/12/2026: «Ver PDF» opened a panel below and only a second tap opened the PDF. */
describe('fileOnlyOf (an answer that is nothing but a file)', () => {
  it('a ready quote is its PDF, under the card\'s title', () => {
    expect(fileOnlyOf(said({ card: quote }))).toEqual({ url: PDF, name: 'COT-2026-0265 · Globofast', mime: 'application/pdf' });
  });

  it('the backup text of a card with a link does not count as text', () => {
    expect(fileOnlyOf(said({ text: `Informe listo\n${PDF}`, card: quote }))).not.toBeNull();
  });

  it('anything else to read or touch is no file: text, blocks, fields, buttons, a detail, a form', () => {
    expect(fileOnlyOf(said({ text: 'La cotización se está preparando.' }))).toBeNull();
    expect(fileOnlyOf(said({ card: { title: 'Hay varias', fields: [], blocks: [{ type: 'rows', rows: [] }] } as unknown as BotCard }))).toBeNull();
    expect(fileOnlyOf(said({ card: { ...quote, blocks: [{ type: 'text', text: 'Tiene montos' }] } as BotCard }))).toBeNull();
    expect(fileOnlyOf(said({ card: { ...quote, fields: [{ label: 'Total', value: 'S/ 10' }] } }))).toBeNull();
    expect(fileOnlyOf(said({ card: { ...quote, actions: [{ id: 'a', label: 'Publicar', style: 'primary' }] } as BotCard }))).toBeNull();
    expect(fileOnlyOf(said({ card: { ...quote, detail: { title: 'Detalle', blocks: [] } } }))).toBeNull();
    expect(fileOnlyOf(undefined)).toBeNull();
  });

  it('a page is not a file', () => {
    expect(fileOnlyOf(said({ card: { title: 'Consumo', fields: [], link: { label: 'Ver PDF', url: 'https://portal.constroad.com/consumo' } } }))).toBeNull();
  });
});

describe('promisesPdf (the button says it opens a PDF)', () => {
  it('reads the word, not a piece of another', () => {
    expect(['Ver PDF', 'Abrir pdf', 'PDF 2'].map(promisesPdf)).toEqual([true, true, true]);
    expect(['Completar gasto', 'Ver tabla', 'Pdfs', undefined].map(promisesPdf)).toEqual([false, false, false, false]);
  });
});

describe('tappedFileOf (what the viewer does with the answers)', () => {
  it('a button that promised a PDF opens the viewer at once, waiting', () => {
    expect(tappedFileOf([answer()], NOW)).toEqual({ kind: 'waiting', commandId: 'c1', at: NOW });
  });

  it('its file opens when it arrives, however long the bot took', () => {
    const ready = answer({ state: 'answered', response: said({ card: quote }) });
    expect(tappedFileOf([ready], NOW + 40_000)).toMatchObject({ kind: 'file', commandId: 'c1', file: { url: PDF } });
  });

  it('an answer that is no file shows as always: a refusal, «se está preparando», several quotes', () => {
    expect(tappedFileOf([answer({ state: 'answered', response: said({ text: 'No tienes permiso.' }) })], NOW)).toBeNull();
    expect(tappedFileOf([answer({ state: 'failed', message: 'No respondió.' })], NOW)).toBeNull();
  });

  it('a button that promised nothing waits in the panel; its file opens only right after the tap', () => {
    const quiet = { at: NOW, promised: false };
    expect(tappedFileOf([answer({ fileTap: quiet })], NOW)).toBeNull();
    const ready = answer({ fileTap: quiet, state: 'answered', response: said({ card: quote }) });
    expect(tappedFileOf([ready], NOW + FILE_TAP_FRESH_MS)).toMatchObject({ kind: 'file' });
    expect(tappedFileOf([ready], NOW + FILE_TAP_FRESH_MS + 1)).toBeNull();
  });

  it('without a tap (typed, or late from another place) nothing opens by itself', () => {
    expect(tappedFileOf([answer({ fileTap: undefined, state: 'answered', response: said({ card: quote }) })], NOW)).toBeNull();
  });

  it('the viewer closed before the file came: it never opens over what I am doing', () => {
    const ready = answer({ state: 'answered', response: said({ card: quote }) });
    expect(tappedFileOf([ready], NOW, NOW)).toBeNull();
    expect(tappedFileOf([{ ...ready, fileTap: { at: NOW + 5, promised: true } }], NOW + 5, NOW)).toMatchObject({ kind: 'file' });
  });

  it('the panel leaves out only what the viewer is showing', () => {
    const other = answer({ commandId: 'c0', fileTap: undefined, state: 'answered', response: said({ text: 'Hola' }) });
    expect(withoutTappedFile([other, answer()], NOW).map((one) => one.commandId)).toEqual(['c0']);
    expect(withoutTappedFile([other, answer()], NOW, NOW).map((one) => one.commandId)).toEqual(['c0', 'c1']);
  });
});

describe('the tap travels with its answer', () => {
  const tap = { at: NOW, promised: true };
  const notice = { commandId: 'c1', appId: 'a1', appName: 'Lila', workspaceId: 'w1', chatId: 'ch1', response: said({ card: quote }) } as CommandNotice;

  it('from the placeholder to the server\'s answer, and to a late one by the socket', () => {
    const sending = answer({ commandId: 'sending-1' });
    const pending = replaceAnswer([sending], 'sending-1', { commandId: 'c1', appName: 'Lila', command: 'cotizacion', state: 'pending' });
    expect(pending[0]?.fileTap).toEqual(tap);
    expect(withNotice(pending, notice)[0]).toMatchObject({ state: 'answered', fileTap: tap });
  });

  it('when the socket brings the answer before its own request returns', () => {
    const early = withNotice([answer({ commandId: 'sending-1' })], notice);
    const settled = replaceAnswer(early, 'sending-1', { commandId: 'c1', appName: 'Lila', command: 'cotizacion', state: 'pending' });
    expect(settled).toHaveLength(1);
    expect(tappedFileOf(settled, NOW)).toMatchObject({ kind: 'file', commandId: 'c1' });
  });

  it('an answer that lands in another chat (its placeholder is gone) carries no tap', () => {
    const elsewhere = replaceAnswer([], 'sending-1', { commandId: 'c1', appName: 'Lila', command: 'cotizacion', state: 'answered', response: said({ card: quote }) });
    expect(tappedFileOf(elsewhere, NOW)).toBeNull();
  });
});

describe('followTappedFile', () => {
  const file = { url: 'https://www.constroad.com/api/public/quote-pdf/q1', name: 'Cotización 101' };
  const spies = () => ({ viewer: { open: vi.fn(), awaitPdf: vi.fn() }, onDismiss: vi.fn(), onClosed: vi.fn() });

  it('waiting opens the viewer with no file; closing it there names the tap', () => {
    // Arrange
    const { viewer, onDismiss, onClosed } = spies();
    // Act
    followTappedFile({ kind: 'waiting', commandId: 'c1', at: 7 }, viewer, onDismiss, onClosed);
    viewer.awaitPdf.mock.calls[0]![0].onClose();
    // Assert
    expect(onClosed).toHaveBeenCalledWith(7);
    expect(viewer.open).not.toHaveBeenCalled();
  });

  it('the file opens and leaves the answers; nothing tapped closes the wait', () => {
    // Arrange
    const { viewer, onDismiss, onClosed } = spies();
    // Act
    followTappedFile({ kind: 'file', commandId: 'c1', at: 7, file }, viewer, onDismiss, onClosed);
    followTappedFile(null, viewer, onDismiss, onClosed);
    // Assert
    expect(viewer.open).toHaveBeenCalledWith(file);
    expect(onDismiss).toHaveBeenCalledWith('c1');
    expect(viewer.awaitPdf).toHaveBeenCalledWith(null);
  });

  it('the step stays while the answer only changes its id', () => {
    expect(tappedFileStep({ kind: 'waiting', commandId: 'sending-1', at: 7 })).toBe(tappedFileStep({ kind: 'waiting', commandId: 'c1', at: 7 }));
  });
});
