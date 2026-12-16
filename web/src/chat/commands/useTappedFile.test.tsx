import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandOutcome } from '@lilachat/shared';
import { EphemeralAnswers } from './EphemeralAnswers';

/** José 16/12/2026: «Ver PDF» of a quote opened a panel below, and only a second tap there opened the PDF. */
type Reply = { ok: true; data: CommandOutcome } | { ok: false; message: string };
let reply: (value: Reply) => void = () => undefined;
const runCardCommand = vi.fn(() => new Promise<Reply>((resolve) => { reply = resolve; }));
vi.mock('./commandsApi', () => ({ spaceCommands: vi.fn(), runCommand: vi.fn(), runAnswerCommand: vi.fn(), shareCommandAnswer: vi.fn(), runCardCommand: (...args: unknown[]) => runCardCommand(...(args as [])) }));
const { useChatCommands } = await import('./useChatCommands');

const PDF_URL = 'https://www.constroad.com/api/public/quote-pdf/q1?token=t';
const outcome = (response: object): Reply => ({ ok: true, data: { commandId: 'c1', appId: 'a1', appName: 'Portal', outcome: 'ephemeral', response: { responseType: 'ephemeral', ...response } } as CommandOutcome });
const quoteReady = outcome({ card: { title: 'Cotización 101', fields: [], url: PDF_URL, link: { label: 'Abrir PDF', url: PDF_URL, mime: 'application/pdf', style: 'button' } } });

function Channel(props: { label?: string }) {
  const commands = useChatCommands({ jwt: 'jwt', chatId: 'ch1', workspaceId: 's1' });
  return (
    <>
      <button type="button" onClick={() => void commands.runCardLine('/cotizacion id:q1', 7, undefined, props.label ?? 'Ver PDF')}>tocar</button>
      <EphemeralAnswers answers={commands.answers} onDismiss={commands.dismiss} chatId="ch1" jwt="jwt" />
    </>
  );
}
const answerWith = async (value: Reply) => act(async () => reply(value));

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf-1'), revokeObjectURL: vi.fn() }));
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['%PDF-1.7']), { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());

describe('a card\'s «Ver PDF» on the web', () => {
  it('one tap opens the viewer at once and then the PDF in it, with no panel', async () => {
    // Arrange
    render(<Channel />);
    // Act
    fireEvent.click(screen.getByText('tocar'));
    const viewer = screen.getByTestId('visor-archivo');
    const waiting = screen.getByTestId('pdf-preparando').textContent;
    const askedBefore = vi.mocked(fetch).mock.calls.length;
    const panelWaiting = screen.queryByTestId('respuestas-efimeras');
    await answerWith(quoteReady);
    await screen.findByTestId('pdf-visor');
    // Assert: the same viewer, not one that closed and opened again.
    expect(waiting).toBe('Abriendo el PDF…');
    expect(askedBefore).toBe(0);
    expect(panelWaiting).toBeNull();
    expect(screen.getByTestId('visor-archivo')).toBe(viewer);
    expect(fetch).toHaveBeenCalledWith(PDF_URL);
    expect(screen.getAllByText('Cotización 101').length).toBeGreaterThan(0);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('visor-archivo')).toBeNull();
    expect(screen.queryByText('Abrir PDF')).toBeNull();
  });

  it('closed before the PDF came, it does not open again: the answer waits in the panel', async () => {
    // Arrange
    render(<Channel />);
    fireEvent.click(screen.getByText('tocar'));
    // Act
    fireEvent.keyDown(window, { key: 'Escape' });
    await answerWith(quoteReady);
    // Assert
    expect(screen.queryByTestId('visor-archivo')).toBeNull();
    expect(screen.getByText('Abrir PDF')).toBeTruthy();
  });

  it.each([
    ['no permission', outcome({ text: 'No tienes permiso para ver esta cotización.' }), 'No tienes permiso para ver esta cotización.'],
    ['still generating', outcome({ text: 'El PDF se está preparando.' }), 'El PDF se está preparando.'],
    ['no connection', { ok: false, message: 'Revisa tu conexión.' } as Reply, 'Revisa tu conexión.'],
  ])('%s: the viewer closes and the panel says it', async (_name, value, text) => {
    // Arrange
    render(<Channel />);
    fireEvent.click(screen.getByText('tocar'));
    // Act
    await answerWith(value);
    // Assert
    expect(screen.queryByTestId('visor-archivo')).toBeNull();
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('a button that does not name a PDF opens no viewer until a file comes', async () => {
    // Arrange
    render(<Channel label="Ver detalle" />);
    // Act
    fireEvent.click(screen.getByText('tocar'));
    const early = screen.queryByTestId('visor-archivo');
    await answerWith(quoteReady);
    // Assert
    expect(early).toBeNull();
    expect(screen.getByTestId('visor-archivo')).toBeTruthy();
  });
});
