import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useWritingField } from './useWritingField';
import { WritingBar, WritingField, WritingPill } from './WritingBar';

type Props = { initial?: string; onEnter?: () => void; onFiles?: Parameters<typeof WritingField>[0]['onFiles']; onText?: (text: string) => void };

function Bar(props: Props) {
  const field = useWritingField({ initial: props.initial, onText: props.onText, people: [{ id: 'ana', nombre: 'Ana' }] });
  return (
    <WritingBar>
      <WritingPill trail={<><button type="button" onClick={() => field.insert('👍')}>emoji</button><button type="button" onClick={() => field.write('otro texto')}>write</button></>}>
        <WritingField field={field} testId="campo" placeholder="Escribe" onEnter={props.onEnter ?? (() => undefined)} onFiles={props.onFiles} />
      </WritingPill>
    </WritingBar>
  );
}
const input = () => screen.getByTestId('campo') as HTMLTextAreaElement;

describe('the one writing field of the web (José 16/12)', () => {
  it('a text the app puts leaves the caret at its end', async () => {
    render(<Bar initial="adelanto" />);
    expect(input().selectionStart).toBe('adelanto'.length);
    await userEvent.click(screen.getByText('write'));
    expect(input().selectionStart).toBe('otro texto'.length);
  });

  it('an emoji goes where the caret was, and the caret follows it', async () => {
    const onText = vi.fn();
    render(<Bar initial="hola Ana" onText={onText} />);
    input().setSelectionRange(4, 4);
    await userEvent.click(screen.getByText('emoji'));
    expect(input().value).toBe('hola👍 Ana');
    expect(input().selectionStart).toBe('hola👍'.length);
    expect(onText).toHaveBeenLastCalledWith('hola👍 Ana');
  });

  it('Enter sends; Shift+Enter and a word still being composed do not', () => {
    const onEnter = vi.fn();
    render(<Bar initial="hola" onEnter={onEnter} />);
    fireEvent.keyDown(input(), { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
    expect(onEnter).not.toHaveBeenCalled();
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onEnter).toHaveBeenCalledOnce();
  });

  it('Escape on the suggestions closes only them', async () => {
    const outside = vi.fn();
    window.addEventListener('keydown', outside);
    render(<Bar />);
    await userEvent.type(input(), '@an');
    expect(screen.getByTestId('mencionar-ana')).toBeTruthy();
    outside.mockClear();
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.queryByTestId('mencionar-ana')).toBeNull();
    expect(outside).not.toHaveBeenCalled();
    window.removeEventListener('keydown', outside);
  });

  it('a pasted picture takes what was typed as its caption, and the field empties only once it leaves', () => {
    const onFiles = vi.fn();
    render(<Bar initial="el voucher" onFiles={onFiles} />);
    const picture = new File(['x'], 'a.png', { type: 'image/png' });
    fireEvent.paste(input(), { clipboardData: { files: [picture] } });
    expect(onFiles.mock.calls[0]![1].text).toBe('el voucher');
    expect(input().value).toBe('el voucher');
  });
});
