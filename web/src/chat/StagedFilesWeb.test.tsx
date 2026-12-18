import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOTION_MS } from '@lilachat/shared';
import { StagedFilesWeb } from './StagedFilesWeb';

const pdf = (name: string) => new File(['x'], name, { type: 'application/pdf' });

describe('StagedFilesWeb motion (CHAT-MOTION c)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('a removed file shrinks first and leaves when its animation ends, by its current index', () => {
    const files = [pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')];
    const onRemove = vi.fn();
    render(<StagedFilesWeb files={files} onRemove={onRemove} onPreview={() => undefined} />);
    fireEvent.click(screen.getByLabelText('Quitar b.pdf'));
    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Quitar b.pdf').parentElement?.style.animation).toContain('motion-thumb-out');
    act(() => vi.advanceTimersByTime(MOTION_MS.thumbOut));
    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('only the newly picked grow in, staggered', () => {
    const a = pdf('a.pdf');
    const { rerender } = render(<StagedFilesWeb files={[a]} onRemove={() => undefined} onPreview={() => undefined} />);
    rerender(<StagedFilesWeb files={[a, pdf('b.pdf'), pdf('c.pdf')]} onRemove={() => undefined} onPreview={() => undefined} />);
    const animationOf = (name: string) => screen.getByLabelText(`Quitar ${name}`).parentElement?.style.animation ?? '';
    expect(animationOf('a.pdf')).toBe('');
    expect(animationOf('b.pdf')).toContain('motion-thumb-in');
    expect(animationOf('c.pdf')).toContain('30ms');
  });

  it('a double click removes once', () => {
    const onRemove = vi.fn();
    render(<StagedFilesWeb files={[pdf('a.pdf')]} onRemove={onRemove} onPreview={() => undefined} />);
    fireEvent.click(screen.getByLabelText('Quitar a.pdf'));
    fireEvent.click(screen.getByLabelText('Quitar a.pdf'));
    act(() => vi.advanceTimersByTime(MOTION_MS.thumbOut));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

/** José 17/12: «no puedo tocar el thumbnail para editarlo o recortar». */
describe('StagedFilesWeb: a picked photo opens its editor', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:thumb');
    URL.revokeObjectURL = vi.fn();
  });

  it('a photo goes to the editor by its index; a GIF or a document to the preview', () => {
    // Arrange
    const onEdit = vi.fn();
    const onPreview = vi.fn();
    const files = [pdf('a.pdf'), new File(['x'], 'b.jpg', { type: 'image/jpeg' }), new File(['x'], 'c.gif', { type: 'image/gif' })];
    render(<StagedFilesWeb files={files} onRemove={() => undefined} onPreview={onPreview} onEdit={onEdit} />);
    const thumbs = screen.getAllByTestId('adjunto-en-espera');
    // Act
    fireEvent.click(thumbs[1]!);
    fireEvent.click(thumbs[0]!);
    fireEvent.click(thumbs[2]!);
    // Assert
    expect(onEdit).toHaveBeenCalledWith(1);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onPreview).toHaveBeenCalledTimes(2);
    expect(thumbs[1]).toHaveAttribute('title', 'Editar la foto');
  });
});
