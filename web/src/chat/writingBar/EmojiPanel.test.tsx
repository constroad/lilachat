import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmojiPanel, useEmojiPanel } from './EmojiPanel';
import { useWritingField } from './useWritingField';
import { EmojiButton, SendButton, WritingBar, WritingField, WritingPill } from './WritingBar';

/** José 16/12, the web installed on his phone: the panel and the keyboard fought for the same place. */
const keyboard = vi.hoisted(() => ({ rises: () => undefined as void }));
vi.mock('../../pwa/visualViewport', () => ({ onKeyboardOpen: (listener: () => void) => { keyboard.rises = listener; return () => undefined; } }));
vi.mock('../stickers/EmojiStickerPanel', () => ({
  default: (props: { onPickEmoji: (emoji: string) => void; onBackspace?: () => void }) => (
    <div>
      <input data-testid="buscar" />
      <button type="button" onClick={() => props.onPickEmoji('👍')}>emoji</button>
      <button type="button" onClick={props.onBackspace}>borrar</button>
    </div>
  ),
}));

function Bar() {
  const field = useWritingField({ initial: 'hola' });
  const panel = useEmojiPanel(field);
  return (
    <div>
      <EmojiPanel open={panel.open} onClose={panel.close} testId="panel" keepOpen='[data-testid="campo"], [data-testid="carita"]' onPickEmoji={field.insert} onBackspace={field.backspace} />
      <WritingBar>
        <WritingPill lead={<EmojiButton testId="carita" open={panel.open} onToggle={panel.toggle} />}>
          <WritingField field={field} testId="campo" placeholder="Escribe" onEnter={() => undefined} />
        </WritingPill>
        <SendButton data-testid="enviar">enviar</SendButton>
      </WritingBar>
    </div>
  );
}
const field = () => screen.getByTestId('campo') as HTMLTextAreaElement;

describe('on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: () => undefined, removeEventListener: () => undefined }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    history.replaceState(null, '', '/');
  });
  const openPanel = async () => {
    render(<Bar />);
    field().focus();
    fireEvent.click(screen.getByTestId('carita'));
    await screen.findByText('emoji');
  };

  it('opening the panel lets the keyboard go, and the panel sits under the bar', async () => {
    await openPanel();
    expect(field()).not.toHaveFocus();
    expect(screen.getByTestId('panel')).toHaveClass('emoji-dock', 'order-last');
  });

  it('an emoji and the ⌫ write without calling the keyboard back, one after the other where the caret is', async () => {
    await openPanel();
    fireEvent.click(screen.getByText('emoji'));
    fireEvent.click(screen.getByText('emoji'));
    expect(field().value).toBe('hola👍👍');
    fireEvent.click(screen.getByText('borrar'));
    expect(field().value).toBe('hola👍');
    expect(field()).not.toHaveFocus();
  });

  it('the button goes back to the keyboard, and the panel leaves once it is up', async () => {
    await openPanel();
    fireEvent.click(screen.getByLabelText('Volver al teclado'));
    expect(field()).toHaveFocus();
    act(() => keyboard.rises());
    expect(screen.getByTestId('carita')).toHaveAttribute('aria-expanded', 'false');
  });

  it('a keyboard raised by the panel own search keeps the panel', async () => {
    await openPanel();
    screen.getByTestId('buscar').focus();
    act(() => keyboard.rises());
    expect(screen.getByTestId('carita')).toHaveAttribute('aria-expanded', 'true');
  });

  it('Android Back closes the panel', async () => {
    await openPanel();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    history.back();
    await act(() => new Promise((resolve) => setTimeout(resolve, 60)));
    expect(screen.getByTestId('carita')).toHaveAttribute('aria-expanded', 'false');
  });
});

it('pressing send leaves the focus in the field: on a phone the keyboard closed with every message', () => {
  render(<Bar />);
  // `false`: the press was prevented, so the browser does not move the focus.
  expect(fireEvent.mouseDown(screen.getByTestId('enviar'))).toBe(false);
});

it('on a computer an emoji goes back to the field, as before', async () => {
  render(<Bar />);
  fireEvent.click(screen.getByTestId('carita'));
  fireEvent.click(await screen.findByText('emoji'));
  expect(field()).toHaveFocus();
  expect(screen.getByTestId('panel')).not.toHaveClass('emoji-dock');
});
